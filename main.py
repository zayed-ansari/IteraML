# Standard imports
import argparse
import json
import logging
import math
import operator
import shutil
import subprocess
import sys
import time
import os 
import pwinput

from pathlib import Path
from typing import Annotated, Literal, TypedDict
from uuid import uuid4

# External imports
import pandas as pd
import sklearn
from dotenv import load_dotenv
from pydantic import BaseModel
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage
from langchain_ollama import ChatOllama
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from langgraph.runtime import Runtime
from langchain_core.runnables import Runnable

# Local imports
from tools import inspect_dataset, get_safe_env, inspect_target
from providers import (create_llm, get_available_models, check_model_compatibility, safe_invoke, safe_structured_invoke, create_structured_llm)
from sandbox_runner import (
    get_sandbox_packages,
    validate_dependencies,
    prepare_workspace,
    run_in_sandbox,
    collect_artifacts
)


load_dotenv()
# logger setup
logging.basicConfig(
    level=logging.INFO,
    format="[%(levelname)s] %(message)s"
)

logger = logging.getLogger("IteraML")


class Plan(BaseModel):
   task_type: Literal["classification", "regression"]
   drop_columns: list[str]
   reasoning: str
   target_column: str
   preprocessing: list[str]
   models_to_try: list[str]
   metric: str
   dependencies: list[str]
   dependency_logs: str
   requested_target: str

class CodeOutput(BaseModel):
   explaination: str
   language: str
   code: str

class RetryDecision(BaseModel):
   responsible_node: Literal["analyst", "coder"]
   reason: str

class LLMContext(TypedDict):
    structured_llm: Runnable
    coder_model: Runnable
    routing_llm : Runnable

class MLProjectState(TypedDict):
   # workflow tracking
   messages: Annotated[list[AnyMessage], operator.add]
   llm_calls: int

   # user input
   user_query: str
   dataset_name: str
   target_score: float
   output_dir: str

   # analyst output
   dataset_details: str
   project_plan: str
   plan_text: str
   plan: Plan
   plan_status: str
   target_stats: dict

   # validator output
   problems: list[str]
   plan_attempts: int
   fatal_error: str

   # outlier output
   outlier_checked: bool
   outlier_report: str

   # coder output
   generated_code: str
   saved_code: str

   # dependency output
   dependencies: list[str]
   requirements_needed: str
   installed_packages: str
   dependency_status: str
   dependency_logs: str

   # executor output
   execution_status: str
   execution_logs: str
   evaluation_result: str

   # retry output
   retry_feedback: str
   retry_decision: str
   iteration: int

   # improvement output
   feedback: str
   improve_attempts: int
   last_improve_feedback: str

   # evaluator output
   best_score: float
   best_plan: Plan
   best_model_name: str
   best_test_results: dict
   history: Annotated[list, operator.add]
   next_agent: str
   
   # finalization output
   finalization_status: str

   # runtime tracking
   started_at: float
   max_runtime: int
   execution_timeout: int


def profile_df(df: pd.DataFrame) -> str:
   rows = []
   for c in df.columns:
      s = df[c]
      rows.append(
         f"- {c}: dtype={s.dtype}, unique={s.nunique()}, "
         f"missing={s.isna().sum()}, sample={s.dropna().unique()[:5].tolist()}"
      )
   return f"{len(df)} rows\n" + "\n".join(rows)

MAX_ATTEMPTS = 3


# analyst Node 
def analyst_node(state: MLProjectState, runtime: Runtime[LLMContext]):
   sandbox_packages = get_sandbox_packages() 
   structured_llm = runtime.context['structured_llm']
   logger.info("Analyst - Inspecting dataset and generating plan")
   details = inspect_dataset.invoke({"file_path": state["dataset_name"]})
   prompt = f"""User goal: {state['user_query']}
         Dataset summary:
         {details}
         Write the ML plan."""
   
   prompt += (
    "\nAvailable sandbox packages:\n"
    f"{json.dumps(sandbox_packages, indent=2)}\n"
    "Use only libraries already installed in the sandbox. "
    "Do not request additional package installations."
)
   if state.get("problems"):
      prompt += (
         f"\n\nYour previous plan was REJECTED by validation:\n"
         f"{state['problems']}\n"
         f"Previous plan:\n{state.get('plan_text', '')}\n"
         "Fix these problems."
      )

   if state.get("retry_feedback"):
      prompt += (
         f"\n\nIMPORTANT: Your previous plan led to a failure.\n"
         f"{state['retry_feedback']}\n\n"
         f"Previous plan:\n{state.get('plan_text', '')}\n"
         "Revise the plan to avoid this."
      )

   if state.get("feedback"):
      prompt += (
         f"\n\nIMPORTANT: Your previous plan ran successfully "
         f"but did not meet the target score.\n"
         f"{state['feedback']}\n\n"
         f"Previous plan:\n{state.get('plan_text', '')}\n"
         "Improve the ML approach while keeping the same task type "
         "and target column."
      )
   try:
      plan = safe_structured_invoke(structured_llm, [
      SystemMessage(content=(
         f"""You are a data analyst. Given a dataset summary and the user's goal, 
         write a short ML plan and list all Python dependencies required to build the code. Include matplotlib in the dependencies for minimal EDA
         visualization.

         STRICT OUTPUT RULES:
         - Use ASCII characters ONLY (Unicode code points 0-127).
         - Use the regular hyphen-minus character (-), never en dash (–) or em dash (—).
         - Do not use curly quotes. Use regular quotes (" or ').
         - Do not use Unicode bullets or special symbols.
         - Write plain text suitable for saving into a generated_requirements.txt file.
         - Dependency names must be valid PyPI package names.
         Set requested_target to the target column name the user wrote, copied exactly,
         even if it does not exist in the dataset. If the user named none, use "".
         Never replace a name the user wrote with a different column.
         If a column is dominated by one value (such as 0), consider whether that 
         value means 'none' or 'missing', and if so plan an indicator feature for it.
         For classification, the target must be a categorical/binary column with few unique values
         (e.g. 0/1). Never choose a continuous measurement as the target. Prefer a column named
         like outcome, class, label, or target.
         Report MAE alongside R².
         For regression tasks, inspect the target distribution.

         Consider:
         - Maximum versus 99th percentile.
         - Number of IQR outliers.
         - Target skewness.

         Use these statistics to identify potential data quality issues
         and explain their impact on model performance.

         Do not recommend target transformation solely because
         the target distribution is skewed.

         Never remove outliers unless drop_outliers is enabled.

         If target transformation is explicitly justified, ensure
         predictions are inverse-transformed before evaluation.

         Compute all CV and test metrics on the original target scale.
         Report R2, RMSE and MAE for regression.
         Use R2 as the primary model selection metric.

         For classification, use accuracy as the primary model
         selection metric and report weighted F1 alongside it.
      
         Installed versions: scikit-learn {sandbox_packages["scikit-learn"]}, pandas {sandbox_packages["pandas"]} and apply the version number only for these two don't use it for other libraries. Use only APIs that exist in these versions.")"""
      )),
      HumanMessage(content=prompt),

   ])
      
   except Exception as e:
      logger.exception("Analyst failed to generate plan")
      return {
         "problems": [f"Analyst could not produce a plan: {e}"],
         "plan_status": "failed"
      }   
   
   target_stats = {}

   if plan.task_type == "regression":
      df = pd.read_csv(state["dataset_name"])

      if plan.target_column in df.columns:
            target_stats = inspect_target(
         df,
         plan.target_column
      )
   return {
      "plan": plan,
      "plan_text": plan.model_dump_json(indent=2),
      "dataset_details": str(details),
      "target_stats": target_stats,
      "project_plan": plan.model_dump_json(),
      "llm_calls": state.get("llm_calls", 0) + 1,
      "messages": [AIMessage(content="Analysis done")],
      "dependencies": plan.dependencies
   }

