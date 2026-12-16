import pytest
from types import SimpleNamespace

import backend.experiments as exp
from backend.storage import (
    load_experiment,
    recover_interrupted_experiments
)


@pytest.fixture
def experiment():
    experiment_id = exp.create_experiment()

    yield experiment_id

    with exp.experiments_lock:
        exp.experiments.pop(experiment_id, None)


def test_experiment_persisted(experiment):

    record = load_experiment(experiment)

    assert record is not None
    assert record["status"] == "queued"
    assert record["experiment_id"] == experiment


def test_completed_result_survives_memory_loss(experiment):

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
        }
    }

    exp.update_experiment(
        experiment,
        status="completed",
        result=result
    )

    # Simulate loss of in-memory state
    with exp.experiments_lock:
        exp.experiments.pop(experiment)

    record = exp.get_experiment(experiment)

    assert record["status"] == "completed"
    assert record["result"]["best_score"] == 0.9583
    assert record["result"]["metric"] == "accuracy"


@pytest.mark.parametrize(
    "status",
    ["queued", "running", "awaiting_approval"]
)
def test_interrupted_experiment_recovery(experiment, status):

    exp.update_experiment(experiment, status=status)

    recover_interrupted_experiments()

    with exp.experiments_lock:
        exp.experiments.pop(experiment)

    record = exp.get_experiment(experiment)

    assert record["status"] == "failed"
    assert "restart" in record["error"]


def test_completed_experiment_not_affected(experiment):

    exp.update_experiment(
        experiment,
        status="completed"
    )

    recover_interrupted_experiments()

    record = load_experiment(experiment)

    assert record["status"] == "completed"

