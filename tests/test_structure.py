from unittest.mock import Mock
from providers import safe_structured_invoke
import pytest

def test_valid_structure():
    model = Mock()
    raw = Mock()

    raw.content = "Hello python"
    raw.response_metadata = {
        "done_reason": "stop"
    }

    response = {
        "raw": raw,
        "parsed": {"answer": "Hello python"},
        "parsing_error": None
    }
    model.invoke.return_value = response
    result = safe_structured_invoke(model, ["Helloworld"])
    assert result == response['parsed']

def test_parsing_error():
    model = Mock()
    raw = Mock()

    raw.content = "Hello python"
    raw.response_metadata = {
        "done_reason": "stop"
    }

    response = {
        "raw": raw,
        "parsed": {"answer": "Hello python"},
        "parsing_error": ValueError("Invalid")
    }
    model.invoke.return_value = response
    with pytest.raises(ValueError):
        safe_structured_invoke(model, ["Helloworld"])

def test_token_exhausted():
    model = Mock()
    raw = Mock()

    raw.content = "Hello python"
    raw.response_metadata = {
        "done_reason": "length"
    }

    response = {
        "raw": raw,
        "parsed": {"answer": "Hello python"},
        "parsing_error": None
    }
    model.invoke.return_value = response
    with pytest.raises(ValueError, match= "LLM exhausted its token budget"):
        safe_structured_invoke(model, ["Helloworld"])


def test_connection_timeout():
    model = Mock()
    model.invoke.side_effect = TimeoutError("Request time out")

    with pytest.raises(TimeoutError):
        safe_structured_invoke(model, ['Generate code'])


def test_parse_empty():
    model = Mock()
    raw = Mock()

    raw.content = "Hi there"
    raw.response_metadata = {
        "done_reason": "stop"
    }
    response = {
        "raw": raw,
        "parsed": None,
        "parsing_error": None
    }
    model.invoke.return_value = response
    with pytest.raises(ValueError, match="LLM returned no structured output"):
        safe_structured_invoke(model, ['Generate code'])