# plan validation 
def validate(df, plan: Plan) -> list[str]:
   problems = []
   if plan.target_column not in df.columns:
      return [f"target '{plan.target_column}' is not a column"]
   y = df[plan.target_column]

   if y.isna().all():
      problems.append("target is entirely missing")

   if plan.task_type == "classification":
      counts = y.value_counts()
      if y.nunique() > max(20, 0.05 * len(y)):
         problems.append(f"target '{plan.target_column}' has {y.nunique()} unique values "
                           f"for {len(y)} rows, so it looks continuous. Choose a categorical target.")
      if counts.min() < 2:
         problems.append("some classes have only 1 sample")
   else:
      if not pd.api.types.is_numeric_dtype(y):
         problems.append("regression target is not numeric")
   return problems

def validator_node(state: MLProjectState):
   logger.info("Validator - Validating ML plan")
   plan = state.get("plan")
   if plan is None:
      return {
         "problems": state.get("problems") or ["No plan was produced."],
         "plan_attempts": state.get("plan_attempts", 0) + 1,
      }

   df = pd.read_csv(state["dataset_name"])
   req = plan.requested_target.strip()
   if req and req not in df.columns:          
      return {
         "fatal_error": f"Target '{req}' is not in the dataset. Columns: {list(df.columns)}",
         "problems": [],
         "plan_attempts": state.get("plan_attempts", 0) + 1,
      }
   problems = validate(df, plan)
   problems.extend(
    validate_dependencies(plan.dependencies)
)
   logger.info("Requested dependencies: %s", plan.dependencies)
   logger.info("Validation problems: %s", problems)
   return {
      "problems": problems,
      "plan_attempts": state.get("plan_attempts", 0) + 1 if problems else 0,
   }

# dependency
def requirements(state:MLProjectState):
   logger.info("Dependencies - Generating requirements")
   lib_needed = state['dependencies']
   with open("generated_requirements.txt", "w") as f:
      for item in lib_needed:
         item = (
               item.strip()
               .replace("\u2013", "-")
               .replace("\u2014", "-")
               .replace("\u2011", "-")
               .replace("\u2010", "-")
               .replace("\u2212", "-")
         )

         f.write(item + "\n")
   return{
      "requirements_needed": "generated_requirements.txt"
   }

def install_dependencies(state: MLProjectState):
   logger.info("Dependencies - Installing packages")
   remaining = get_remaining_time(state)

   if remaining <= 0:
      return {
         "dependency_status": "failed",
         "dependency_logs": "Overall workflow time budget exhausted"
      }

   problems = validate_dependencies(state['dependencies'])
   if problems:
        return {
            "dependency_status": "failed",
            "dependency_logs": "\n".join(problems)
        }
       
   return {
        "dependency_status": "success",
        "dependency_logs": "All required packages are available in the sandbox",
        "messages": [
            AIMessage(content="Sandbox dependencies verified successfully")
        ]
    }
#    try:
#       result = subprocess.run(
#          [
#             sys.executable,
#             "-m",
#             "pip",
#             "install",
#             "-r",
#             state["requirements_needed"]
#          ],
#          capture_output=True,
#          text=True,
#          timeout=timeout,
#          env=get_safe_env()
#       )
#       if result.returncode != 0:
#          return {
#                "dependency_status": "failed",
#                "dependency_logs": result.stderr
#          }
      
