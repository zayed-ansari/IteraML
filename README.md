# IteraML

**An Agentic Machine Learning Builder**

Plan. Generate. Train. Evaluate. Improve.

IteraML is an LLM-powered multi-agent system that automates the process of building machine learning solutions from tabular datasets. Given a CSV dataset and a natural language objective, the system generates an ML plan, writes executable Python code, trains candidate models, evaluates their performance, diagnoses execution failures, and iteratively improves the solution.

Built using Python, LangGraph, Streamlit, Docker and scikit-learn.

## Demo

![IteraML Demo](assets/demo.gif)

> End-to-end autonomous ML workflow using OpenAI.
> Recording accelerated 3× for demonstration.

## Key Features

- Natural language-driven machine learning project generation.
- Automated dataset inspection and ML planning.
- Dataset, target column and dependency validation.
- Interactive IQR-based outlier handling for regression tasks.
- Automated Python code generation.
- Support for regression, binary classification and multiclass classification.
- Cross-validation-based model selection.
- Automatic error diagnosis and execution retries.
- Deterministic repair of known import errors.
- Iterative model improvement with patience-based early stopping.
- Best-performing script and evaluation result preservation.
- Configurable execution timeouts and workflow runtime budgets.
- Automated EDA visualizations and experiment reports.
- Multiple LLM providers: Ollama, OpenAI, Groq and OpenRouter.
- Dynamic model discovery and compatibility validation.
- Interactive Streamlit dashboard with live execution logs.
- Docker-isolated execution with resource limits.
- Conditional, task-specific prompt optimization.

## System Architecture

IteraML uses LangGraph to orchestrate a stateful workflow consisting of LLM-powered agents and deterministic processing nodes.

![Workflow Architecture](docs/workflow.png)

### Workflow Components

| Node | Responsibility |
|---|---|
| Analyst | Inspects dataset information and generates a structured ML plan. |
| Validator | Validates the target column, task type and dependencies. |
| Outlier Check | Detects upper-tail target outliers and requests user approval before removal. |
| Coder | Generates a complete ML training script using task-specific instructions. |
| Requirements | Generates the dependencies required by the ML plan. |
| Dependency Validation | Checks requested dependencies against installed sandbox packages. |
| Write Code | Saves the generated Python script. |
| Executor | Executes the script inside a restricted Docker container, validates evaluation results and preserves the best-performing solution. |
| Diagnose | Analyzes execution failures and routes corrections to the responsible agent. |
| Improve | Generates improvement feedback based on previous cross-validation scores. |
| Finalize | Re-executes the best-performing script when required. |

The workflow terminates when the requested CV score is achieved, improvement opportunities are exhausted, patience-based early stopping is triggered, or configured execution limits prevent further progress.

### Execution Architecture

The Streamlit interface communicates with the workflow engine through a persistent background worker. Generated scripts are executed in isolated Docker containers rather than directly in the application environment.

Each experiment has a separate working directory. The dashboard monitors execution progress, collects logs, handles user approval requests and displays the resulting artifacts.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core application |
| LangGraph | Stateful agent orchestration |
| LangChain | LLM integration and structured outputs |
| Streamlit | Interactive web interface |
| Docker | Restricted generated code execution |
| Ollama | Local LLM inference |
| OpenAI, Groq, OpenRouter | Cloud inference providers |
| Pydantic | Structured output schemas |
| Pandas and NumPy | Dataset processing |
| Scikit-learn | Machine learning and evaluation |
| Matplotlib | Exploratory data visualization |
| Pytest | Automated testing |
| AST | Deterministic Python import repair |

Additional ML libraries are selected according to the generated ML plan and the available sandbox environment.

## Getting Started

### Prerequisites

- Python 3.12 recommended
- Git
- Docker installed and running
- Ollama for local inference, or an API key for a supported cloud provider
- Sufficient computational resources for the selected local model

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

Install application dependencies:

```bash
python -m pip install -r requirements.txt
```

### Build the Docker Sandbox

Ensure Docker is running, then build the execution image:

```bash
docker build -t iteraml-sandbox:1.0 -f sandbox/Dockerfile sandbox/
```

The sandbox contains the ML libraries required for generated scripts. Dependencies are validated against the supported package inventory rather than installed dynamically during each experiment.

### Local Inference with Ollama

For local inference, download the default model:

