from main import validator_node, route_after_validate
from langgraph.graph import END
import time


def test_validator_rejects_stale_plan():
    state = {
        "plan": object(),
        "plan_status": "failed",
        "problems": ["LLM exhausted its token budget"],
        "plan_attempts": 0,
    }

    result = validator_node(state)

    assert result["plan_attempts"] == 1
    assert result["problems"]


def test_failed_plan_routes_to_analyst():
    state = {
        "plan_status": "failed",
        "problems": ["Analyst failed"],
        "plan_attempts": 1,
        "started_at": time.monotonic(),
        "max_runtime": 1800,
    }

    assert route_after_validate(state) == "analyst"


def test_failed_plan_stops_after_max_attempts():
    state = {
        "plan_status": "failed",
        "problems": ["Analyst failed"],
        "plan_attempts": 3,
        "started_at": time.monotonic(),
        "max_runtime": 1800,
    }

    assert route_after_validate(state) == END