#       return {
#                "dependency_status": "success",
#                "dependency_logs": result.stdout,
#                "messages": [AIMessage(content="Dependencies installed successfully")
#                            ]
#                      }
#    except subprocess.TimeoutExpired:
#       return{
#          "dependency_status": "failed",
#          "dependency_logs": (
#          "Dependency installation timed out after 300 seconds. "
#          "Check the internet connection and package availability "
#          "before increasing the timeout."
#       )
#       }
#    except OSError as e:
#       return {
#          "dependency_status": "failed",
#          "dependency_logs": str(e)
#       }

# coding node
def coding_node(state: MLProjectState,
                    runtime: Runtime[LLMContext]):
    sandbox_packages = get_sandbox_packages()

    coder_model = runtime.context["coder_model"]
    logger.info("Coder - Generating Python script")
    query = state["plan_text"]
    dataset = state["dataset_name"]
    prompt = f"ML plan: {state['plan_text']}\nDataset path: dataset.csv"
    prompt += (
    "\nAvailable sandbox packages:\n"
    f"{json.dumps(sandbox_packages, indent=2)}\n"
    "Use only libraries already installed in the sandbox. "
    "Do not request additional package installations."
)
    if state.get("retry_feedback"):
        prompt += (
            f"\n\nIMPORTANT: this is a retry.\n{state['retry_feedback']}\n\n"
            f"Previous script:\n{state.get('generated_code', '')}\n\n"
            "Fix the underlying issue. Do not repeat the same mistake. "
            "Return the full corrected script."
        )
    try:
     response = safe_invoke(coder_model,[
        SystemMessage(content=(

                """You are an expert ML engineer. Write ONE complete Python script.

                Give the code which executes, loads the CSV, preprocesses it, splits train/validation, trains the models in the plan, evaluates with the plan's metric, and makes sure to use the updated metrics.

                **Evaluation rules (follow exactly):**

                - If the task is classification: report accuracy, f1 (weighted), and a confusion matrix. Add roc_auc only if the target is binary. Never compute mse, rmse, mae or r2.
                - If the task is regression: report r2, rmse and mae. Compute rmse with sklearn.metrics.root_mean_squared_error. If the installed scikit-learn version does not provide this function, use a NumPy-based compatibility fallback to calculate RMSE. Never use accuracy or a confusion matrix.
                - Save only ONE main score per model to results.json, as a number where higher is better: accuracy for classification, r2 for regression.
                - Save results.json as {"ModelName": score}, one entry per model. Never use a metric name as a key.
                - When using OneHotEncoder:
                        1. Always use sparse_output=False.
                        2. Never use the deprecated sparse argument.
                        3. Use handle_unknown="ignore".
                        4. Use min_frequency to group rare categories.
                        5. Consider min_frequency=20 as a starting point,
                            but adjust it according to the dataset size and
                            categorical feature distribution.
                - Every score must be measured the same way: 5-fold cross-validated main score on the training data. Use accuracy for classification and r2 for regression. Report held-out test metrics for every successfully evaluated candidate through evaluate_models().
                Use consistent model names in results.json and in the
                dictionary passed to evaluate_models().
                Never use test metrics for model selection.
                - THIS IS MANDATORY! Use random_state=42 for the split and if 'random_state' is in the models parameter then used it there too. Use cross-validation to compute the score for each model.
                - For classification, use StratifiedKFold with shuffle=True and random_state=42. For regression, use KFold with shuffle=True and random_state=42.
                - Ensure the number of CV folds is valid for the training data. For classification, the number of folds must not exceed the number of samples in the smallest class. For regression, ensure each validation fold has enough samples for the R2 calculation. Use fewer folds only when 5-fold CV is not statistically possible, and clearly report the reason. Never allow an invalid CV configuration to silently fail.
                - Ensure all CV scores are computed using only the training partition, not the held-out test data.
                - The results.json main score must be the mean cross-validation score, not the held-out test score. Print held-out test metrics separately.
                - Importing evaluate_models is not sufficient.
                - You MUST call evaluate_models() after model training.
                - Pass all successful candidate pipelines to this function.
                - Never replace this function with manually written test evaluation.
                Put only raw Python in the code field and don't add any text like ```python. Just pure Python code.

                Before generating code, verify that every column reference belongs to the DataFrame being accessed. Remember that after separating features and target, the target column is no longer part of X. Use the original DataFrame or the separate target variable when performing target-based calculations.

                **EXPLORATORY DATA ANALYSIS:**
                - Generate a minimal EDA visualization if matplotlib
                is listed in the plan's dependencies.
                - Use matplotlib's non-interactive Agg backend.
                - Save the visualization as eda.png using plt.savefig().
                - Close the figure after saving it.
                - Never call plt.show().
                - EDA must not influence model selection using held-out
                test data.

                **When generating preprocessing code:**

                1. Never assume that all columns not explicitly listed as categorical are numeric.
                2. Identify categorical columns dynamically using pandas select_dtypes.
                3. Identify numerical columns dynamically using pandas select_dtypes.
                4. Never apply StandardScaler to string columns.
                5. Identify high-cardinality categorical features and identifier-like or free-text columns.

                - Use unique-value counts and cardinality ratios (unique values / total rows) to identify them.
                - Do not automatically one-hot encode such columns.
                - Drop columns that are primarily identifiers or have little meaningful predictive information.
                - If a high-cardinality feature contains useful information, choose an appropriate encoding strategy and justify the choice.
                - Do not drop potentially useful features solely because they have many unique values.
                - Make cardinality-based decisions using the training data rather than fitting preprocessing decisions using the held-out test data.

                6. Use ColumnTransformer to apply the appropriate transformations to each feature type.
                7. Ensure all columns passed to the preprocessing pipeline are handled appropriately.
                8. Use exactly the plan's target_column as y. For classification, only pass stratify=y to train_test_split if every class has at least 2 samples and the resulting split can accommodate every class; otherwise omit stratify.
                9. Handle datetime and boolean columns explicitly. Do not silently pass unsupported column types into StandardScaler or OneHotEncoder.
                10. Ensure that preprocessing is fitted only on training data through the pipeline, preventing data leakage.
                11. All regression metrics, including cross-validation and held-out test metrics, must use the original target scale.
                12. If target transformation is justified by the plan, prefer TransformedTargetRegressor to ensure predictions are automatically inverse-transformed.
                13. Never compare tranformed predictions against untransformed target values.
                
                **PERFORMANCE RULES:**
                - Avoid nested parallelism between cross-validation,
                hyperparameter search and model training.
                - Use min_frequency to group rare categorical values.
                Adjust the threshold according to dataset size.
                - For forest regressors, consider max_features=0.7
                as a starting configuration.
                - Pass random_state=42 only to estimators that support it.
                - Avoid unnecessarily large hyperparameter search spaces.

                **PIPELINE STRUCTURE AND SAMPLING RULES (VERY IMPORTANT):**

                1. If the ML plan requires sampling techniques such as SMOTE, SMOTENC, RandomUnderSampler or RandomOverSampler, use imblearn.pipeline.Pipeline.
                2. If no sampling technique is required, a normal sklearn.pipeline.Pipeline is acceptable.
                3. When using imblearn.pipeline.Pipeline, NEVER place another sklearn.pipeline.Pipeline or imblearn.pipeline.Pipeline directly as an intermediate step in its steps list.
                4. This restriction applies to direct intermediate steps only. It does NOT prohibit using sklearn.pipeline.Pipeline objects inside a ColumnTransformer. Numerical and categorical preprocessing pipelines inside a ColumnTransformer are valid.
                5. Prefer the following structure when sampling is required:

                - A ColumnTransformer as the preprocessing step.
                - A sampler as a separate step after preprocessing.
                - The final machine learning estimator as the last step.

                6. Example of the expected structure:

                preprocessor = ColumnTransformer([...])

                pipeline = ImbPipeline([
                    ("preprocessor", preprocessor),
                    ("sampler", SMOTE(random_state=42)),
                    ("model", estimator)
                ])

                7. Do not put a sampler inside a normal sklearn Pipeline or directly inside a ColumnTransformer. Samplers must use the appropriate imblearn pipeline mechanism.
                8. Ensure that all intermediate steps in an imblearn Pipeline implement the appropriate transformation or sampling interface. Do not use a Pipeline object as a direct intermediate step.
                9. Ensure the last step is a valid estimator implementing fit and predict.
                10. Do not perform SMOTE, oversampling or undersampling before train_test_split.
                11. Do not manually resample the complete training dataset before cross-validation. The sampler must execute inside the pipeline so that resampling happens independently within each CV training fold.
                12. Check whether the selected sampler is feasible for the available class distribution. For example, SMOTE requires sufficient minority-class samples for its k_neighbors setting. Adjust the sampler parameters when possible or choose an appropriate alternative when SMOTE cannot be applied.
                13. If a sampler is used, ensure that the preprocessing representation is compatible with that sampler.
                14. Use the complete pipeline as the estimator passed to cross-validation, GridSearchCV or RandomizedSearchCV.
                15. Ensure hyperparameter names match the actual pipeline step names, using the correct double-underscore notation, such as model__n_estimators.
                16. Do not create unnecessary nested pipelines. Prefer a ColumnTransformer for combining multiple preprocessing operations.
                
                **MODEL TRAINING AND HYPERPARAMETER SEARCH:**

                1. Train every model specified in the ML plan.
                2. Use separate pipeline instances for different models.
                3. Ensure all models are evaluated using the same CV strategy and scoring metric.
                4. Ensure the estimator passed to GridSearchCV or RandomizedSearchCV is the complete preprocessing, sampling and model pipeline.
                5. Ensure all parameter grid keys correspond to actual named pipeline steps and estimator parameters.
                6. During debugging, use error_score='raise' in hyperparameter search so that the actual underlying exception is exposed instead of hiding it behind multiple failed-fit warnings.
                7. Do not silently discard models when they fail. Report the model name and the underlying reason for failure.

                **VALIDATION BEFORE RETURNING THE CODE:**

                Before generating the final script, verify:

                - All imports are correct.
                - All referenced variables are defined before use.
                - Every DataFrame column reference is valid.
                - The target column exists in the original DataFrame.
                - The target is separated from X correctly.
                - Pipeline steps are valid.
                - Verify that evaluate_models() is both imported and called.
                - No nested Pipeline is used as a direct intermediate step inside imblearn.Pipeline.
                - ColumnTransformer correctly handles numerical, categorical and other supported feature types.
                - The sampler is placed after preprocessing and before the estimator.
                - No data leakage occurs during splitting, preprocessing, sampling or cross-validation.
                - Hyperparameter names in RandomizedSearchCV or GridSearchCV match the actual pipeline step names.
                - The scoring metric is appropriate for the classification or regression task.
                - The pipeline can be cloned by scikit-learn.
                - The code is compatible with the installed library versions.
                - results.json contains only the intended main score per model.
                - The generated script is complete and executable.
                - never mix transformed and original units in metrics
                If any configuration is invalid, fix it before returning the code rather than silently generating potentially failing code.
                
                **EXTERNAL EVALUATION MODULE:**
                - Always load the dataset from "dataset.csv".
                - Use relative paths for all generated output files.
                - A local evaluation.py module already exists.
                - Import evaluate_models using:
                    from evaluation import evaluate_models
                - Function signature:
                evaluate_models(pipelines, X_train, y_train,
                                X_test, y_test, task_type)
                - Pass a dictionary of model names and complete pipelines.
                - Use tuned pipelines when hyperparameter tuning is performed.
                - Evaluate all successful candidate models during final evaluation.
                - Do not regenerate or duplicate the evaluation function.
                - Do not include local modules such as evaluation.py in the generated dependency list.
                - Keep results.json restricted to mean CV scores.
                - Never use test metrics for model selection or improvement.
                - Calling evaluate_models() is MANDATORY, not optional.
                - Importing the function without calling it is invalid.
                - Call evaluate_models() exactly once after completing
                cross-validation and model selection.
                - Pass all successfully evaluated candidate pipelines.
                - Do not manually implement held-out test evaluation.
                - Do not duplicate the metrics printed by evaluate_models().
                - Never use the returned test metrics for model selection
                or improvement decisions.

                **LIBRARY COMPATIBILITY:**

                1. Generate code compatible with the installed versions of pandas, scikit-learn, imbalanced-learn and other libraries.
                2. Detect installed API support where necessary instead of assuming the latest version.
                3. Do not use deprecated or removed parameters.
                4. OneHotEncoder: always use sparse_output=False. NEVER use the argument 'sparse', it was removed from scikit-learn.
                5. For RMSE, use sklearn.metrics.root_mean_squared_error when available and a NumPy-based compatibility fallback otherwise.
                6. Do not assume that the latest library versions are installed.
                7. Ensure imbalanced-learn and scikit-learn are installed in compatible versions if the plan requires imbalanced-learn. Do not silently change the environment or fabricate compatibility.
                8. Import only from:
                    - Python standard library
                    - pandas
                    - numpy
                    - scikit-learn
                    - Additional dependencies explicitly listed in the 'ML Plan'.
                    - The existing local evaluation.py module for evaluate_models().
                    Never introduce an external dependency that is not listed in the plan.
                Return the complete corrected Python script, with no markdown fences or explanations."""

        )),

        HumanMessage(content=prompt)
    ])

    except Exception as e:
        logger.exception("Coder inference failed")

        return {
            "generated_code": "",
            "fatal_error": f"Coder inference failed: {type(e).__name__}",
            "llm_calls": state.get("llm_calls", 0) + 1
        }
    logger.info("Coder response length: %d", len(response.content))
    logger.info("Coder response preview: %r", response.content[:500])
    return {
        "generated_code": response.content,
        "messages": [response],
        "llm_calls": state.get("llm_calls", 0) + 1
    }
