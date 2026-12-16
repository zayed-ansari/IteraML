from langchain_ollama import ChatOllama
from langchain_groq import ChatGroq
from langchain_openai import ChatOpenAI
from langchain_core.language_models import BaseChatModel
from typing import Literal
import requests
from pydantic import BaseModel

def create_llm (
	provider: Literal['ollama', 'groq', 'openai', 'openrouter'],
	model: str,
	api_key: str | None = None,
	base_url: str = "http://localhost:11434",
	max_tokens: int  | None = 2048,
	request_timeout: int = 300,
) -> BaseChatModel:
	if provider in ("groq", "openai", "openrouter") and not api_key:
		raise ValueError("API key is required")
	if max_tokens is not None and max_tokens <= 0:
		raise ValueError("Token limit and timeout must be positive")
	
	if provider == 'ollama':
		llm = ChatOllama(
			model=model,
			base_url=base_url,
			temperature=0,
			num_ctx=16384,
			num_predict=max_tokens,
			client_kwargs={"timeout":request_timeout}
		)

	elif provider == "groq":
		llm = ChatGroq(
			model=model,
			api_key=api_key,
			max_tokens=max_tokens,
			timeout=request_timeout,
			max_retries=3
		)
	elif provider == "openrouter":
		llm = ChatOpenAI(
        	model=model,
			api_key=api_key,
			base_url="https://openrouter.ai/api/v1",
			max_tokens=max_tokens,
			timeout=request_timeout,
			max_retries=3
    )
	elif provider == 'openai':
			llm = ChatOpenAI(
				model=model,
				api_key=api_key,
				timeout=request_timeout,
				max_tokens= max_tokens,
				max_retries=0)
	else:
		raise ValueError(f"Unsupported provider: {provider}")
	return llm

def get_available_models(
			provider: Literal['ollama', 'groq', 'openai', 'openrouter'],
			api_key: str | None = None,
			base_url: str = "http://localhost:11434"
) -> list[str]:
	headers = {}
	if provider in ("groq", "openai", 'openrouter'):
			if not api_key:
					raise ValueError("API key is required")
			headers = {"Authorization": f"Bearer {api_key}"}

	if provider == "ollama":
			url = f"{base_url.rstrip("/")}/api/tags"

	elif provider == "openrouter":
		url = "https://openrouter.ai/api/v1/models"
	elif provider == "groq":
			url = "https://api.groq.com/openai/v1/models"

	elif provider == "openai":
			url = "https://api.openai.com/v1/models"

	else:
			raise ValueError(f"Unsupported provider: {provider}")

	response = requests.get(
			url, 
			headers=headers,
			timeout= 10
	)
	response.raise_for_status()
	data = response.json()
	if provider == "openrouter":
		return sorted(
        model["id"]
        for model in data["data"]
        if model["id"].endswith(":free")
    )
	if provider == "ollama":
			return sorted(model['name'] for model in data['models'])

	return sorted(model['id'] for model in data['data'])


class CompatibilityResponse(BaseModel):
	answer: int

def check_model_compatibility(model):
    result = {
        "generation": False,
        "structured_output": False,
        "structured_method": None,
        "errors": {},
        "compatible": False
    }

    # Check normal text generation
    try:
        response = safe_invoke(
            model,
            "Reply with the word OK only."
        )

        result["generation"] = True

    except Exception as e:
        result["errors"]["generation"] = type(e).__name__
        return result

    # Check supported structured output methods
    methods = ["json_schema", "function_calling"]

    for method in methods:
        try:
            structured_model = create_structured_llm(
                model=model,
                schema=CompatibilityResponse,
                method=method
            )

            response = safe_structured_invoke(
                structured_model,
                "What is 2 + 2? Return the answer as an integer."
            )

            if not isinstance(response, CompatibilityResponse):
                raise ValueError("Invalid response type")

            if response.answer != 4:
                raise ValueError("Incorrect answer")

            result["structured_output"] = True
            result["structured_method"] = method
            break

        except Exception as e:
            result["errors"][method] = type(e).__name__

    result["compatible"] = (
        result["generation"]
        and result["structured_output"]
    )

    return result


def safe_invoke(model, messages):
	response = model.invoke(messages)

	metadata = response.response_metadata

	if (
		metadata.get("done_reason") == "length"
		or metadata.get("finish_reason") == "length"
	):
		raise ValueError("LLM exhausted it's token budget")

	if not isinstance(response.content, str):
		raise ValueError("Expected a text response from LLM")

	if not response.content.strip():
		raise ValueError("LLM returned an empty response")

	return response

class TokenBudgetError(ValueError):
    pass


class StructuredOutputError(ValueError):
    pass


class EmptyStructuredOutputError(ValueError):
    pass


def safe_structured_invoke(model, messages):
    response = model.invoke(messages)

    metadata = response["raw"].response_metadata

    if (
        metadata.get("done_reason") == "length"
        or metadata.get("finish_reason") == "length"
    ):
        raise TokenBudgetError("LLM exhausted its token budget")

    if response["parsing_error"] is not None:
        raise StructuredOutputError("Structured output parsing failed") from response['parsing_error']
	

    if response["parsed"] is None:
        raise EmptyStructuredOutputError("LLM returned no structured output")

    return response["parsed"]

def create_structured_llm(
		model, schema, 
		method: str | None = None,
		include_raw: bool = True
):
	kwargs = {"include_raw": include_raw}

	if method is not None:
		kwargs['method'] = method

	return model.with_structured_output(
		schema,
		**kwargs
	)