```bash
ollama pull gpt-oss:20b
```

Ensure Ollama is running:

```bash
ollama serve
```

Skip this command if the Ollama server is already running.

The default Ollama endpoint is `http://localhost:11434`.

Local inference performance depends on available CPU, GPU and memory resources.

### Cloud Inference

IteraML also supports OpenAI, Groq and OpenRouter through their respective APIs.

Select the desired provider, enter a compatible model name and supply your API key through the dashboard.

Cloud inference may incur API usage charges. Model availability, structured output compatibility and rate limits vary by provider.

Never commit API keys to the repository.

## Usage

### Web Interface

Launch the Streamlit application:

```bash
python -m streamlit run app.py --server.address 127.0.0.1
```

Open the local URL displayed in the terminal.

1. Select an inference provider and model.
2. Upload a CSV dataset.
3. Describe the machine learning objective.
4. Configure the target CV score and execution limits.
5. Start the experiment.
6. Approve an outlier strategy if requested.
7. Monitor workflow execution.
8. Review model performance, evaluation metrics, EDA and generated artifacts.

The interface currently supports CSV uploads up to 25 MB.

### Command-Line Interface

IteraML also supports command-line execution.

Place a CSV dataset in an accessible directory and provide a natural language objective.

#### Regression

```bash
python main.py \
    --user_query "Predict house prices" \
    --dataset_name datasets/data.csv \
    --target_score 0.70 \
    --timeout 300 \
    --max_runtime 1800 \
    --out output/housing
```

#### Classification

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

For additional configuration options:

```bash
python main.py --help
```

Use a separate output directory for each CLI experiment to avoid overwriting previous results.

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

## Human-in-the-Loop Outlier Handling

For regression tasks, IteraML detects potential upper-tail target outliers using multiple IQR thresholds.

The workflow pauses and requests user approval before removing any observations.

Users can select an available threshold or retain all rows. The selected decision is recorded in the final experiment report.

Outlier removal changes the evaluated population and should be chosen according to the characteristics of the dataset rather than solely to improve model scores.

## Experimental Results

### v1.0 Baseline Experiments

Four experiments were conducted using a locally running `gpt-oss:20b` model.

| Dataset | Task | Best Model | Target CV | Best CV | Test Score | Rounds | Runtime |
|---|---|---|---:|---:|---:|---:|---|
| Housing | Regression | GradientBoostingRegressor | 0.700 | 0.645 | 0.712 | 3 | 21m 55s |
| Titanic | Binary classification | XGBClassifier | 0.800 | 0.815 | 0.793 | 1 | 7m 46s |
| Pima Diabetes | Binary classification | RandomForestClassifier | 0.800 | 0.781 | 0.708 | 3 | ~14m 14s |
| Penguins | Multiclass classification | LogisticRegression | 0.950 | 0.993 | 1.000 | 1 | 12m 03s |

Housing scores represent R². Classification scores represent accuracy.

### v1.1 Performance Optimization

Local Penguins experiments were conducted using GPT-OSS 20B to observe the impact of conditional prompts and deterministic code repair.

| Execution Configuration | Runtime | Best CV | Test Accuracy |
|---|---:|---:|---:|
| Initial browser workflow | 15m 16s | 0.9913 | 1.0000 |
| Conditional prompts | 12m 49s | 0.9855 | 1.0000 |
| Optimized workflow | 10m 03s | 0.9855 | 0.9855 |

The latest optimized local experiment demonstrated an observed runtime reduction of approximately 34.17% compared with the initial browser workflow.

Cloud inference using OpenAI also successfully completed an end-to-end experiment in approximately one minute.

The cloud and local runs use different inference environments and should not be treated as a controlled model-to-model performance comparison.

### Regression Integration Test

The v1.1 dashboard was also tested using the Housing dataset.

| Metric | Result |
|---|---|
| Best Model | LinearRegression |
| Best CV R² | 0.6718 |
| Test R² | 0.6466 |
| MAE | 112,830.87 |
| RMSE | 204,198.71 |
| Successful Rounds | 2 |
| Outliers Removed | 3 using 10 IQR |
| Runtime | 32m 44s |
| Status | Partial success — previous best model preserved |

The regression experiment verified human-in-the-loop approval, workflow resumption, iterative improvement and preservation of successful results when the runtime budget was exhausted.

