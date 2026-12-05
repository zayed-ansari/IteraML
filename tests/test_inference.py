from unittest.mock import Mock
from providers import safe_invoke
import pytest

def test_valid_response():
    model = Mock()

    response = Mock()
    response.content = "print('Hello')"
    response.response_metadata = {
        "done_reason": "stop"
    }

    model.invoke.return_value = response

    result = safe_invoke(model, ["Generate code"])

    assert result.content == "print('Hello')"

    model.invoke.assert_called_once()

def test_token_limit_exhausted():
    model = Mock()
    response = Mock()

    response.content = "Incomplete Python code"
    response.response_metadata = {
        "done_reason": "length"
    }
    model.invoke.return_value = response
    with pytest.raises(ValueError, match="LLM exhausted it's token budget"):
        safe_invoke(model, ['Generate code'])


def test_empty_response():
    model = Mock()
    response = Mock()

    response.content = ""
    response.response_metadata = {
        "done_reason": "stop"
    }
    with pytest.raises(ValueError, match="LLM returned an empty response"):
        model.invoke.return_value = response

        safe_invoke(model, ['Generate code'])



def test_empty_response():
    model = Mock()
    response = Mock()

    response.content = None
    response.response_metadata = {
        "done_reason": "stop"
    }
    with pytest.raises(ValueError, match="Expected a text response from LLM"):
        model.invoke.return_value = response

        safe_invoke(model, ['Generate code'])


def test_conneciton_timeout():
    model = Mock()
    model.invoke.side_effect = TimeoutError("Request timed out")

    with pytest.raises(TimeoutError):
        safe_invoke(model, ['Generate code'])

        