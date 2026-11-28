import pandas as pd
import os
from langchain_core.tools import tool
import numpy as np
from sklearn.base import clone
from sklearn.metrics import (
    r2_score,
    mean_absolute_error,
    mean_squared_error,
    accuracy_score,
    f1_score,
    confusion_matrix,
    roc_auc_score
)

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


@tool 
def save_file(filename: str, code_content: str) -> str:
    """ Saves the generated Python code to a .py file on same directory
        Args:
            filename: Name of the file (e.g, 'code.py')
            code_content: The actual Python code string to write into the file.
    """
    if not filename.endswith(".py"):
        filename += '.py'

    try:
        with open(filename, "w", encoding='utf-8') as f:
            f.write(code_content)
        return(
            f'Successfully saved code to {os.path.abspath(filename)}'
        )
    except Exception as e:
        return f"Failed to save the file: {str(e)}"
    

import pandas as pd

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




def evaluate_models(
    pipelines,
    X_train,
    y_train,
    X_test,
    y_test,
    task_type
):
    results = {}

    for name, pipeline in pipelines.items():
        try:
            pipeline = clone(pipeline)
            pipeline.fit(X_train, y_train)
            y_pred = pipeline.predict(X_test)

            if task_type == "regression":
                metrics = {
                    "r2": r2_score(y_test, y_pred),
                    "mae": mean_absolute_error(y_test, y_pred),
                    "rmse": np.sqrt(
                        mean_squared_error(y_test, y_pred)
                    )
                }

            elif task_type == "classification":
                metrics = {
                    "accuracy": accuracy_score(y_test, y_pred),
                    "f1": f1_score(
                        y_test, y_pred,
                        average="weighted",
                        zero_division=0
                    ),
                    "confusion_matrix": confusion_matrix(
                        y_test, y_pred
                    ).tolist()
                }

                if len(pipeline.classes_) == 2:
                    if hasattr(pipeline, "predict_proba"):
                        scores = pipeline.predict_proba(X_test)[:, 1]
                    elif hasattr(pipeline, "decision_function"):
                        scores = pipeline.decision_function(X_test)
                    else:
                        scores = None

                    if scores is not None and len(np.unique(y_test)) == 2:
                        metrics["roc_auc"] = roc_auc_score(
                            y_test, scores
                        )
            else:
                raise ValueError(f"Unknown task: {task_type}")

            results[name] = metrics

            print(f"\n{name}")

            for metric, score in metrics.items():
                print(f"  {metric}: {score}")

        except Exception as e:
            print(f"Evaluation failed for {name}: {e}")

    return results