# save code 
def save_gen_code(state: MLProjectState):
    logger.info("Writer - Saving generated code")

    code = state["generated_code"].strip()

    logger.info("Writer received: %d characters", len(code))

    if not code:
        raise ValueError("Writer received empty Python code")

    with open("model.py", "w", encoding="utf-8") as f:
        f.write(code)

    logger.info("Writer saved: %d characters", len(code))

    return {
        "saved_code": "model.py",
        "messages": [
            AIMessage(content="Saved code to model.py")
        ]
    }

def get_remaining_time(state: MLProjectState) -> float:
   elapsed = time.monotonic() - state["started_at"]
   return max(0, state["max_runtime"] - elapsed)

# executor node
def executor_node(state: MLProjectState):
    logger.info("Executor - Running generated script")
    for file in ("results.json", "test_results.json", "eda.png"):
        Path(file).unlink(missing_ok=True)

    if state.get("dependency_status") == "failed":
        return {
        "execution_status": "failed",
        "execution_logs": "",
        "evaluation_result": (
            "Sandbox dependency validation failed:\n"
            + state.get("dependency_logs", "")
        )
    }
    errors = ""
    logs = ""
    returncode = 1
    remaining = get_remaining_time(state)

    if remaining <=0:
        return{
            "execution_status": "failed",
            "execution_logs": "",
            "evaluation_result": "Overall workflow time budget exhausted"
        }
    timeout = min(state.get("execution_timeout", 300),remaining)
    try:
        workspace = prepare_workspace(
            dataset_path=state['dataset_name'],
            script_path= "model.py",
            evaluation_path="evaluation.py"
        )

        result = run_in_sandbox(
            workspace,
            script_name= "model.py",
            timeout= timeout
        )
        status = "success" if result.returncode == 0 else "failed"
        logs, errors, returncode = result.stdout, result.stderr, result.returncode
        if status == 'success':
            artifacts = collect_artifacts(
                workspace=workspace,
                destination=Path.cwd()
            )
            logger.info("Collected artifacts: %s", artifacts)
    except subprocess.TimeoutExpired:
        status = "failed"
        errors = f"Script timed out after {timeout:.1f} seconds"
    except (OSError,ValueError) as e:
        returncode = 1
        status = "failed"
        errors = str(e)

    with open("output.txt", "w", encoding="utf-8") as f:
        f.write("MODEL OUTPUT:\n" + logs + "\n\nWARNINGS / ERRORS:\n" + errors)

    update = {
        "execution_status": status,
        "execution_logs": logs,
        "evaluation_result": errors if returncode != 0 else "",
        "messages": [AIMessage(content="Code executed")],
    }

    if status == "success":
        try:
            with open("results.json") as f:
                scores = json.load(f)
            if not isinstance(scores, dict) or not scores:
                raise ValueError("results.json must contain model scores")

            for model, score in scores.items():
                if (
                    isinstance(score, bool)
                    or not isinstance(score, (int, float))
                    or not math.isfinite(score)
                ):
                    raise ValueError(f"Invalid score for {model}: {score}")
            try:
                with open("test_results.json", encoding="utf-8") as f:
                    test_results = json.load(f)

                if not isinstance(test_results, dict):
                    test_results = {}

            except (FileNotFoundError, json.JSONDecodeError):
                test_results = {}

            best_model_name = max(scores, key=scores.get)
            new_score = scores[best_model_name]
            logger.info(
                    "Evaluator - %s | CV score: %.4f",
                    best_model_name,
                    new_score
                )
            prev_best = state.get("best_score", float("-inf"))
            if new_score > prev_best:
                logger.info("Evaluator - New best model found")
                shutil.copy("model.py", "best_model.py")
                shutil.copy("output.txt", "best_output.txt")
                shutil.copy(state["requirements_needed"], "best_requirements.txt")
                if Path("eda.png").is_file():
                    shutil.copy("eda.png", "best_eda.png")
                else:
                    Path("best_eda.png").unlink(missing_ok=True)

                update['best_plan'] = state['plan']
                update['best_model_name'] = best_model_name        
                metrics = test_results.get(best_model_name, {})
                update["best_test_results"] = metrics if isinstance(metrics, dict) else {}
            update["best_score"] = max(prev_best, new_score)
            update["history"] = [{
                                "models": list(scores.keys()),
                                "scores": scores,
                                "feedback_used": state.get("last_improve_feedback", "")
                            }]
  
        except (FileNotFoundError, json.JSONDecodeError, ValueError, TypeError):
            update["execution_status"] = "failed"
            update["evaluation_result"] = (
                "Script ran but did not write a valid results.json "
                "with a numeric score per model."
            )

    return update

