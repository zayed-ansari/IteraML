import pandas as pd
from uuid import UUID
from fastapi import FastAPI, UploadFile, File, HTTPException
from pathlib import Path
from uuid import uuid4
from io import BytesIO
from pydantic import Field, BaseModel, SecretStr
from typing import Literal
from providers import get_available_models
from backend.experiments import (
    executor,
    create_experiment,
    get_experiment,
    execute_experiment,
    ExperimentBusyError,
    update_experiment
)
from fastapi.responses import FileResponse
from backend.experiments import submit_approval
from backend.serialization import summarize_result

from contextlib import asynccontextmanager
from backend.storage import (
    initialize_db,
    recover_interrupted_experiments,
    list_experiments
)
class ProviderRequest(BaseModel):
    provider: Literal['ollama', 'groq', 'openai', 'openrouter']
    api_key: SecretStr | None = None

class ExperimentRequest(ProviderRequest):
    dataset_id: UUID
    user_query: str = Field(min_length=1, max_length=5000)
    model : str = Field(min_length=1)
    target_score: float = Field(default=0.8, ge=0, le=1)

class ApprovalRequest(BaseModel):
    decision: Literal["1", "2", "3", "4", "5", "6"]



@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_db()
    recover_interrupted_experiments()
    yield


app = FastAPI(
    title="IteraML API",
    lifespan=lifespan
)

UPLOAD_DIR = Path("datasets/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024



@app.get("/experiments/{experiment_id}/artifacts/{filename}")
def download_artifact(experiment_id: UUID, filename: str):

    allowed_artifacts = {
        "best_model.py",
        "best_output.txt",
        "generated_requirements.txt",
        "eda.png",
        "report.md",
        "plan.txt",
        "final_output.txt"
    }

    experiment = get_experiment(str(experiment_id))

    if experiment is None:
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    if experiment["status"] not in (
        "completed", "partial_success"
    ):
        raise HTTPException(
            status_code=409,
            detail="Artifacts are not available yet"
        )

    if filename not in allowed_artifacts:
        raise HTTPException(
            status_code=404,
            detail="Artifact not found"
        )

    run_dir = Path(experiment["run_dir"]).resolve()
    file_path = (run_dir / filename).resolve()

    if file_path.parent != run_dir or not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Artifact not found"
        )

    return FileResponse(
        path=file_path,
        filename=filename
    )


@app.get("/health")
def get_health():
    return {"status": "healthy"}


@app.post("/datasets", status_code=201)
async def upload_dataset(file: UploadFile = File(...)):

    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Only CSV files are supported"
        )

    content = await file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File exceeds the 10 MB limit"
        )

    try:
        df = pd.read_csv(BytesIO(content))

    except (pd.errors.ParserError, pd.errors.EmptyDataError, UnicodeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or empty CSV file"
        )

    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="Dataset contains no rows"
        )

    dataset_id = str(uuid4())
    dataset_path = UPLOAD_DIR / f"{dataset_id}.csv"

    dataset_path.write_bytes(content)

    return {
        "dataset_id": dataset_id,
        "filename": file.filename,
        "rows": df.shape[0],
        "columns": df.shape[1],
        "column_names": df.columns.tolist()
    }

@app.get("/experiments/{experiment_id}/approval")
def get_approval(experiment_id: UUID):

    experiment = get_experiment(str(experiment_id))

    if experiment is None:
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    if experiment["status"] != "awaiting_approval":
        raise HTTPException(
            status_code=409,
            detail="Experiment is not awaiting approval"
        )

    interrupts = experiment["result"].get("__interrupt__", [])

    if not interrupts:
        raise HTTPException(
            status_code=409,
            detail="No pending approval found"
        )

    return {
        "experiment_id": experiment["experiment_id"],
        "status": experiment["status"],
        "approval": interrupts[0].value
    }

@app.post("/providers/models")
def list_models(request: ProviderRequest):

    api_key = (
        request.api_key.get_secret_value()
        if request.api_key else None
    )

    if request.provider != 'ollama' and not api_key:
        raise HTTPException(
            status_code=400, 
            detail="API key is required"
        )

    try:
        models = get_available_models(
            provider=request.provider,
            api_key=api_key,
            base_url="http://localhost:11434"
        )

        return {
            "provider": request.provider,
            "models": models
        }

    except Exception:
        raise HTTPException(
            status_code=502,
            detail= "Unable to fetch models from provider"
        )

