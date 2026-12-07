# IteraML

## Demo

![IteraML Demo](assets/demo.gif)

> End-to-end autonomous ML workflow using OpenAI.
> Recording accelerated 3× for demonstration.
**An Agentic Machine Learning Builder**

Plan. Generate. Train. Evaluate. Improve.

IteraML is an LLM-powered multi-agent system that automates the process of building machine learning solutions from tabular datasets. Given a CSV dataset and a natural language objective, the system generates an ML plan, writes executable Python code, trains candidate models, evaluates their performance, diagnoses execution failures, and iteratively improves the solution.

Built using Python, LangGraph, Ollama and scikit-learn.

## Key Features

- Natural language-driven machine learning project generation.
- Automated dataset inspection and ML planning.
- Dataset and target column validation.
- Interactive IQR-based outlier handling for regression tasks.
- Automated Python code generation and dependency installation.
- Support for regression, binary classification and multiclass classification.
- Cross-validation-based model selection.
- Automatic error diagnosis and execution retries.
- Iterative model improvement with patience-based early stopping.
- Best-performing script and evaluation result preservation.
- Configurable execution timeouts and workflow runtime budgets.
- Automated EDA visualizations and experiment reports.

## System Architecture

IteraML uses LangGraph to orchestrate a stateful workflow consisting of LLM-powered agents and deterministic processing nodes.

![Workflow Architecture](docs/workflow.png)

### Workflow Components

| Node | Responsibility |
|---|---|
| Analyst | Inspects dataset information and generates a structured ML plan. |
| Validator | Validates the target column, task type and dataset compatibility. |
| Outlier Check | Detects upper-tail target outliers and requests user approval before removal. |
| Coder | Generates a complete machine learning training script. |
| Requirements | Generates the dependencies required by the ML plan. |
| Dependency Installer | Installs required packages and captures installation failures. |
| Write Code | Saves the generated Python script. |
| Executor | Executes the script, validates evaluation results and preserves the best-performing solution. |
| Diagnose | Analyzes execution failures and routes corrections to the responsible agent. |
| Improve | Generates improvement feedback based on previous cross-validation scores. |
| Finalize | Re-executes the best-performing script when required. |

The workflow terminates when the requested CV score is achieved, improvement opportunities are exhausted, patience-based early stopping is triggered, or configured execution limits prevent further progress.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core application |
| LangGraph | Stateful agent orchestration |
| LangChain | LLM integration and structured outputs |
| Ollama | Local LLM inference |
| Pydantic | Structured output schemas |
| Pandas and NumPy | Dataset processing |
| Scikit-learn | Machine learning and evaluation |
| Pytest | Automated testing |
| Subprocess | Generated code execution |

Additional ML libraries are selected according to the generated ML plan.

## Getting Started

### Prerequisites

- Python 3.12 recommended
- Git
- Ollama installed and running
- Sufficient memory and computational resources for the selected LLM

### Installation

Clone the repository:

```bash
git clone https://github.com/zayed-ansari/IteraML.git
cd IteraML
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate the environment on Linux or macOS:

```bash
source .venv/bin/activate
```

On Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install the required dependencies:

```bash
python -m pip install -r requirements.txt
```

Download the default LLM:

```bash
ollama pull gpt-oss:20b
```

Ensure Ollama is running:

```bash
ollama serve
```

Skip this command if the Ollama server is already running.

The default configuration uses `gpt-oss:20b` with the Ollama server available at `http://localhost:11434`. The model configuration can currently be modified in `main.py`.

## Usage

Place a CSV dataset in an accessible directory and provide a natural language objective.

### Regression

```bash
python main.py \
    --user_query "Predict house prices" \
    --dataset_name datasets/data.csv \
    --target_score 0.70 \
    --timeout 300 \
    --max_runtime 1800 \
    --out output/housing
```

### Classification

```bash
python main.py \
    --user_query "Predict survival using Survived as the target column" \
    --dataset_name datasets/titanic.csv \
    --target_score 0.80 \
    --timeout 300 \
    --max_runtime 1800 \
    --out output/titanic
```

### CLI Arguments

| Argument | Description |
|---|---|
| `--user_query` | Natural language description of the ML objective. |
| `--dataset_name` | Path to the CSV dataset. |
| `--target_score` | Desired cross-validation score. |
| `--timeout` | Maximum duration of an individual model execution, in seconds. |
| `--max_runtime` | Overall cooperative workflow runtime budget, in seconds. |
| `--out` | Directory for generated experiment artifacts. |

Use a separate output directory for each experiment to avoid overwriting previous results.

## Evaluation Strategy

IteraML selects models using mean cross-validation scores rather than held-out test performance.

### Regression

- R² — primary selection metric
- Mean Absolute Error (MAE)
- Root Mean Squared Error (RMSE)

### Classification

- Accuracy — primary selection metric
- Weighted F1-score
- Confusion matrix
- ROC-AUC where applicable for binary classification

The system preserves the best-performing generated script according to its CV score, even if subsequent improvement attempts produce worse results.

The workflow also reports the absolute difference between the best CV score and the corresponding test score, flagging discrepancies greater than 0.15.

## Experimental Results

Four experiments were conducted using a locally running `gpt-oss:20b` model with low reasoning effort.

