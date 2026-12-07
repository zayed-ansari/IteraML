import json
import math
import shutil
import time
from pathlib import Path


def generate_report(result, initial_state):
        output_path = Path(initial_state["output_dir"])
        output_path.mkdir(parents=True, exist_ok=True)

        source = Path(initial_state["work_dir"])
        with open(output_path / "runs.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps({"dataset": initial_state["dataset_name"],
                            "fatal_error": result.get("fatal_error"),
                            "history": result["history"]}, default=str) + "\n")
        
        lines = []
        plan = result.get("best_plan") or result.get("plan")
        for i, h in enumerate(result['history'], start=1):
            best = max(h['scores'], key=h['scores'].get)
            lines.append(f"Round {i}: best {best} = {h['scores'][best]:.3f} ({len(h['scores'])} models)")

        round_text = "\n".join(lines)
        plan_line = (f"{plan.target_column} / {plan.task_type} / {plan.metric}"
                if hasattr(plan, "target_column") else "no plan produced")
        error = result.get("fatal_error") or "none"
        succeded = bool(result["history"])

        if not succeded:
            run_status = "Failed"
        elif result.get("finalization_status") == "failed":
            run_status = "Partial success - finalization failed"
        elif result.get("fatal_error") or result.get("execution_status") == "failed":
            run_status = "Partial success - previous model available"
        elif result['best_score'] >= result['target_score']:
            run_status = "Target Achieved"

        else:
            run_status = "Output achieved below target"

        test_metrics = result.get("best_test_results", {})

        test_score = None
        cv_test_gap = None
        gap_warning = "Test score unavailable"

        if succeded and plan is not None:
            metric='r2' if plan.task_type=='regression' else "accuracy"

            if isinstance(test_metrics, dict):
                test_score = test_metrics.get(metric)

            if (
                isinstance(test_score, (int,float))
                and not isinstance(test_score, bool)
                and  math.isfinite(test_score)
            ):
                cv_test_gap = abs(result['best_score'] - test_score)

                if cv_test_gap > 0.15:
                    gap_warning = "Large difference between CV and test scores"
                else:
                    gap_warning = "No large discrepancy detected"
            else:
                test_score  = None

        
        elapsed = time.monotonic() - result["started_at"]
        minutes, seconds = divmod(int(elapsed), 60)    
        report_lines = [
        "## Run report",
        "",
        f"- Total runtime: {minutes}m {seconds}s",
        f"- Goal: {initial_state['user_query']}",
        f"- Dataset: {initial_state['dataset_name']}",
        f"- Dataset used for training: {result['dataset_name']}",
        f"- Run Status: {run_status}",
        f"- Fatal error: {error}",
        f"- Plan (target / task / metric): {plan_line}",
        f"- Rounds: {len(result['history'])}",
        f"- Best CV score: {result['best_score']:.3f}" if succeded else "- Best CV score: no successful run",
        f"- Best model: {result.get('best_model_name') or 'No successful model'}",
        f"- Target CV score: {result['target_score']:.3f}",
        f"- Test score: {test_score:.3f}" if test_score is not None
        else "- Test score: unavailable",
        f"- CV-test gap: {cv_test_gap:.3f}" if cv_test_gap is not None else "- CV-test gap: unavailable",
        f"- Evaluation warning: {gap_warning}",
        f"- Finalization: {result.get("finalization_status", "not_required")}",
        f"- Last Error: {result.get('evaluation_result') or '; '.join(result.get('problems', [])) or 'none'}",
        f"- Outliers: {result.get('outlier_report') or 'n/a'}",
        "",
        "### Score per round",
        round_text or "No successful rounds.",
    ]
        report = "\n".join(report_lines)
        (output_path / "report.md").write_text(report, encoding="utf-8")
        with open(output_path / "plan.txt", "w", encoding="utf-8") as f:
            if plan is not None:
                f.write(
                    f"Target: {plan.target_column}\n"
                    f"Task: {plan.task_type}\n"
                    f"Models: {','.join(plan.models_to_try)}\n"
                    f"Metric: {plan.metric}\n"
                    f"Reasoning: {plan.reasoning}\n"
                )
            else:
                f.write("No valid plan was produced")
        # collect artifacts
        if (source / "best_model.py").is_file():
            artifacts = {
                "best_model.py": "best_model.py",
                "best_output.txt": "best_output.txt",
                "best_requirements.txt": "generated_requirements.txt",
                "best_eda.png": "eda.png",
                "final_output.txt": "final_output.txt"
            }
        else:
            artifacts = {
                "model.py":"model.py",
                "output.txt":"output.txt",
                "generated_requirements.txt":"generated_requirements.txt",
                "eda.png": "eda.png"
            }

        for src, dest in artifacts.items():
            path = source / src

            if path.is_file():
                shutil.move(str(path), str(output_path / dest))

        return report 