@app.post("/experiments", status_code=202)
def start_experiment(request: ExperimentRequest):

    dataset_path = UPLOAD_DIR / f"{request.dataset_id}.csv"

    if not dataset_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Dataset not found"
        )

    api_key = (
        request.api_key.get_secret_value()
        if request.api_key else None
    )

    if request.provider != "ollama" and not api_key:
        raise HTTPException(
            status_code=400,
            detail="API key is required"
        )

    try:
        experiment_id = create_experiment()

    except ExperimentBusyError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc)
        ) from exc

    try:
        executor.submit(
            execute_experiment,
            experiment_id,
            dataset_path,
            request.user_query,
            request.provider,
            request.model,
            api_key,
            request.target_score
        )

    except RuntimeError as exc:
        update_experiment(
            experiment_id,
            status="failed",
            error="Experiment submission failed."
        )

        raise HTTPException(
            status_code=503,
            detail="Experiment service unavailable."
        ) from exc

    return {
        "experiment_id": experiment_id,
        "status": "queued"
    }


@app.get("/experiments")
def experiment_history():
    items = []
    for experiment in list_experiments():
        result = experiment.get("result") or {}
        has_history = bool(result.get("history"))
        items.append({
            "experiment_id": experiment["experiment_id"],
            "status": experiment["status"],
            "created_at": experiment["created_at"],
            "task_type": result.get("task_type"),
            "best_model": result.get("best_model_name") if has_history else None,
            "best_score": result.get("best_score") if has_history else None,
            "metric": result.get("metric"),
        })
    return items


@app.get("/experiments/{experiment_id}")
def experiment_status(experiment_id: UUID):

    experiment = get_experiment(str(experiment_id))

    if experiment is None:
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    return {
        "experiment_id": experiment["experiment_id"],
        "status": experiment["status"],
        "created_at": experiment["created_at"],
        "error": experiment["error"]
    }
@app.post(
    "/experiments/{experiment_id}/approval",
    status_code=202
)
def approve_experiment(
    experiment_id: UUID,
    request: ApprovalRequest
):

    result = submit_approval(
        str(experiment_id),
        request.decision
    )

    if result == "not_found":
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    if result == "invalid_status":
        raise HTTPException(
            status_code=409,
            detail="Experiment is not awaiting approval"
        )

    if result == "submission_failed":
        raise HTTPException(
            status_code=503,
            detail="Unable to queue experiment"
        )

    return {
        "experiment_id": str(experiment_id),
        "status": "queued"
    }
@app.get("/experiments/{experiment_id}/results")
def experiment_results(experiment_id: UUID):

    experiment = get_experiment(str(experiment_id))

    if experiment is None:
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    if experiment["status"] not in (
        "completed", "partial_success"
    ):
        raise HTTPException(
            status_code=409,
            detail="Experiment results are not available"
        )

    result = experiment.get("result")

    if not result or not result.get("history"):
        raise HTTPException(
            status_code=409,
            detail="No successful model available"
        )

    summary = (
    result
    if "task_type" in result
    else summarize_result(result)
)

    return {
        "experiment_id": experiment["experiment_id"],
        "status": experiment["status"],
        "best_model": summary.get("best_model_name"),
        "best_score": summary.get("best_score"),
        "target_score": summary.get("target_score"),
        "task_type": summary.get("task_type"),
        "target_column": summary.get("target_column"),
        "metric": summary.get("metric"),
        "test_metrics": summary.get("best_test_results", {}),
        "history": [
            {
                "round": i,
                "scores": entry["scores"]
            }
            for i, entry in enumerate(
                summary["history"], start=1
            )
        ],
        "error": experiment["error"]
    }

@app.get("/experiments/{experiment_id}/logs")
def experiment_logs(experiment_id: UUID):

    experiment = get_experiment(str(experiment_id))

    if experiment is None:
        raise HTTPException(
            status_code=404,
            detail="Experiment not found"
        )

    return {
        "experiment_id": str(experiment_id),
        "logs": experiment.get("logs", [])
    }