# score router
def score_router(state: MLProjectState):
    if get_remaining_time(state) <= 0:
      print("Maximum workflow runtime reached.")
      return END
    
    if state["execution_status"] != "success":
      if state["iteration"] >= MAX_ATTEMPTS:
          if state.get("history"):
              return "finalize"
          return END
      return "diagnose"
    scores = [max(h["scores"].values()) for h in state["history"]]

    if state.get("best_score", float("-inf")) >= state["target_score"]:
      return END
    if state.get("improve_attempts", 0) >= 3:
      return "finalize"

    patientce = 2
    min_delta = 0.01

    no_improvement = 0
    best = scores[0]
    for score in scores[1:]:
      if score - best >= min_delta:
          no_improvement = 0
      else:
          no_improvement +=1
      best = max(best, score)
    if no_improvement >= patientce:
      return "finalize"

    return "improve"

# improve node
def improve_node(state: MLProjectState):
    logger.info("Improve - Exploring model improvements")
    score = state.get("best_score", float("-inf"))
    target = state["target_score"]

    task_type = state['plan'].task_type
    metric = "R2" if task_type =="regression" else "accuracy"

    recent = [{
                "models": h["models"], 
                "scores": h["scores"]
               }
                for h in state.get("history", [])[-3:]
                if "scores" in h]
   
    feedback = f"""
    
    Primary metric: {metric}
    Current best mean CV score: {score}
    Target mean CV mean: {target}
    
    Results so far: {recent}

    Keep the best-performing model.

    Try ONE improvement:
    - Hyperparameter tuning
    - Feature selection
    - Scaling where applicable
    - Class weighting if classification is imbalanced

    Do not change the target column, task type, primary metric, data split or CV strategy.

    DO not change which columns are treated as missing or dropped unless the data justifies it.

    Never use held-out test metrics for improvement
    """
    return {
        "feedback": feedback,
        "last_improve_feedback": feedback,
        "retry_feedback": "",         
        "improve_attempts": state.get("improve_attempts", 0) + 1,
    }

