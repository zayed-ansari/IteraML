import pytest

from uuid import uuid4
from types import SimpleNamespace
from unittest.mock import Mock
from fastapi.testclient import TestClient

from backend.api import app
import backend.experiments as exp


client = TestClient(app)


@pytest.fixture
def experiment():
    experiment_id = exp.create_experiment()

    exp.update_experiment(
        experiment_id,
        status="awaiting_approval",
        result={
            "__interrupt__": [
                SimpleNamespace(
                    value={
                        "message": "Outliers detected",
                        "question": "Select the outlier strategy"
                    }
                )
            ]
        },
        agent=Mock(),
        config={},
        llm_context={}
    )

    yield experiment_id

    with exp.experiments_lock:
        exp.experiments.pop(experiment_id, None)


def test_get_approval(experiment):
    response = client.get(
        f"/experiments/{experiment}/approval"
    )

    assert response.status_code == 200
    assert response.json()["status"] == "awaiting_approval"
    assert response.json()["approval"]["message"] == "Outliers detected"


def test_submit_approval(experiment, monkeypatch):
    mock_submit = Mock()

    monkeypatch.setattr(exp.executor, "submit", mock_submit)

    response = client.post(
        f"/experiments/{experiment}/approval",
        json={"decision": "6"}
    )

    assert response.status_code == 202
    assert exp.get_experiment(experiment)["status"] == "queued"

    mock_submit.assert_called_once_with(
        exp.execute_resume,
        experiment,
        "6"
    )


def test_duplicate_approval(experiment, monkeypatch):
    mock_submit = Mock()

    monkeypatch.setattr(exp.executor, "submit", mock_submit)

    url = f"/experiments/{experiment}/approval"

    first = client.post(url, json={"decision": "6"})
    second = client.post(url, json={"decision": "1"})

    assert first.status_code == 202
    assert second.status_code == 409

    mock_submit.assert_called_once()


@pytest.mark.parametrize("decision", ["0", "7", "invalid", ""])
def test_invalid_decision(experiment, decision):
    response = client.post(
        f"/experiments/{experiment}/approval",
        json={"decision": decision}
    )

    assert response.status_code == 422
    assert exp.get_experiment(experiment)["status"] == "awaiting_approval"


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_unknown_experiment(method):
    response = client.request(
        method,
        f"/experiments/{uuid4()}/approval",
        json={"decision": "6"}
    )

    assert response.status_code == 404


def test_submission_failure(experiment, monkeypatch):
    monkeypatch.setattr(
        exp.executor,
        "submit",
        Mock(side_effect=RuntimeError("Executor unavailable"))
    )

    response = client.post(
        f"/experiments/{experiment}/approval",
        json={"decision": "6"}
    )

    assert response.status_code == 503
    assert exp.get_experiment(experiment)["status"] == "awaiting_approval"


def test_execute_resume(experiment, monkeypatch):
    result = {
        "history": [
            {"scores": {"LinearRegression": 0.85}}
        ]
    }

    mock_resume = Mock(return_value=result)
    mock_finish = Mock()

    monkeypatch.setattr(exp, "resume_workflow", mock_resume)
    monkeypatch.setattr(exp, "finish_experiment", mock_finish)

    record = exp.get_experiment(experiment)

    exp.execute_resume(experiment, "6")

    mock_resume.assert_called_once_with(
        record["agent"],
        "6",
        record["config"],
        record["llm_context"]
    )

    mock_finish.assert_called_once_with(experiment, result)


def test_resume_failure(experiment, monkeypatch):
    monkeypatch.setattr(
        exp,
        "resume_workflow",
        Mock(side_effect=RuntimeError("Resume failed"))
    )

    exp.execute_resume(experiment, "6")

    record = exp.get_experiment(experiment)

    assert record["status"] == "failed"
    assert record["error"] is not None
