from tools import get_safe_env

def test_api_key_excluded(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "dummy-secret")

    result = get_safe_env()

    assert 'GROQ_API_KEY' not in result



def test_path_included(monkeypatch):
    monkeypatch.setenv("PATH", "/home/retr0")

    result = get_safe_env()

    assert result["PATH"] == "/home/retr0"


def test_unknown_excluded(monkeypatch):
    monkeypatch.setenv("UNKNOWN_SECRET", "dummy-secret")

    result = get_safe_env()

    assert "UNKNOWN_SECRET" not in result