def diagnose_node(
                state: MLProjectState,
                runtime: Runtime[LLMContext]
                      ):
    routing_llm = runtime.context["routing_llm"]
    logger.info("Diagnose - Analyzing execution failure")
    logs = (state.get("evaluation_result", "") + "\n" + state.get("execution_logs", ""))[-2000:]

    messages = [
        SystemMessage(content=(
            "A generated ML script failed. Decide who must fix it.\n"
            "- Choose 'analyst' if dependency installation failed because the plan contains invalid, unavailable or incompatible package requirements"
            "- Choose 'analyst' if the PLAN is wrong: a wrong target column, wrong task type, "
            "a column that doesn't exist, or an unsuitable preprocessing choice.\n"
            "- Choose 'coder' if the plan is fine but the SCRIPT is wrong: import errors, "
            "deprecated or wrong function arguments, syntax errors, dtype handling.\n"
            "If unsure, choose 'coder'."
        )),
        HumanMessage(content=(
            f"Plan written by the analyst:\n{state['plan_text']}\n\n"
            f"Script written by the coder:\n{state['generated_code']}\n\n"
            f"Error output:\n{logs}"
        )),
    ]

    decision = None
    for _ in range(2):                
        try:
            decision = safe_structured_invoke(routing_llm, messages)
            break
        except Exception as e:
            print("diagnose call failed:", e)

    if decision is None:   
        who, why = "coder", "Diagnosis call failed; defaulting to coder."
    else:
        who, why = decision.responsible_node, decision.reason
    logger.info("Diagnose - %s", why)
    logger.info("Router - Returning to %s", who)
    return {
        "retry_decision": who,
        "retry_feedback": f"Previous attempt failed.\nDiagnosis: {why}\nError output:\n{logs}",
        "llm_calls": state.get("llm_calls", 0) + 1,
        "iteration": state.get("iteration", 0) + 1,
        "feedback": "", 
        "messages": [AIMessage(content=f"Diagnosis: {who} - {why}")],
    }
def route_after_validate(state):
    if state.get("fatal_error"):
        return END
    if state["problems"] and state["plan_attempts"] < 3:
        return "analyst"
    if state["problems"]:
        return END  
    return "coder"

def route_after_coder(state: MLProjectState):
    if state.get("fatal_error"):
        return END

    return ["requirements", "write_code"]


def route_after_diagnose(state: MLProjectState):
    return state["retry_decision"]