| Dataset | Task | Best Model | Target CV | Best CV | Test Score | Rounds | Runtime |
|---|---|---|---:|---:|---:|---:|---|
| Housing | Regression | GradientBoostingRegressor | 0.700 | 0.645 | 0.712 | 3 | 21m 55s |
| Titanic | Binary classification | XGBClassifier | 0.800 | 0.815 | 0.793 | 1 | 7m 46s |
| Pima Diabetes | Binary classification | RandomForestClassifier | 0.800 | 0.781 | 0.708 | 3 | ~14m 14s |
| Penguins | Multiclass classification | LogisticRegression | 0.950 | 0.993 | 1.000 | 1 | 12m 03s |

Housing scores represent R². Classification scores represent accuracy.

### Observations

- All four experimental workflows completed.
- Two experiments achieved their requested CV targets.
- Housing and Diabetes terminated below their requested targets while preserving their best-performing solutions.
- Titanic and Penguins achieved their targets in the initial successful round.
- The improvement mechanism correctly retained earlier solutions when subsequent rounds produced lower CV scores.

These results represent individual experimental runs and are not independently validated benchmarks. Performance may vary depending on the dataset, LLM, generated code, preprocessing decisions and available hardware.

## Generated Artifacts

Each experiment produces a collection of artifacts in its designated output directory.

```text
output/
└── experiment/
    ├── best_model.py
    ├── best_output.txt
    ├── final_output.txt
    ├── generated_requirements.txt
    ├── eda.png
    ├── plan.txt
    └── report.md
```

| Artifact | Description |
|---|---|
| `best_model.py` | Best-performing generated ML training script. |
| `best_output.txt` | Execution output from the best-performing round. |
| `final_output.txt` | Output from final re-execution, when required. |
| `generated_requirements.txt` | Dependencies required by the selected solution. |
| `eda.png` | Exploratory data analysis visualization, when generated. |
| `plan.txt` | Selected ML plan and reasoning. |
| `report.md` | Experiment summary, evaluation metrics and execution status. |

A cleaned CSV is also preserved when outlier removal is selected. Available artifacts depend on the execution outcome.

## Testing

IteraML includes 29 automated unit tests covering workflow decisions, validation and execution failure handling.

| Test Category | Tests |
|---|---:|
| Score routing and early stopping | 9 |
| Validator routing | 4 |
| Dataset validation | 5 |
| Outlier handling | 5 |
| Subprocess execution | 6 |
| **Total** | **29** |

The test suite uses pytest fixtures, temporary directories and mocked subprocess behaviour to verify application logic without requiring expensive LLM inference or model training.

Install development dependencies:

```bash
python -m pip install -r requirements-dev.txt
```

Run the tests:

```bash
python -m pytest tests/ -v
```

Latest local test result: **29 passed.**

## Project Structure

```text
IteraML/
├── main.py
├── tools.py
├── requirements.txt
├── requirements-dev.txt
├── README.md
├── .gitignore
├── docs/
│   └── workflow.png
└── tests/
    ├── test_routers.py
    ├── test_validator.py
    ├── test_outliers.py
    └── test_execution.py
```

## Limitations

- Currently supports tabular classification and regression tasks.
- Generated code quality depends on the selected LLM.
- Iterative improvement does not guarantee higher model performance.
- Local inference can be computationally expensive.
- The overall runtime budget is cooperative and does not impose a hard deadline on every LLM call or user interaction.
- Held-out metrics are evaluated during experimental rounds, although model selection is based on CV performance.
- Generated scripts are preserved rather than guaranteed serialized, deployment-ready model objects.
- Outlier removal is user-controlled and may affect the population represented by the evaluation dataset.

### Security Notice

IteraML currently executes LLM-generated Python code and installs dynamically selected dependencies in the local environment.

Generated code is not sandboxed. Use a dedicated environment, review generated scripts and dependencies, and avoid running experiments with sensitive data or privileged system access.

The current version is intended for local experimentation and is not suitable for unrestricted public execution.

## Current Capabilities

### v1.0 — Core ML Workflow

-> Multi-agent workflow orchestration <br>
-> Automated ML planning and code generation <br>
-> Error diagnosis and recovery<br>
-> Iterative improvement and early stopping<br>
-> Experiment reporting and artifact management<br>
-> Automated unit testing<br>
-> Regression and classification experiments<br>

## Development Roadmap

### v1.1 — Provider Support and Interface

-> Configurable LLM providers<br>
-> Ollama, Groq and OpenAI integration<br>
-> Dynamic model discovery<br>
-> Model compatibility validation<br>
-> Streamlit interface<br>
-> Interactive dataset upload and workflow monitoring<br>
-> Results visualization and artifact downloads<br>

### v1.2 — Containerization and Execution Isolation

-> Docker support<br>
-> Isolated experiment working directories<br>
-> Restricted dependency management<br>
-> Resource-limited execution workers<br>
-> Improved credential protection<br>

### v1.3 — Deployment and Accessibility

-> Concurrent experiment management<br>
-> Secure hosted execution<br>
-> Public demonstration interface<br>
-> Portfolio integration<br>


## Motivation

IteraML was developed to explore how large language models can go beyond generating isolated code snippets and participate in a complete machine learning engineering workflow.

The project combines LLM-based reasoning with deterministic validation, evaluation, execution control and automated testing to investigate the reliability and practical limitations of agent-driven machine learning development.
