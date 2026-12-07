import time
import json
import pytest
import subprocess

from pathlib import Path
from main import executor_node, install_dependencies


@pytest.fixture
def execution_state(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    return {
        "dependency_status": "success",
        "dependency_logs": "",
        "requirements_needed": "generated_requirements.txt",
        "execution_timeout": 300,
        "started_at": time.monotonic(),
        "max_runtime": 600,
        "best_score": float("-inf"),
        "last_improve_feedback": "",
        
    }


def test_dependency_success(execution_state, monkeypatch):
    execution_state["dependencies"] = [
        "pandas",
        "numpy"
    ]
    def fake_validate(dependencies):
        return []
    monkeypatch.setattr("main.validate_dependencies", 
                        fake_validate)

    result = install_dependencies(execution_state)

    assert result["dependency_status"] == "success"


def test_dependency_failure(execution_state, monkeypatch):
    execution_state["dependencies"] = ["lightgbm"]

    def fake_validate(dependencies):
        return ["Package not found"]

    monkeypatch.setattr("main.validate_dependencies", fake_validate)

    result = install_dependencies(execution_state)

    assert result["dependency_status"] == "failed"
    assert "Package not found" in result["dependency_logs"]


def test_executor_dependency_failure(execution_state):
    execution_state["dependency_status"] = "failed"
    execution_state["dependency_logs"] = "Installation failed"

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "Installation failed" in result["evaluation_result"]

# @pytest.fixture
# def artifact():
#     return ["results.json", "test_results.json" , "eda.png"]

from sandbox_runner import collect_artifacts
def test_executor_failure(execution_state, monkeypatch):
    execution_state["dataset_name"] = "dummy.csv"
    monkeypatch.setattr(
        "main.prepare_workspace",
        lambda **kwargs: Path("/fake/workspace"),
    )
    # artifacts = collect_artifacts(workspace=)

    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=1,
            stdout="",
            stderr="ImportError: Missing module",
        )

    monkeypatch.setattr("main.run_in_sandbox", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "ImportError" in result["evaluation_result"]


def test_executor_timeout(execution_state, monkeypatch):
    execution_state["dataset_name"] = "dummy.csv"

    monkeypatch.setattr(
        "main.prepare_workspace",
        lambda **kwargs: Path("/fake/workspace")
    )

    def fake_run(*args, **kwargs):
        raise subprocess.TimeoutExpired(
            cmd="model.py",
            timeout=300
        )

    monkeypatch.setattr("main.run_in_sandbox", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "timed out" in result["evaluation_result"]


def test_executor_missing_results(execution_state, monkeypatch):
    execution_state["dataset_name"] = "dummy.csv"

    monkeypatch.setattr(
        "main.prepare_workspace",
        lambda **kwargs: Path("/fake/workspace")
    )

    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=0,
            stdout="Training completed",
            stderr=""
        )

    monkeypatch.setattr("main.run_in_sandbox", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "results.json" in result["evaluation_result"]