def finalize_node(state:MLProjectState):
    logger.info("Finalize - Executing best script in sandbox")

    remaining = get_remaining_time(state)
    
    if remaining <=0:
        return{
            "finalization_status": "failed",
            "evaluation_result": "Overall workflow time budget exhausted"
        }
    timeout = min(
    state.get("execution_timeout", 300),
    remaining
)
    if not Path("best_model.py").is_file():
        return{
            "finalization_status": "failed",
            "evaluation_result": "No best_model.py found"
        }
    try:
        workspace = prepare_workspace(
            dataset_path=state['dataset_name'],
            script_path="best_model.py",
            evaluation_path="evaluation.py"
        )
        # result = subprocess.run([sys.executable, "best_model.py"],
        #                         capture_output=True,
        #                         text = True, 
        #                         timeout=timeout,
        #                         env=get_safe_env())
        result = run_in_sandbox(workspace, script_name="model.py",
                                timeout=timeout)
        status = 'success' if result.returncode == 0 else "failed"
        with open("final_output.txt", "w", encoding='utf-8') as f:
            f.write(
                "Final output from the best model:\n" + result.stdout + "\n" + result.stderr)
        return {
            "finalization_status": status,
            "evaluation_result": result.stderr if status == "failed" else state.get("evaluation_result", "")
        }
    except subprocess.TimeoutExpired:
        return{
            "finalization_status": "failed",
            "evaluation_result": (
                f"Finalization timed out after {timeout} seconds. "
               "Check the remaining workflow budget and training cost "
                "before increasing --timeout or --max_runtime."
            )
        }
    except (OSError,ValueError) as e:
        return {
            "finalization_status": "failed",
            "evaluation_result": str(e)
        }

# outlier checker node
def outlier_check_node(state:MLProjectState):
    logger.info("Outliers - Checking target distribution")
    if state.get("outlier_checked", False):
        return {}
    df = pd.read_csv(state['dataset_name'])
    target = state['plan'].target_column  

    if state['plan'].task_type != "regression":
        return {
            "outlier_checked": True,
            "outlier_report": "Skipped: classification task"
        }
    
    if not pd.api.types.is_numeric_dtype(df[target]):
        return {
            "outlier_checked": True,
            "outlier_report": "Skipped: Non-numeric target!"
        }
    q1 = df[target].quantile(0.25)    
    q3 = df[target].quantile(0.75)    
    iqr = q3 - q1
    multipliers = {
        "1":1.5, "2":3, "3": 5, "4": 10, "5":20
    }
    options = []
    has_outlier = False
    for key, multiplier in multipliers.items():
        upper_bound = q3 + (multiplier * iqr)
        mask = df[target] > upper_bound
        n_outliers = int(mask.sum())
        if n_outliers:
            has_outlier = True
        options.append(
                f"[{key}] {multiplier} IQR - {n_outliers} count"
            )
    options.append("[6] Keep all the rows")

    if not has_outlier:
        return {
            "outlier_checked": True,
            "outlier_report": "No upper-tail outliers detected"
        }
    answer = interrupt({
        "message":(
            f"Outliers analysis for '{target}':\n"
            + "\n".join(options)
        ),
        "question": "Select the outlier strategy "
    })
    answer = answer.strip()
    if answer not in multipliers:
        return{
            "outlier_checked": True,
            "outlier_report": "All outliers retained"
        }
    multiplier = multipliers[answer]
    upper_bound = q3 + multiplier * iqr
    mask = df[target] > upper_bound
    n_outliers = int(mask.sum())
    
    if n_outliers == 0:
        return {
            "outlier_checked": True,
            "outlier_report": f"No outliers removed using {multiplier} IQR"
        }

    cleaned_df = df[~mask]
    path = Path(state['dataset_name'])
    output_dir = Path(state['output_dir'])
    output_dir.mkdir(parents=True, exist_ok=True)

    cleaned_path = output_dir / f"cleaned_{path.name}"
    cleaned_df.to_csv(cleaned_path, index=False)

    return {
            "dataset_name": str(cleaned_path),
            "outlier_checked": True,

            "outlier_report": (
            f"Removed {n_outliers} outliers "
            f"using {multiplier} IQR"
        )
        }
def cleanup_artifact():
    files = [
        "results.json",
        "test_results.json",
        "eda.png",
        "best_eda.png",
        "best_model.py",
        "model.py",
        "output.txt",
        "best_output.txt",
        "final_output.txt",
        "generated_requirements.txt",
        "best_requirements.txt"
    ]
    for file in files:
        path = Path(file)

        if path.is_file():
            path.unlink()


workflow = StateGraph(MLProjectState, context_schema=LLMContext)

# nodes
workflow.add_node("analyst", analyst_node)
workflow.add_node("coder", coding_node)
workflow.add_node("improve", improve_node)
workflow.add_node("validator", validator_node)
workflow.add_node("requirements", requirements)
workflow.add_node("install_dependencies", install_dependencies)
workflow.add_node("write_code", save_gen_code)
workflow.add_node("execute_code", executor_node)
workflow.add_node("diagnose", diagnose_node)
workflow.add_node("finalize", finalize_node)
workflow.add_node("outlier_check", outlier_check_node)

# flow
workflow.add_edge(START, "analyst")
workflow.add_edge("analyst", "validator")
workflow.add_conditional_edges(
    "validator",
    route_after_validate,
    {"analyst": "analyst", "coder": "outlier_check", END: END}
)
workflow.add_edge("outlier_check", "coder")

workflow.add_conditional_edges(
    "coder",
    route_after_coder,
    
        ["requirements", "write_code", END]
    
)
workflow.add_edge("requirements", "install_dependencies")

workflow.add_edge(
    ["install_dependencies", "write_code"],
    "execute_code"
)
workflow.add_conditional_edges(
    "execute_code",
    score_router,
    {
        "diagnose": "diagnose",
        "improve": "improve",
        "finalize":"finalize",
        END: END
    }
)
workflow.add_conditional_edges(
    "diagnose",
    route_after_diagnose,
    {"analyst": "analyst", "coder": "coder"}
)
workflow.add_edge("improve", "analyst")
workflow.add_edge("finalize", END)


