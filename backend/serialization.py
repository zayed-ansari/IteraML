import math


def sanitize_json(value):

    if isinstance(value, float):
        return value if math.isfinite(value) else None

    if isinstance(value, dict):
        return {
            key: sanitize_json(val)
            for key, val in value.items()
        }

    if isinstance(value, (list, tuple)):
        return [sanitize_json(item) for item in value]

    return value


def summarize_result(result):

    if result is None:
        return None

    plan = result.get("best_plan") or result.get("plan")

    summary = {
        "best_model_name": result.get("best_model_name"),
        "best_score": result.get("best_score"),
        "target_score": result.get("target_score"),
        "task_type": plan.task_type if plan else None,
        "target_column": plan.target_column if plan else None,
        "metric": plan.metric if plan else None,
        "best_test_results": result.get("best_test_results", {}),
        "history": [
            {"scores": entry["scores"]}
            for entry in result.get("history", [])
        ]
    }

    return sanitize_json(summary)

