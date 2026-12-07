import time
from main import score_router, route_after_validate, route_after_coder
from langgraph.graph import END
import pytest
import time 

@pytest.fixture
def base_state():
    return {
        "execution_status": "success",
        "best_score": 0.85,
        "target_score": 0.80,
        "iteration": 0,
        "improve_attempts": 0,
        "started_at":time.monotonic(),
        "max_runtime":300,
        "history":[
            {
                "scores": {
                    "RandomForest": 0.85,
                    "GradientBoosting": 0.81
                }
            }
        ]
    }

def test_target_reached(base_state):    
    result = score_router(base_state)
    # assert
    assert result == END


def test_target_not_reached(base_state):
    base_state["best_score"] = 0.75
    base_state["history"][0]["scores"]["RandomForest"] = 0.75

    result = score_router(base_state)

    assert result == "improve"


def test_max_improvements(base_state):
    base_state['best_score'] = 0.75
    base_state['history'][0]['scores']['RandomForest'] = 0.75
    base_state['improve_attempts'] = 3
    result = score_router(base_state)

    # assert
    assert result == "finalize"


def test_execution_failed(base_state):
    base_state["execution_status"] = "failed"
    base_state["best_score"] = 0.75
    base_state["iteration"] = 1
    result = score_router(base_state)
    base_state['history'][0]['scores']['RandomForest'] = 0.75

    # assert
    assert result == "diagnose"

def test_patience_exhausted(base_state):
    base_state["history"] = [
        {"scores": {"RandomForest": 0.750}},
        {"scores": {"RandomForest": 0.755}},
        {"scores": {"RandomForest": 0.758}}
    ]
    base_state["best_score"] = 0.758
    base_state["improve_attempts"] = 2

    assert score_router(base_state) == "finalize"


def test_patience_reset(base_state):
    base_state["history"] = [
        {"scores": {"RandomForest": 0.750}},
        {"scores": {"RandomForest": 0.755}},
        {"scores": {"RandomForest": 0.775}}
    ]
    base_state["best_score"] = 0.775
    base_state["improve_attempts"] = 2

    assert score_router(base_state) == "improve"


def test_retries_exhausted(base_state):
    base_state["execution_status"] = "failed"


def test_no_successful_model(base_state):
    base_state["execution_status"] = "failed"
    base_state["iteration"] = 3
    base_state["history"] = []
    base_state["best_score"] = float("-inf")

    assert score_router(base_state) == END


def test_runtime_exhausted(base_state):
    base_state["started_at"] = time.monotonic() - 400
    base_state["max_runtime"] = 300

    assert score_router(base_state) == END


def test_valid_plan():
    state = {
        "problems": [],
        "plan_attempts": 0,
        "fatal_error": "",
        "started_at": time.monotonic(),
        "max_runtime": 1800,
    }

    assert route_after_validate(state) == "coder"


def test_invalid_plan():
    state = {
        "problems": ["Invalid target column"],
        "plan_attempts": 1,
        "fatal_error": "",
        "started_at": time.monotonic(),
        "max_runtime": 1800,
    }

    assert route_after_validate(state) == "analyst"

def test_validation_runtime_exhausted():
    state = {
        "problems": [],
        "plan_attempts": 0,
        "fatal_error": "",
        "started_at": time.monotonic() - 1900,
        "max_runtime": 1800,
    }

    assert route_after_validate(state) == END


def test_fatal_validation_error():
    state = {
        "problems": [],
        "plan_attempts": 0,
        "fatal_error": "Request target doesn't exist"
    }
    assert route_after_validate(state) == END

def test_fatal_continue():
    state = {"fatal_error": ""}
    result = route_after_coder(state)

    assert result == ["requirements", "write_code"]


def test_fatal_timeout():
    state = {"fatal_error": "LLM timeout"}

    result = route_after_coder(state)

    assert result == END

def test_fatal_error_missing():
    state = {}
    result = route_after_coder(state)

    assert result == ["requirements", "write_code"]