import time
from pathlib import Path
from providers import (
    create_llm,
    get_available_models,
    check_model_compatibility,
    create_structured_llm
)
from uuid import uuid4
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

# intial state
def create_initial_state(
    user_query: str,
    dataset_name: str,
    target_score: float = 0.8,
    output_dir: str = "output",
    execution_timeout: int = 300,
    max_runtime: int = 1320
) -> dict:
    work_dir = Path(output_dir).resolve() / ".work" / str(uuid4())
    work_dir.mkdir(parents=True, exist_ok=True)
    return {
        # Workflow tracking
        "messages": [],
        "llm_calls": 0,
        "work_dir": str(work_dir),

        # User input
        "user_query": user_query,
        "dataset_name": dataset_name,
        "target_score": target_score,
        "output_dir": output_dir,

        # Analyst output
        "dataset_details": "",
        "plan_text": "",
        "plan_status": "",

        # Validator output
        "problems": [],
        "plan_attempts": 0,
        "fatal_error": "",

        # Outlier output
        "outlier_checked": False,
        "outlier_report": "",

        # Coder output
        "generated_code": "",

        # Dependency output
        "dependencies": [],
        "dependency_status": "",
        "dependency_logs": "",

        # Executor output
        "execution_status": "",
        "execution_logs": "",
        "evaluation_result": "",

        # Retry output
        "iteration": 0,
        "retry_feedback": "",

        # Improvement output
        "feedback": "",
        "improve_attempts": 0,
        "last_improve_feedback": "",

        # Evaluator output
        "history": [],
        "best_score": float("-inf"),
        "best_model_name": "",
        "best_test_results": {},

        # Finalization output
        "finalization_status": "not_required",

        # Runtime tracking
        "started_at": time.monotonic(),
        "max_runtime": max_runtime,
        "execution_timeout": execution_timeout,
    }

# llm initialization
def initialize_llms(
        provider,
        model,
        plan_schema,
        retry_schema,
        api_key= None,
        base_url = "http://localhost:11434"
):
    model_list = get_available_models(
        provider=provider,
        api_key=api_key,
        base_url=base_url
    )
    if model not in model_list:
        raise ValueError(f"Model '{model}' is unavailable")

    llm_config = {
        'provider':provider,
        'model': model,
        'api_key': api_key,
        'base_url': base_url
    }

    llm = create_llm(
        **llm_config,
        max_tokens=None if provider== "openrouter" else 2048
    )

    coder_model = create_llm(
        **llm_config,
        max_tokens=None if provider=="openrouter" else 8192
     )

    router_model = create_llm(
        **llm_config,
        max_tokens=1024
    )
    compatibility_model = create_llm(
        **llm_config,
        max_tokens=512
    )
    compatibility = check_model_compatibility(
        compatibility_model
    )
    if not compatibility["compatible"]:
        raise ValueError(
        f"Model failed compatibility checks: {compatibility}"
    )

    structured_method = compatibility['structured_method']

    return {
        "structured_llm": create_structured_llm(
            model = llm,
            schema=plan_schema,
            method=structured_method
        ),
        'coder_model': coder_model,
        'routing_llm': create_structured_llm(
            model = router_model,
            schema= retry_schema,
            method = structured_method
        )
    }

def create_session(workflow):
    agent = workflow.compile(
        checkpointer = InMemorySaver()
    )

    config = {
        "configurable": {
            "thread_id":str(uuid4())
            },
            'recursion_limit': 100
    }
    return agent, config 

def run_workflow(agent, initial_state, config, llm_context):
    return agent.invoke(
        initial_state,
         config = config,
         context = llm_context
    )


def resume_workflow(agent, approval, config, llm_context):
    return agent.invoke(
        Command(resume=approval),
        config = config,
        context = llm_context
    )



def artifact_path(state, filename):
    return Path(state.get("work_dir", ".")) / filename