agent = workflow.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": str(uuid4())}, "recursion_limit": 100}



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="This is a multi agent system that can build you any Machine Learning Project")
    parser.add_argument("--user_query", type=str, help="Tell the agent what do you wanna build")
    parser.add_argument("--dataset_name", type=str, help="Tell your agent the path of the dataset")
    parser.add_argument("--target_score", type=float, default = 0.8, help="stop when the CV score reaches this ")
    parser.add_argument("--out", type = str, default="output")
    parser.add_argument("--timeout", type= int, default=300, help="Maximum model execution time in seconds!")
    parser.add_argument("--max_runtime", type=int, default=1320, help ="Overall workflow budget in seconds")
    parser.add_argument("--provider", 
                        choices=['ollama', 'groq', 'openai', 'openrouter'],
                        type=str, default= "ollama",help="Enter the LLM provider you want to use")
    parser.add_argument("--model", type=str, default=None,help="Select the LLM")
    parser.add_argument("--api_key", type=str, help="Enter the API key of the LLM")
    parser.add_argument("--base_url", type=str, default= "http://localhost:11434" ,help="Enter the API key of the LLM")

    args = parser.parse_args()

    if not Path(args.dataset_name).is_file():
        parser.error(f"dataset not found: {args.dataset_name}")

    if args.model is None:
        if args.provider == "ollama":
            args.model = "gpt-oss:20b"
        else:
            parser.error("--model is required for cloud providers")

    api_key = None

    if args.provider in ("groq", "openai", "openrouter"):
        api_key = os.getenv(f"{args.provider.upper()}_API_KEY")

        if not api_key:
            api_key = pwinput.pwinput(
                prompt=f"Enter {args.provider.upper()} API key",
                mask="*"
            )
        if not api_key.strip():
            parser.error("API key cannot be empty")

    try:
        model_list = get_available_models(
            provider=args.provider,
            api_key=api_key,
            base_url=args.base_url,
        )

    except Exception as e:
        parser.error(f"Provider connection failed: {e}")

    # Validate selected model
    if args.model not in model_list:
        parser.error(
            f"Model '{args.model}' is unavailable.\n"
            f"Available models: {', '.join(model_list)}"
        )
    print(f"Model '{args.model}' is available.")

    llm_config = {
        "provider": args.provider,
        "model": args.model,
        "api_key": api_key,
        "base_url": args.base_url
    }

    llm = create_llm(
    **llm_config,
    max_tokens=None if args.provider == "openrouter" else 2048
)

    coder_model = create_llm(
    **llm_config,
    max_tokens=None if args.provider == "openrouter" else 8192
)

    router_model = create_llm(
        **llm_config,
        max_tokens=1024
    )

    compatibility_model = create_llm(
        **llm_config,
        max_tokens=512
    )

    print(f"Checking compatibility of {args.model}...")

    compatibility = check_model_compatibility(compatibility_model)

    if not compatibility["compatible"]:
        parser.error(
            f"Model '{args.model}' failed compatibility checks.\n"
            f"Details: {compatibility}"
        )

    print(f"Model '{args.model}' is compatible with IteraML.")
    structured_method = compatibility["structured_method"]

    print(
        f"Structured output method: {structured_method}"
    )
    llm_context: LLMContext = {
        "structured_llm": create_structured_llm(
            model=llm,
            schema=Plan,
            method=structured_method
        ),

        "coder_model": coder_model,

        "routing_llm": create_structured_llm(
            model=router_model,
            schema=RetryDecision,
            method=structured_method
        )
    }
    cleanup_artifact()   
    initial_state = {
            # workflow tracking
            "messages": [],
            "llm_calls": 0,

            # user input
            "user_query": args.user_query,
            "dataset_name": args.dataset_name,
            "target_score": args.target_score,
            "output_dir": args.out,

            # analyst output
            "dataset_details": "",
            "plan_text": "",
            "plan_status": "",

            # validator output
            "problems": [],
            "plan_attempts": 0,
            "fatal_error": "",

            # outlier output
            "outlier_checked": False,
            "outlier_report": "",

            # coder output
            "generated_code": "",

            # dependency output
            "dependencies": [],
            "dependency_status": "",
            "dependency_logs": "",

            # executor output
            "execution_status": "",
            "execution_logs": "",
            "evaluation_result": "",

            # retry output
            "iteration": 0,
            "retry_feedback": "",

            # improvement output
            "feedback": "",
            "improve_attempts": 0,
            "last_improve_feedback": "",

            # evaluator output
            "history": [],
            "best_score": float("-inf"),
            "best_model_name": "",
            "best_test_results": {},

            # finalization output
            "finalization_status": "not_required",

            # runtime tracking
            "started_at": time.monotonic(),
            "max_runtime": args.max_runtime,
            "execution_timeout": args.timeout,
        }
    result = agent.invoke(initial_state, config=config, context= llm_context)
    while result.get("__interrupt__"):
        payload = result["__interrupt__"][0].value
        print(payload['message'])
        approval = input(payload['question'] + ": ").strip()
        while approval not in ("1", "2", "3", "4", "5", "6"):
            approval = input("Enter a valid option (1-6): ").strip()
        
        result = agent.invoke(
            Command(resume=approval),
            config=config,
            context=llm_context
        )
    with open("runs.jsonl", "a") as f:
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
    f"- Goal: {args.user_query}",
    f"- Dataset: {args.dataset_name}",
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
    print("\n" + report)

    source = Path.cwd()
    output_path = Path(args.out)
    output_path.mkdir(parents=True, exist_ok=True)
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
    if Path("best_model.py").is_file():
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