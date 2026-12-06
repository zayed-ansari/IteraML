import json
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
                    "rmse": float(np.sqrt(mean_squared_error(y_test, y_pred)))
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
    with open("test_results.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=4, allow_nan=False)
    return results