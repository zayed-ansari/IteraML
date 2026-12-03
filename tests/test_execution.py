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
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=0,
            stdout="Installation successful",
            stderr=""
        )

    monkeypatch.setattr("main.subprocess.run", fake_run)

    result = install_dependencies(execution_state)

    assert result["dependency_status"] == "success"


def test_dependency_failure(execution_state, monkeypatch):
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=1,
            stdout="",
            stderr="Package not found"
        )

    monkeypatch.setattr("main.subprocess.run", fake_run)

    result = install_dependencies(execution_state)

    assert result["dependency_status"] == "failed"
    assert "Package not found" in result["dependency_logs"]


def test_executor_dependency_failure(execution_state):
    execution_state["dependency_status"] = "failed"
    execution_state["dependency_logs"] = "Installation failed"

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "Installation failed" in result["evaluation_result"]


def test_executor_failure(execution_state, monkeypatch):
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=1,
            stdout="",
            stderr="ImportError: Missing module"
        )

    monkeypatch.setattr("main.subprocess.run", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "ImportError" in result["evaluation_result"]


def test_executor_timeout(execution_state, monkeypatch):
    def fake_run(*args, **kwargs):
        raise subprocess.TimeoutExpired(
            cmd="model.py",
            timeout=300
        )

    monkeypatch.setattr("main.subprocess.run", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"


def test_executor_missing_results(execution_state, monkeypatch):
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(
            args=args,
            returncode=0,
            stdout="Training completed",
            stderr=""
        )

    monkeypatch.setattr("main.subprocess.run", fake_run)

    result = executor_node(execution_state)

    assert result["execution_status"] == "failed"
    assert "results.json" in result["evaluation_result"]

