import json
from types import SimpleNamespace

from backend.serialization import summarize_result


def test_summarize_result():

    result = {
        "best_model_name": "LogisticRegression",
        "best_score": 0.9583,
        "target_score": 0.5,
        "best_plan": SimpleNamespace(
            task_type="classification",
            target_column="target",
            metric="accuracy"
        ),
        "history": [
            {"scores": {"LogisticRegression": 0.9583}}
        ],
        "best_test_results": {
            "accuracy": 0.9333
        },
        "messages": [object()],
        "api_key": "dummy-secret"
    }

    summary = summarize_result(result)

    assert summary["best_score"] == 0.9583
    assert summary["metric"] == "accuracy"
    assert "messages" not in summary
    assert "api_key" not in summary

    json.dumps(summary, allow_nan=False)


def test_non_finite_scores():

    result = {
        "best_score": float("-inf"),
        "best_test_results": {
            "accuracy": float("nan")
        }
    }

    summary = summarize_result(result)

    assert summary["best_score"] is None
    assert summary["best_test_results"]["accuracy"] is None

    json.dumps(summary, allow_nan=False)


def test_empty_result():
    assert summarize_result(None) is None
