import pytest
from uuid import uuid4
from fastapi.testclient import TestClient

from backend.api import app
import backend.experiments as exp


client = TestClient(app)


@pytest.fixture
def experiment(tmp_path):
    experiment_id = exp.create_experiment()

    (tmp_path / "report.md").write_text("Test report")
    (tmp_path / "best_model.py").write_text("print('model')")
    (tmp_path / "dataset.csv").write_text("x,y\n1,2")

    exp.update_experiment(
        experiment_id,
        status="completed",
        run_dir=str(tmp_path)
    )

    yield experiment_id

    with exp.experiments_lock:
        exp.experiments.pop(experiment_id, None)


@pytest.mark.parametrize(
    "filename,content",
    [
        ("report.md", "Test report"),
        ("best_model.py", "print('model')")
    ]
)
def test_download_artifact(experiment, filename, content):
    response = client.get(
        f"/experiments/{experiment}/artifacts/{filename}"
    )

    assert response.status_code == 200
    assert response.text == content
    assert filename in response.headers["content-disposition"]


def test_missing_artifact(experiment):
    response = client.get(
        f"/experiments/{experiment}/artifacts/eda.png"
    )

    assert response.status_code == 404


def test_disallowed_artifact(experiment):
    response = client.get(
        f"/experiments/{experiment}/artifacts/dataset.csv"
    )

    assert response.status_code == 404


@pytest.mark.parametrize(
    "status",
    ["queued", "running", "failed", "awaiting_approval"]
)
def test_artifact_unavailable(experiment, status):
    exp.update_experiment(experiment, status=status)

    response = client.get(
        f"/experiments/{experiment}/artifacts/report.md"
    )

    assert response.status_code == 409


def test_unknown_experiment():
    response = client.get(
        f"/experiments/{uuid4()}/artifacts/report.md"
    )

    assert response.status_code == 404


def test_external_symlink(experiment, tmp_path):
    external_file = tmp_path.parent / f"{uuid4()}.txt"
    external_file.write_text("Private content")

    try:
        (tmp_path / "eda.png").symlink_to(external_file)

        response = client.get(
            f"/experiments/{experiment}/artifacts/eda.png"
        )

        assert response.status_code == 404

    finally:
        external_file.unlink(missing_ok=True)