### Observations

- Both classification and regression workflows were successfully exercised.
- The system preserves earlier successful solutions when later attempts fail.
- Conditional prompts reduce unnecessary instructions.
- Deterministic repair can correct known import errors without additional LLM calls.
- Cloud inference can substantially reduce local computational requirements.
- Model performance and execution time remain dependent on the selected LLM and generated solution.

These results represent individual experimental runs, not independently validated or averaged benchmarks.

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

A cleaned CSV is also preserved when outlier removal is selected.

Available artifacts depend on the execution outcome. The web interface provides access to generated reports and downloadable files.

## Testing

IteraML includes 58 automated tests covering workflow decisions, dataset validation, outlier handling, execution failure handling, provider compatibility and sandbox-related functionality.

The test suite uses pytest fixtures, temporary directories and mocked behaviour to verify application logic without requiring expensive LLM inference.

Install development dependencies:

```bash
python -m pip install -r requirements-dev.txt
```

Run the tests:

```bash
python -m pytest tests/ -v
```

Latest local test result: **58 passed.**

## Project Structure

```text
IteraML/
├── main.py
├── app.py
├── engine.py
├── providers.py
├── prompts.py
├── code_validator.py
├── reporting.py
├── evaluation.py
├── sandbox_runner.py
├── tools.py
├── requirements.txt
├── requirements-dev.txt
├── README.md
├── .gitignore
├── .streamlit/
│   └── config.toml
├── assets/
│   └── demo.gif
├── sandbox/
│   ├── Dockerfile
│   └── packages.json
├── docs/
│   └── workflow.png
└── tests/
```

## Limitations

- Currently supports tabular classification and regression tasks.
- Generated code quality depends on the selected LLM.
- Iterative improvement does not guarantee higher model performance.
- Local inference can be computationally expensive.
- Cloud inference is subject to API costs, rate limits and model availability.
- The overall runtime budget is cooperative and does not impose a hard deadline on every LLM call or user interaction.
- Held-out metrics are evaluated during experimental rounds, although model selection is based on CV performance.
- Generated scripts are preserved rather than guaranteed serialized, deployment-ready model objects.
- Outlier removal is user-controlled and may affect the population represented by the evaluation dataset.
- Persistent execution survives ordinary Streamlit reruns but does not guarantee recovery after application restarts or browser session loss.
- Advanced concurrent experiment execution is not currently supported.

### Security Notice

IteraML executes LLM-generated Python code inside resource-limited Docker containers.

The execution environment includes restricted network access, dependency validation, isolated working directories, non-root execution and resource limits.

Docker isolation reduces execution risks but does not guarantee complete protection against malicious generated code.

When using cloud inference providers, dataset summaries and other experiment context may be transmitted to the selected provider.

IteraML is intended for controlled experimentation and is not currently suitable for unrestricted public execution. Avoid using sensitive datasets or exposing credentials to generated scripts.

## Current Capabilities

### v1.0 — Core ML Workflow

- Multi-agent workflow orchestration
- Automated ML planning and code generation
- Error diagnosis and recovery
- Iterative improvement and early stopping
- Experiment reporting and artifact management
- Regression and classification experiments

### v1.1 — Autonomous ML Workspace

- Multiple inference providers
- Dynamic model discovery and compatibility validation
- Interactive Streamlit dashboard
- Live execution logs and pipeline monitoring
- Persistent background execution
- Docker-isolated ML execution
- Restricted dependency management
- Human-in-the-loop outlier approval
- Results visualization and artifact downloads
- Conditional agent prompt optimization
- Deterministic import repair
- 58 passing automated tests

## Development Roadmap

### v1.2 — Persistent Agent Memory

- PostgreSQL-backed experiment history
- Retrieval of successful ML strategies
- Reuse of verified error-resolution strategies
- Further prompt and inference optimization
- Improved runtime budget enforcement

### v1.3 — Deployment and Accessibility

- Concurrent experiment management
- Stronger execution isolation
- Secure hosted execution
- Public demonstration interface
- Portfolio integration

## Motivation

IteraML was developed to explore how large language models can go beyond generating isolated code snippets and participate in a complete machine learning engineering workflow.

The project combines LLM-based reasoning with deterministic validation, evaluation, execution control and automated testing to investigate the reliability and practical limitations of agent-driven machine learning development.