from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from uuid import uuid4
from datetime import datetime, timezone
from pathlib import Path
import shutil
import logging
from reporting import generate_report

from engine import (
    initialize_llms,
    create_initial_state,
    create_session,
    run_workflow,
    resume_workflow
)
from backend.storage import (
    initialize_db,
    save_experiment,
    load_experiment
)
from backend.serialization import summarize_result
from main import workflow, Plan, RetryDecision
from functools import wraps
from datetime import datetime, timezone

executor = ThreadPoolExecutor(max_workers=1)


experiments = {}
experiments_lock = Lock()
initialize_db()

class ExperimentBusyError(Exception):
    pass


def create_experiment():
    experiment_id = str(uuid4())

    record = {
        "experiment_id": experiment_id,
        "status": "queued",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "logs": [],
        "result": None,
        "error": None
    }

    with experiments_lock:
        active_statuses = {
            "queued",
            "running",
            "awaiting_approval"
        }

        if any(
            exp["status"] in active_statuses
            for exp in experiments.values()
        ):
            raise ExperimentBusyError(
                "Another experiment is already active."
            )

        persist_experiment(record)
        experiments[experiment_id] = record

    return experiment_id


def update_experiment(experiment_id, **kwargs):

    with experiments_lock:
        updated = {
            **experiments[experiment_id],
            **kwargs
        }

        terminal_statuses = {
            "completed",
            "partial_success",
            "failed"
        }

        if updated["status"] in terminal_statuses:
            for field in ("llm_context", "agent", "config"):
                updated.pop(field, None)

        persist_experiment(updated)
        experiments[experiment_id] = updated


def get_experiment(experiment_id):

    with experiments_lock:
        experiment = experiments.get(experiment_id)

        if experiment is not None:
            return experiment.copy()

        return load_experiment(experiment_id)

PROGRESS_MESSAGES = {
    "Analyst - Inspecting dataset and generating plan": "Analyst",
    "Validator - Validating ML plan": "Validator",
    "Dependencies - Generating requirements": "Dependencies",
    "Dependencies - Installing packages": "Dependencies",
    "Coder - Generating Python script": "Coder",
    "Writer - Saving generated code": "Writer",
    "Executor - Running generated script": "Executor",
    "Evaluator - New best model found": "Evaluator",
    "Improve - Exploring model improvements": "Improve",
    "Diagnose - Analyzing execution failure": "Diagnose",
    "Finalize - Executing best script in sandbox": "Finalize",
    "Outliers - Checking target distribution": "Outliers",
}


class ExperimentLogHandler(logging.Handler):

    def __init__(self, experiment_id):
        super().__init__()
        self.experiment_id = experiment_id

    def emit(self, record):
        message = record.getMessage()
        stage = PROGRESS_MESSAGES.get(message)

        if stage is None:
            return

        event = {
            "id": str(uuid4()),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": "[INFO]",
            "stage": stage,
            "message": message
        }

        with experiments_lock:
            experiment = experiments.get(self.experiment_id)

            if experiment is not None:
                experiment["logs"] = (
                    experiment.get("logs", []) + [event]
                )[-200:]


def capture_progress(func):

    @wraps(func)
    def wrapper(experiment_id, *args, **kwargs):

        logger = logging.getLogger("IteraML")
        handler = ExperimentLogHandler(experiment_id)

        logger.addHandler(handler)

        try:
            return func(experiment_id, *args, **kwargs)

        finally:
            logger.removeHandler(handler)
            handler.close()

    return wrapper

@capture_progress
def execute_experiment(
    experiment_id,
    dataset_path,
    user_query,
    provider,
    model,
    api_key,
    target_score
):
    update_experiment(experiment_id, status="running")

    try:
        run_dir = (
            Path("output") / "api_runs" / experiment_id
        ).resolve()

        run_dir.mkdir(parents=True, exist_ok=False)

        run_dataset = run_dir / "dataset.csv"
        shutil.copyfile(dataset_path, run_dataset)

        llm_context = initialize_llms(
            provider=provider,
            model=model,
            plan_schema=Plan,
            retry_schema=RetryDecision,
            api_key=api_key,
            base_url="http://localhost:11434"
        )

        initial_state = create_initial_state(
            user_query=user_query,
            dataset_name=str(run_dataset),
            target_score=target_score,
            output_dir=str(run_dir),
            execution_timeout=300,
            max_runtime=1320
        )

        agent, config = create_session(workflow)

        update_experiment(
            experiment_id,
            agent=agent,
            config=config,
            llm_context=llm_context,
            initial_state=initial_state,
            run_dir=str(run_dir)
        )

        result = run_workflow(
            agent,
            initial_state,
            config,
            llm_context
        )

        finish_experiment(experiment_id, result)

    except Exception:
        logging.getLogger("IteraML").exception(
            "Experiment %s failed", experiment_id
        )

        update_experiment(
            experiment_id,
            status="failed",
            error="Experiment execution failed. Check server logs."
        )

@capture_progress
def execute_resume(experiment_id, decision):

    update_experiment(experiment_id, status="running")

    try:
        experiment = get_experiment(experiment_id)

        result = resume_workflow(
            experiment["agent"],
            decision,
            experiment["config"],
            experiment["llm_context"]
        )

        finish_experiment(experiment_id, result)

    except Exception:
        logging.getLogger("IteraML").exception(
            "Experiment %s failed during resume",
            experiment_id
        )

        update_experiment(
            experiment_id,
            status="failed",
            error="Experiment resume failed. Check server logs."
        )


def submit_approval(experiment_id, decision):

    with experiments_lock:
        experiment = experiments.get(experiment_id)

        if experiment is None:
            return "not_found"

        if experiment["status"] != "awaiting_approval":
            return "invalid_status"

        experiment["status"] = "queued"
        persist_experiment(experiment)

        try:
            executor.submit(
                execute_resume,
                experiment_id,
                decision
            )

        except RuntimeError:
            experiment["status"] = "awaiting_approval"
            persist_experiment(experiment)
            return "submission_failed"

    return "accepted"

def finish_experiment(experiment_id, result):
    logging.getLogger("IteraML").info(
    "finish_experiment called for %s", experiment_id
)
    error = None

    if result.get("__interrupt__"):
        status = "awaiting_approval"

    elif (
        result.get("fatal_error")
        or result.get("execution_status") == "failed"
        or result.get("finalization_status") == "failed"
    ):
        status = (
            "partial_success"
            if result.get("history")
            else "failed"
        )

    elif result.get("history"):
        status = "completed"

    else:
        status = "failed"

    if status != "awaiting_approval":
        try:
            experiment = get_experiment(experiment_id)
            logging.getLogger("IteraML").info(
    "Generating report for %s", experiment_id
)
            generate_report(result, experiment["initial_state"])
            logging.getLogger("IteraML").info(
    "Report generated successfully for %s", experiment_id
)
        except Exception:
            logging.getLogger("IteraML").exception(
                "Report generation failed for %s",
                experiment_id
            )

            status = (
                "partial_success"
                if result.get("history")
                else "failed"
            )

            error = "Report generation failed. Check server logs."

    update_experiment(
        experiment_id,
        status=status,
        result=result,
        error=error
    )

def persist_experiment(experiment):
    record = {
        "experiment_id": experiment["experiment_id"],
        "status": experiment["status"],
        "created_at": experiment["created_at"],
        "run_dir": experiment.get("run_dir"),
        "error": experiment.get("error"),
        "result": summarize_result(experiment.get("result"))
    }

    save_experiment(record)
