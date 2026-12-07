import pytest 
from providers import create_llm
from langchain_ollama import ChatOllama
from langchain_groq import ChatGroq
from langchain_openai import ChatOpenAI


def test_create_groq():
    llm =  create_llm(provider="groq", api_key="dummy-api",
                      model="gpt-oss-20b")
    assert isinstance(llm,ChatGroq)

def test_create_openai():
    llm =  create_llm(provider="openai", api_key="dummy-api",
                      model="gpt-oss-20b")
    assert isinstance(llm,ChatOpenAI)


def test_groq_missing_api_key():
    with pytest.raises(ValueError):
        create_llm(provider="groq", api_key="",
                        model="gpt-oss-20b")
    

def test_openai_missing_api_key():
    with pytest.raises(ValueError):
        create_llm(provider="openai", api_key="",
                        model="gpt-oss-20b")
    

def test_invalid_provider():
    with pytest.raises(ValueError, match="Unsupported provider"):
        create_llm(provider="gemini", model="gemma4")