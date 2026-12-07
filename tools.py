import pandas as pd
import json
import os
import numpy as np

from langchain_core.tools import tool
from evaluation import evaluate_models

@tool
def inspect_dataset(file_path) -> dict:
    """Return basic info about a CSV file: shape, columns, dtypes, missing values."""

    if not os.path.exists(file_path):
        print(f"The file {file_path} does not exist.")
    else:
        df = pd.read_csv(file_path)

        return {
        "shape": list(df.shape),
        "columns":df.columns.to_list(),
        "dtypes":df.dtypes.astype(str).to_dict(),
        "missing": df.isnull().sum().to_dict()
    }

def inspect_target(df: pd.DataFrame, target: str) -> dict:
    y = pd.to_numeric(df[target], errors="coerce").dropna()

    q1 = y.quantile(0.25)
    q3 = y.quantile(0.75)
    iqr = q3 - q1

    return {
        "skew": float(y.skew()),
        "max": float(y.max()),
        "p99": float(y.quantile(0.99)),
        "outlier_count": int(
            ((y < q1 - 1.5 * iqr) | (y > q3 + 1.5 * iqr)).sum()
        ),
    }




def get_safe_env() -> dict[str, str]:
    allowed_keys = [
        'PATH',
        'LANG',
        'LC_ALL',
        'TZ',
        'VIRTUAL_ENV'
    ]

    safe_env = {
        key: os.environ[key]
        for key in allowed_keys
        if key in os.environ
    }

    return safe_env