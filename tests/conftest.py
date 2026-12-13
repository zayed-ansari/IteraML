import pytest
import backend.storage as storage


@pytest.fixture(autouse=True)
def isolated_database(tmp_path, monkeypatch):

    monkeypatch.setattr(
        storage,
        "DB_PATH",
        tmp_path / "experiments.db"
    )

    storage.initialize_db()
