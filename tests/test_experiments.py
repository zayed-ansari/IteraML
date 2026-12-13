from unittest.mock import Mock

import pytest
import backend.experiments as exp


@pytest.fixture
def experiment():
    experiment_id = exp.create_experiment()

    initial_state = {
        "output_dir": "dummy_output",
        "work_dir": "dummy_workspace"
    }

    exp.update_experiment(
        experiment_id,
        initial_state=initial_state
    )

    yield experiment_id

    with exp.experiments_lock:
        exp.experiments.pop(experiment_id, None)


@pytest.fixture
def successful_result():
    return {
        "history": [
            {"scores": {"LogisticRegression": 0.95}}
        ],
        "execution_status": "success",
        "fatal_error": None
    }


def test_report_success(
    experiment, successful_result, monkeypatch
):
    mock_report = Mock(return_value="Generated report")

    monkeypatch.setattr(exp, "generate_report", mock_report)

    exp.finish_experiment(experiment, successful_result)

    record = exp.get_experiment(experiment)

    assert record["status"] == "completed"
    assert record["error"] is None
    assert record["result"] == successful_result

    mock_report.assert_called_once_with(
        successful_result,
        record["initial_state"]
    )


def test_report_failure(
    experiment, successful_result, monkeypatch
):
    mock_report = Mock(
        side_effect=OSError("Unable to save report")
    )

    monkeypatch.setattr(exp, "generate_report", mock_report)

    exp.finish_experiment(experiment, successful_result)

    record = exp.get_experiment(experiment)

    assert record["status"] == "partial_success"
    assert record["error"] is not None
    assert record["result"] == successful_result

    mock_report.assert_called_once()


def test_report_skipped_on_interrupt(experiment, monkeypatch):
    mock_report = Mock()

    monkeypatch.setattr(exp, "generate_report", mock_report)

    result = {
        "__interrupt__": ["Outlier approval required"]
    }

    exp.finish_experiment(experiment, result)

    record = exp.get_experiment(experiment)

    assert record["status"] == "awaiting_approval"
    assert record["error"] is None

    mock_report.assert_not_called()