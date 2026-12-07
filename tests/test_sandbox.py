import pytest

from sandbox_runner import collect_artifacts

@pytest.fixture
def directories(tmp_path):
    workspace = tmp_path/"workspace"
    destination = tmp_path / "output"

    workspace.mkdir()
    destination.mkdir()

    return workspace, destination


def test_valid_artifacts(directories):
    workspace , destination = directories

    content = '{"RandomForest": 0.95}'
    (workspace / "results.json").write_text(content)

    result = collect_artifacts(workspace, destination)

    assert result == ['results.json']
    assert (destination / 'results.json').read_text() == content


def test_unknown_artifacts(directories):
    workspace, destination = directories

    (workspace / "unknown.py").write_text("print('hello')")

    result = collect_artifacts(workspace, destination)

    assert result == []
    assert not (destination / 'unknown.py').exists()

def test_missing_artifact(directories):
    workspace, destination = directories

    result = collect_artifacts(workspace, destination)

    assert result == []

def test_symlink_artifact(directories):
    workspace, destination = directories

    secret = destination.parent / "secret.txt"
    secret.write_text("dummy secret")

    (workspace / "results.json").symlink_to(secret)

    with pytest.raises(ValueError, match="Symbolic links"):
        collect_artifacts(workspace, destination)

    assert not (destination / "results.json").exists()

def test_oversized_artifact(directories):
    workspace, destination = directories

    (workspace / "results.json").write_bytes(
        b"x" * 1_000_001
    )

    with pytest.raises(ValueError, match="size limit"):
        collect_artifacts(workspace, destination)

    assert not (destination / "results.json").exists()