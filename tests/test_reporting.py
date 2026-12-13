from pathlib import Path

from engine import create_initial_state
from main import Plan
from reporting import generate_report


def test_generate_report(tmp_path):

    initial_state = create_initial_state(
        user_query="Predict iris species",
        dataset_name=str(tmp_path / "dataset.csv"),
        target_score=0.5,
        output_dir=str(tmp_path)
    )

    work_dir = Path(initial_state["work_dir"])

    plan = Plan(
        task_type="classification",
        drop_columns=[],
        reasoning="Simple classification task",
        target_column="target",
        preprocessing=["StandardScaler"],
        models_to_try=["LogisticRegression"],
        metric="accuracy",
        dependencies=["scikit-learn"],
        dependency_logs="",
        requested_target="target"
    )

    result = {
        **initial_state,
        "plan": plan,
        "best_plan": plan,
        "history": [
            {"scores": {"LogisticRegression": 0.9583}}
        ],
        "best_score": 0.9583,
        "best_model_name": "LogisticRegression",
        "best_test_results": {
            "accuracy": 0.9333,
            "f1": 0.9333
        },
        "execution_status": "success"
    }

    # Simulate generated artifacts
    artifacts = {
        "best_model.py": "print('Dummy model')",
        "best_output.txt": "Accuracy: 0.9333",
        "best_requirements.txt": "scikit-learn",
        "best_eda.png": "Dummy image content"
    }

    for name, content in artifacts.items():
        (work_dir / name).write_text(content)

    # Call the real reporting function
    report = generate_report(result, initial_state)

    # Verify report generation
    assert (tmp_path / "report.md").is_file()
    assert (tmp_path / "plan.txt").is_file()
    assert (tmp_path / "runs.jsonl").is_file()

    # Verify artifact persistence
    assert (tmp_path / "best_model.py").is_file()
    assert (tmp_path / "best_output.txt").is_file()
    assert (tmp_path / "generated_requirements.txt").is_file()
    assert (tmp_path / "eda.png").is_file()

    # Verify report content
    assert "Target Achieved" in report
    assert "LogisticRegression" in report
    assert "0.958" in report
    assert "0.933" in report

    # Verify artifacts were moved
    for name in artifacts:
        assert not (work_dir / name).exists()
