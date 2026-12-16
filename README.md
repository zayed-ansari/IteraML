# IteraML

**An Agentic Machine Learning Builder**

Plan. Generate. Train. Evaluate. Improve.

![Version](https://img.shields.io/badge/version-2.0.0-blue)
![Python](https://img.shields.io/badge/Python-3.12-blue)
![React](https://img.shields.io/badge/React-19-61DAFB)
![Tests](https://img.shields.io/badge/tests-103%20passed-brightgreen)
![Deployment](https://img.shields.io/badge/deployment-Azure-0078D4)

IteraML is an LLM-powered multi-agent system that automates the process of building machine learning solutions from tabular datasets.

Given a CSV dataset and a natural language objective, the system generates an ML plan, writes executable Python code, trains candidate models, evaluates their performance, diagnoses execution failures, and iteratively improves the solution.

## Demo

![IteraML v2.0 Demo](assets/demo.gif)

> End-to-end autonomous multiclass classification.
> Actual execution time: approximately 5 minutes.
> Recording accelerated 4× for demonstration.

## Live Demo

| Application | Access |
|---|---|
| [Public Interactive Demo](https://iteraml-demo.centralindia.cloudapp.azure.com/) | No authentication required |
| [Live ML Application](https://iteraml-demo.centralindia.cloudapp.azure.com:8443/) | Credentials available upon request |

The public demo provides an interactive simulation of the IteraML workflow without requiring API keys, server-side uploads or live model training.

The authenticated application performs actual agent execution, code generation, machine learning training and evaluation.

For access to the live application, contact me through [X/Twitter](https://x.com/zayedansari2004).

Hosted availability depends on the Azure VM running.

## What's New in v2.0.0

- Redesigned React and TypeScript experiment workspace.
- FastAPI backend with REST endpoints.
- SQLite-backed persistent experiment history.
- Live experiment monitoring and execution logs.
- Human-in-the-loop approval through the web interface.
- Interactive experiment results and artifact downloads.
- Hardened Docker execution sandbox.
- Bounded execution output and automatic workspace cleanup.
- Single-active-experiment admission control.
- Improved API credential lifecycle management.
- Microsoft Azure deployment with Nginx, HTTPS and systemd.
- Standalone interactive public demo.
- 103 passing automated tests.

## Recorded Demo

![IteraML Demo](assets/demo.gif)

> Recording of an earlier IteraML interface demonstrating the
> end-to-end autonomous ML workflow using OpenAI.
> Recording accelerated 3× for demonstration.

## Key Features

### Autonomous Machine Learning

- Natural language-driven ML project generation.
- Automated dataset inspection and ML planning.
- Dataset, target column and dependency validation.
- Automated Python code generation.
- Regression, binary classification and multiclass classification.
- Cross-validation-based model selection.
- Automatic error diagnosis and execution retries.
- Deterministic repair of known import errors.
- Iterative model improvement with patience-based early stopping.
- Conditional, task-specific prompt optimization.

### Experiment Management

- Interactive React-based experiment workspace.
- Background experiment execution.
- Persistent experiment history.
- Live workflow progress and execution logs.
- Configurable target cross-validation scores.
- Interactive IQR-based outlier handling.
- Human-in-the-loop workflow approval.
- Automated EDA visualizations and experiment reports.
- Best-performing script preservation.
- Downloadable experiment artifacts.

### LLM Integration

- Ollama for local inference.
- OpenAI.
- Groq.
- OpenRouter.
- Dynamic model discovery.
- Structured output compatibility validation.
- Configurable inference providers and models.

### Execution and Security

- Docker-isolated execution of generated Python code.
- CPU, memory and process limits.
- Disabled sandbox network access.
- Non-root container execution.
- Read-only container filesystem.
- Restricted dependency management.
- Configurable execution timeouts.
- Overall cooperative workflow runtime budgets.
- Bounded standard output and error streams.
- Automatic sandbox workspace cleanup.
- Single-active-experiment admission control.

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

### Application Architecture

```text
React + TypeScript Frontend
            |
            v
       FastAPI REST API
            |
            v
    Experiment Manager <----> SQLite
            |
            v
     Background Worker
            |
            v
     LangGraph Workflow <----> LLM Provider
            |
            v
     Docker Execution Sandbox
            |
            v
    Evaluation and Artifacts
```

The frontend communicates with the FastAPI backend through REST endpoints.

The experiment manager handles experiment admission, background execution, state transitions, progress updates and persistence.

Generated Python scripts are executed inside restricted Docker containers rather than directly in the application environment.

Each experiment maintains its own working directory and generated artifacts.

The frontend monitors experiment progress, handles approval requests and displays the resulting evaluation metrics and artifacts.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core application and ML workflow |
| React | Interactive frontend |
| TypeScript | Frontend type safety |
| Vite | Frontend development and build tooling |
| Tailwind CSS | User interface styling |
| FastAPI | REST API and frontend serving |
| Uvicorn | ASGI application server |
| SQLite | Experiment history persistence |
| LangGraph | Stateful agent orchestration |
| LangChain | LLM integration and structured outputs |
| Pydantic | Data validation and structured schemas |
| Docker | Restricted generated code execution |
| Ollama | Local LLM inference |
| OpenAI, Groq, OpenRouter | Cloud inference providers |
| Pandas and NumPy | Dataset processing |
| Scikit-learn | Machine learning and evaluation |
| Matplotlib | Exploratory data visualization |
| AST | Deterministic Python import repair |
| Pytest | Automated testing |
| Nginx | Reverse proxy, authentication and HTTPS |
| systemd | Backend service management |
| Microsoft Azure | Hosted infrastructure |

Additional ML libraries are selected according to the generated ML plan and the available sandbox environment.

## Getting Started

### Prerequisites

- Python 3.12 recommended.
- Node.js 22.12+ or a compatible newer version.
- npm.
- Git.
- Docker installed and running.
- Linux environment recommended.
- Ollama for local inference or an API key for a supported cloud provider.

Native Windows sandbox execution is not currently supported by the bounded-output implementation. A Linux environment or WSL2 with Docker integration is recommended.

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

Activate the environment:

```bash
source .venv/bin/activate
```

Install application dependencies:

```bash
python -m pip install -r requirements-web.txt
```

### Build the Docker Sandbox

Ensure Docker is running, then build the execution image:

```bash
docker build -t iteraml-sandbox:1.0 -f sandbox/Dockerfile sandbox/
```

Generate the installed package inventory:

```bash
docker run --rm --network none iteraml-sandbox:1.0 \
    python -m pip list --format=json > sandbox/packages.json
```

The sandbox contains the ML libraries required for generated scripts.

Dependencies are validated against the supported package inventory rather than installed dynamically during each experiment.

### Build the Frontend

```bash
cd frontend
npm ci
npm run build
cd ..
```

### Start the Application

```bash
python -m uvicorn backend.production:app \
    --host 127.0.0.1 \
    --port 8000
```

Open the application in your browser:

http://127.0.0.1:8000

The production application serves the compiled React frontend and mounts the FastAPI endpoints under `/api`.

## LLM Configuration

### Local Inference with Ollama

Download a compatible model:

```bash
ollama pull gpt-oss:20b
```

Ensure Ollama is running:

```bash
ollama serve
```

Skip this command if the Ollama server is already running.

The default Ollama endpoint is:

```text
http://localhost:11434
```

Local inference performance depends on available CPU, GPU and memory resources.

### Cloud Inference

IteraML supports OpenAI, Groq and OpenRouter through their respective APIs.

Select the desired provider, choose a compatible model and supply your API key through the application settings.

Cloud inference may incur API usage charges. Model availability, structured output compatibility and rate limits vary by provider.

Never commit API keys to the repository.

## Usage

### Web Interface

1. Open the application.
2. Configure an inference provider and model.
3. Upload a CSV dataset.
4. Describe the machine learning objective.
5. Configure the target cross-validation score.
6. Start the experiment.
7. Approve an outlier strategy if requested.
8. Monitor workflow execution.
9. Review model performance and evaluation metrics.
10. Download generated scripts, reports and available artifacts.

The web interface currently supports CSV uploads up to 10 MB.

### Example Objectives

Regression:

```text
Predict house prices using the available numerical
and categorical features.
```

Binary classification:

```text
Predict whether a passenger survived using Survived
as the target column.
```

Multiclass classification:

```text
Classify penguin species using the available
physical measurements.
```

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

- R²
- Mean Absolute Error (MAE)
- Root Mean Squared Error (RMSE)

### Classification

- Accuracy
- Weighted F1-score
- Confusion matrix
- ROC-AUC where applicable for binary classification

The system preserves the best-performing generated script according to its cross-validation score, even if subsequent improvement attempts produce worse results.

The workflow also reports the absolute difference between the best CV score and the corresponding test score, flagging discrepancies greater than 0.15.

## Human-in-the-Loop Outlier Handling

For regression tasks, IteraML detects potential upper-tail target outliers using multiple IQR thresholds.

The workflow pauses and requests user approval before removing any observations.

Users can select an available threshold or retain all rows.

The selected decision is recorded in the final experiment report.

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
|---|---|---:|---:|
| Initial browser workflow | 15m 16s | 0.9913 | 1.0000 |
| Conditional prompts | 12m 49s | 0.9855 | 1.0000 |
| Optimized workflow | 10m 03s | 0.9855 | 0.9855 |

The optimized local experiment demonstrated an observed runtime reduction of approximately 34.17% compared with the initial browser workflow.

Cloud inference using OpenAI also successfully completed an end-to-end experiment in approximately one minute.

The cloud and local runs use different inference environments and should not be treated as a controlled model-to-model performance comparison.

### Regression Integration Test

The v1.1 dashboard was tested using the Housing dataset.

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

### v2.0 Deployment Validation

The hosted application was validated on Microsoft Azure through end-to-end regression experiments.

The validation covered:

- CSV dataset upload.
- LLM provider configuration.
- Experiment submission.
- Background agent execution.
- Docker-based model training.
- Cross-validation and test evaluation.
- Experiment result retrieval.
- Artifact downloads.
- Sandbox workspace cleanup.
- Experiment admission control.
- Sandbox output and timeout enforcement.

The public demo was also tested independently from the live backend.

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

Available artifacts depend on the execution outcome.

The web interface provides access to generated reports and downloadable files.

## Deployment

IteraML v2 is deployed on a Microsoft Azure virtual machine running Ubuntu.

### Infrastructure

| Component | Configuration |
|---|---|
| Cloud Provider | Microsoft Azure |
| Operating System | Ubuntu 24.04 |
| Application Server | Uvicorn |
| Reverse Proxy | Nginx |
| Process Management | systemd |
| Execution Environment | Docker |
| Persistence | SQLite |
| Transport Security | HTTPS with Let's Encrypt |
| Live Application Access | HTTP Basic Authentication |

### Deployment Architecture

```text
                         Internet
                            |
                            v
                      Azure Firewall
                            |
                            v
                          Nginx
                      /           \
                     /             \
               HTTPS 443        HTTPS 8443
                   |                 |
                   v                 v
              Public Demo       Authentication
              Static React           |
                                     v
                              FastAPI + React
                                     |
                                     v
                              LangGraph Engine
                                     |
                                     v
                               Docker Sandbox
```

The public demo is served independently as a static application and does not communicate with the live ML backend.

The live backend is bound to the local interface and accessed through an authenticated Nginx reverse proxy.

### Deployment Security Controls

- HTTPS encryption.
- Restricted SSH access.
- Authenticated live application.
- Request rate limiting.
- Connection limits.
- Request body size limits.
- Private backend binding.
- Restricted Docker execution.
- CPU and memory limits.
- Container process limits.
- Disabled container network access.
- Non-root container execution.
- Read-only container filesystem.
- 1 MiB combined execution output limit.
- Size-limited temporary sandbox workspace.
- Automatic workspace cleanup.
- Single-active-experiment admission control.
- Reduced retention of API credential references after experiment completion.

These controls reduce execution and resource-abuse risks but do not constitute a complete multi-tenant security architecture.

## Testing

IteraML includes 103 automated tests covering:

- Workflow routing and decisions.
- Dataset validation.
- Outlier detection and handling.
- Human-in-the-loop approval.
- Execution failure handling.
- Provider compatibility.
- Experiment lifecycle management.
- Experiment persistence.
- History API.
- Results API.
- Artifact API.
- Serialization.
- Sandbox functionality.
- Security-related application behavior.
- Report generation.

The test suite uses pytest fixtures, temporary directories and mocked behavior to verify application logic without requiring expensive LLM inference.

Install testing dependencies:

```bash
python -m pip install \
    -r requirements-web.txt \
    -r requirements-dev.txt
```

Run the tests:

```bash
python -m pytest -q
```

Latest v2 test result:

```text
103 passed, 1 warning in 4.26s
```

The warning originates from a dependency deprecation and does not represent a test failure.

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
│
├── backend/
│   ├── __init__.py
│   ├── api.py
│   ├── experiments.py
│   ├── production.py
│   ├── serialization.py
│   └── storage.py
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── data/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── design/
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.ts
│
├── sandbox/
│   ├── Dockerfile
│   └── packages.json
│
├── tests/
├── assets/
│   └── demo.gif
├── docs/
│   └── workflow.png
│
├── requirements.txt
├── requirements-web.txt
├── requirements-dev.txt
├── LICENSE
└── README.md
```

`app.py` contains the legacy Streamlit interface from earlier versions.

The React and FastAPI application is the primary interface for v2.

## Repository Branches

| Branch | Purpose |
|---|---|
| `main` | Stable application releases |
| `dev/v2` | Development of the live ML application |
| `demo/v2` | Standalone public simulation |

The public demo uses simulated experiment execution and sample evaluation results.

It is intentionally separated from the actual ML application.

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
- Experiment history persists in SQLite, but interrupted experiments are not automatically resumed after application restarts.
- Only one active web experiment is supported at a time.
- An experiment awaiting approval can block subsequent experiments.
- Multi-user data isolation is not currently implemented.
- Native Windows sandbox execution is not currently supported.
- Hosted availability depends on the Azure VM running.
- Sandbox dependencies are not yet fully pinned for reproducible builds.
- The public demo uses simulated results rather than actual ML training.

### Security Notice

IteraML executes LLM-generated Python code inside resource-limited Docker containers.

The execution environment includes restricted network access, dependency validation, isolated working directories, non-root execution and resource limits.

Docker isolation reduces execution risks but does not guarantee complete protection against malicious generated code.

When using cloud inference providers, dataset summaries and other experiment context may be transmitted to the selected provider.

The hosted live application uses access control but does not provide independent user accounts or per-user data isolation.

IteraML is intended for controlled experimentation and is not currently suitable for unrestricted public execution.

Avoid using sensitive datasets or exposing credentials to generated scripts.

## Release History

### v1.0 — Core ML Workflow

- Multi-agent workflow orchestration.
- Automated ML planning and code generation.
- Error diagnosis and recovery.
- Iterative improvement and early stopping.
- Experiment reporting and artifact management.
- Regression and classification experiments.

### v1.1 — Autonomous ML Workspace

- Multiple inference providers.
- Dynamic model discovery and compatibility validation.
- Interactive Streamlit dashboard.
- Live execution logs and pipeline monitoring.
- Background execution.
- Docker-isolated ML execution.
- Restricted dependency management.
- Human-in-the-loop outlier approval.
- Results visualization and artifact downloads.
- Conditional agent prompt optimization.
- Deterministic import repair.
- 58 passing automated tests.

### v2.0 — Hosted ML Workspace

- React and TypeScript frontend.
- FastAPI backend.
- SQLite-backed experiment history.
- REST-based experiment management.
- Improved execution controls.
- Hardened Docker sandbox.
- API credential lifecycle improvements.
- Microsoft Azure deployment.
- HTTPS and authenticated live application.
- Standalone public interactive demo.
- 103 passing automated tests.

## Development Roadmap

### Agent Intelligence

- Persistent agent memory.
- Retrieval of successful ML strategies.
- Reuse of verified error-resolution strategies.
- Further prompt and inference optimization.
- Improved model evaluation and benchmarking.

### Backend and Infrastructure

- PostgreSQL-backed experiment persistence.
- Concurrent experiment scheduling.
- Experiment cancellation and approval expiration.
- Improved runtime budget enforcement.
- Reproducible dependency management.
- Automated deployment pipelines.
- Infrastructure monitoring and observability.

### Security and Accessibility

- Individual user authentication.
- Per-user data and artifact isolation.
- User-specific resource quotas.
- Stronger execution isolation.
- Automated dataset and artifact retention policies.
- Independent public demo hosting.

## Motivation

IteraML was developed to explore how large language models can go beyond generating isolated code snippets and participate in a complete machine learning engineering workflow.

The project combines LLM-based reasoning with deterministic validation, evaluation, execution control and automated testing to investigate the reliability and practical limitations of agent-driven machine learning development.

The objective is not simply to generate machine learning code, but to build an engineering system capable of planning, executing, evaluating, diagnosing and improving machine learning solutions.

## License

See the [LICENSE](LICENSE) file for licensing information.

## Author

**Zayed Ansari**

- [GitHub](https://github.com/zayed-ansari)
- [X / Twitter](https://x.com/zayedansari2004)

If you find IteraML interesting, consider starring the repository.
