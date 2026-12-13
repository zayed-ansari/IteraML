import pytest
from fastapi.testclient import TestClient
from uuid import uuid4
from types import SimpleNamespace

from backend.api import app
import backend.experiments as exp


client = TestClient(app)


@pytest.fixture
def experiment():
    experiment_id = exp.create_experiment()

    result = {
        "best_model_name": "LogisticRegression",
        "best_score": 0.9583,
        "target_score": 0.5,
        "best_plan": SimpleNamespace(
            task_type="classification",
            target_column="target",
            metric="accuracy"
        ),
        "best_test_results": {
            "accuracy": 0.9333,
            "f1": 0.9333
        },
        "history": [
            {"scores": {"LogisticRegression": 0.9583}}
        ]
    }

    exp.update_experiment(
        experiment_id,
        status="completed",
        result=result
    )

    yield experiment_id

    with exp.experiments_lock:
        exp.experiments.pop(experiment_id, None)


@pytest.mark.parametrize(
    "status", ["completed", "partial_success"]
)
def test_results_available(experiment, status):
    exp.update_experiment(experiment, status=status)

    response = client.get(
        f"/experiments/{experiment}/results"
    )

    assert response.status_code == 200

    data = response.json()

    assert data["status"] == status
    assert data["best_model"] == "LogisticRegression"
    assert data["best_score"] == 0.9583
    assert data["metric"] == "accuracy"
    assert data["test_metrics"]["accuracy"] == 0.9333
    assert data["history"][0]["round"] == 1


@pytest.mark.parametrize(
    "status",
    ["queued", "running", "failed", "awaiting_approval"]
)
def test_results_unavailable(experiment, status):
    exp.update_experiment(experiment, status=status)

    response = client.get(
        f"/experiments/{experiment}/results"
    )

    assert response.status_code == 409


def test_experiment_not_found():
    response = client.get(
        f"/experiments/{uuid4()}/results"
    )

    assert response.status_code == 404


def test_invalid_uuid():
    response = client.get(
        "/experiments/invalid-id/results"
    )

    assert response.status_code == 422


def test_no_successful_model(experiment):
    exp.update_experiment(
        experiment,
        result={"history": []}
    )

    response = client.get(
        f"/experiments/{experiment}/results"
    )

    assert response.status_code == 409
