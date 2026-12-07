import html
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from queue import Queue, Empty
from threading import Lock
from uuid import uuid4

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

from main import workflow, Plan, RetryDecision
from engine import (
    create_initial_state,
    initialize_llms,
    create_session,
    run_workflow,
    resume_workflow,
)
from reporting import generate_report


# ==================================================
# PAGE CONFIGURATION
# ==================================================

st.set_page_config(
    page_title="IteraML · Autonomous ML workspace",
    page_icon="⚙️",
    layout="wide",
    menu_items={
        "Get help": None,
        "Report a bug": None,
        "About": "IteraML: describe a goal, upload data, get a trained model.",
    },
)

st.markdown(
    """
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap');

        :root {
            --bg: #0d0e12;
            --surface: #14161c;
            --surface-2: #101218;
            --line: #23262f;
            --text: #e7e9ee;
            --muted: #8a8f9c;
            --accent: #6366F1;
            --accent-soft: #a5b4fc;
            --ok: #34d399;
            --run: #60a5fa;
            --warn: #fbbf24;
            --bad: #f87171;
        }

        /* ---- Chrome ---- */
        #MainMenu, footer, [data-testid="stToolbar"],
        [data-testid="stDecoration"], .stDeployButton {display: none !important;}
        header[data-testid="stHeader"] {background: transparent;}

        .stApp {
            background:
                radial-gradient(900px 380px at 50% -8%, rgba(99,102,241,.14), transparent 70%),
                var(--bg);
        }
        .block-container {padding-top: 1.4rem; max-width: 1240px;}

        html, body, .stApp, p, h1, h2, h3, h4, label, li, button, input, textarea,
        [data-testid="stMarkdownContainer"] {
            font-family: 'Geist', system-ui, -apple-system, sans-serif;
        }

        /* ---- Top bar ---- */
        .brand {display: flex; align-items: center; gap: .7rem;}
        .brand-name {font-size: 1.15rem; font-weight: 600; letter-spacing: -.01em;}
        .brand-tag {font-size: .8rem; color: var(--muted); margin-left: .35rem;
                    padding-left: .9rem; border-left: 1px solid var(--line);}
        .topright {display: flex; justify-content: flex-end; align-items: center; gap: .8rem;}
        .ver {font-size: .78rem; color: var(--muted);}

        .pill {display: inline-flex; align-items: center; gap: .45rem; font-size: .8rem;
               font-weight: 600; padding: .3rem .75rem; border-radius: 999px;
               border: 1px solid var(--line); background: var(--surface);}
        .pill .pdot {width: 7px; height: 7px; border-radius: 50%; background: var(--muted);}
        .pill.ok {color: var(--ok); border-color: rgba(52,211,153,.35);}
        .pill.ok .pdot {background: var(--ok);}
        .pill.run {color: var(--run); border-color: rgba(96,165,250,.35);}
        .pill.run .pdot {background: var(--run); animation: pulse 1.2s ease-in-out infinite;}
        .pill.warn {color: var(--warn); border-color: rgba(251,191,36,.35);}
        .pill.warn .pdot {background: var(--warn);}
        .pill.bad {color: var(--bad); border-color: rgba(248,113,113,.35);}
        .pill.bad .pdot {background: var(--bad);}
        @keyframes pulse {50% {opacity: .25;}}

        /* ---- Page title ---- */
        .page-title {font-size: 1.35rem; font-weight: 600; letter-spacing: -.01em;
                     margin: 1.8rem 0 .2rem;}
        .page-sub {color: var(--muted); font-size: .9rem; margin-bottom: 1.2rem;}

        /* ---- Stat cards ---- */
        .stats {display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
                gap: .75rem; margin-bottom: 1.4rem;}
        .stat {background: var(--surface); border: 1px solid var(--line); border-radius: 12px;
               padding: .8rem 1rem;}
        .stat-label {font-size: .76rem; color: var(--muted);}
        .stat-value {font-size: 1.15rem; font-weight: 600; margin-top: .15rem;
                     white-space: nowrap; overflow: hidden; text-overflow: ellipsis;}

        /* ---- Cards ---- */
        [data-testid="stVerticalBlockBorderWrapper"] {
            border-color: var(--line); background: var(--surface); border-radius: 14px;
        }
        .card-title {font-size: .95rem; font-weight: 600;}
        .card-sub {font-size: .82rem; color: var(--muted); margin: .1rem 0 .7rem;}
        .section {font-size: 1.05rem; font-weight: 600; margin: 2rem 0 .8rem;}

        .chips {display: flex; gap: .5rem; flex-wrap: wrap; margin: .6rem 0 .4rem;}
        .chip {font-size: .8rem; color: var(--muted); background: var(--surface-2);
               border: 1px solid var(--line); border-radius: 999px; padding: .2rem .7rem;}
        .chip b {color: var(--text); font-weight: 700;}

        /* ---- Pipeline ---- */
        .panel {background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
                padding: 1rem 1.1rem .4rem;}
        .panel-head {display: flex; justify-content: space-between; align-items: baseline;
                     font-weight: 600; margin-bottom: .9rem;}
        .panel-head .count {font-size: .78rem; font-weight: 500; color: var(--muted);}
        .step {display: flex; gap: .8rem; position: relative; padding-bottom: .95rem;}
        .step:not(:last-child)::before {content: ""; position: absolute; left: 8px; top: 20px;
                                        bottom: 2px; width: 1px; background: var(--line);}
        .rail {width: 17px; flex: none; display: flex; justify-content: center; padding-top: 2px;}
        .node {width: 15px; height: 15px; border-radius: 50%; box-sizing: border-box;
               display: inline-flex; align-items: center; justify-content: center;
               font-size: .62rem; line-height: 1;}
        .node.pend {border: 1.5px solid #3a3e4b; background: var(--surface);}
        .node.done {background: rgba(52,211,153,.15); border: 1.5px solid var(--ok); color: var(--ok);}
        .node.run {border: 2px solid var(--run); border-top-color: transparent;
                   animation: spin .8s linear infinite;}
        @keyframes spin {to {transform: rotate(360deg);}}
        .step-name {font-size: .92rem; font-weight: 600;}
        .step.pend .step-name {color: var(--muted); font-weight: 500;}
        .step-detail {font-size: .78rem; color: var(--muted); margin-top: .1rem;
                      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
                      overflow: hidden;}
        .step.run .step-detail {color: var(--run);}

        /* ---- Console ---- */
        .term {background: #0a0b0e; border: 1px solid var(--line); border-radius: 14px; overflow: hidden;}
        .term-bar {display: flex; align-items: center; gap: .4rem; padding: .55rem .9rem;
                   border-bottom: 1px solid var(--line); background: #101218;}
        .td {width: 9px; height: 9px; border-radius: 50%;}
        .td.r {background: #ff5f57;} .td.y {background: #febc2e;} .td.g {background: #28c840;}
        .term-title {font-size: .76rem; color: var(--muted); margin-left: .5rem;}
        .term-body {
                    display: flex;
                    flex-direction: column-reverse;
                    min-height: 180px;
                    max-height: 320px;
                    overflow: auto;
                    padding: .8rem 1rem;
                }
        .ln {font-family: 'Geist Mono', ui-monospace, monospace; font-size: .76rem;
             line-height: 1.6; color: #b8bcc8; word-break: break-word;}
        .ln.warn {color: var(--warn);} .ln.err {color: var(--bad);} .ln.dim {color: var(--muted);}

        /* ---- Results ---- */
        .best {display: flex; justify-content: space-between; align-items: center; gap: 1rem;
               background: var(--surface); border: 1px solid var(--line); border-radius: 12px;
               padding: .9rem 1.1rem; margin-bottom: 1.2rem;}
        .best-name {font-size: 1.05rem; font-weight: 600; margin-top: .1rem;}

        /* ---- Widgets ---- */
        .side-title {font-size: .95rem; font-weight: 600; margin-bottom: .6rem;}
        [data-testid="stSidebar"] {border-right: 1px solid var(--line); background: #0f1015;}
        [data-testid="stExpander"] {border: 1px solid var(--line); border-radius: 12px;
                                    background: transparent;}
        div[data-baseweb="input"], div[data-baseweb="select"] > div, textarea {border-radius: 10px;}
        textarea[aria-label="What do you want to build?"] {
            min-height: 0 !important; overflow: hidden; resize: none;
        }
        [data-testid="stFileUploaderDropzone"] {
            border: 1px dashed #343846; background: var(--surface-2); border-radius: 12px;
        }
        .stButton > button, .stDownloadButton > button {border-radius: 10px; font-weight: 600;}
        .stButton > button[kind="primary"] {
            background: var(--accent); border-color: var(--accent); color: #fff;
            padding: .55rem 1.5rem; box-shadow: 0 8px 20px -10px rgba(99,102,241,.8);
        }
        .stButton > button[kind="primary"]:hover {background: #4F46E5; border-color: #4F46E5;}
        .stButton > button[kind="primary"]:disabled {opacity: .4; box-shadow: none;}
        .stTabs [data-baseweb="tab-list"] {gap: .3rem; border-bottom: 1px solid var(--line);}
        .stTabs [aria-selected="true"] {color: var(--accent-soft);}
    </style>
    """,
    unsafe_allow_html=True,
)


# ==================================================
# SESSION STATE
# ==================================================

defaults = {
    "agent": None,
    "graph_config": None,
    "llm_context": None,
    "initial_state": None,
    "result": None,
    "report": None,
    "logs": [],
    "activity": {},
    "active_stage": None,
    "run_status": "Idle",
    "run_dir": None,
    "future": None,
    "log_queue": None,
    "pending_action": None,
}

for key, value in defaults.items():
    if key not in st.session_state:
        st.session_state[key] = value

is_locked = (
    st.session_state.future is not None
    or st.session_state.pending_action is not None
    or st.session_state.run_status == "Awaiting approval"
)
STAGES = {
    "Analyst": "Analyst",
    "Validator": "Validator",
    "Outliers": "Outlier check",
    "Coder": "Coder",
    "Writer": "Script writer",
    "Dependencies": "Dependencies",
    "Executor": "Executor",
    "Evaluator": "Evaluator",
    "Diagnose": "Diagnosis",
    "Improve": "Improvement",
    "Finalize": "Finalization",
}


# Prevent overlapping execution in this local app
@st.cache_resource
def get_execution_lock():
    return Lock()


# ==================================================
# HTML HELPERS
# ==================================================

def esc(text):
    """Escape text for safe use inside st.markdown HTML blocks."""
    return (
        html.escape(str(text))
        .replace("$", "&#36;")
        .replace("\n", "<br>")
    )


STATUS_TONE = {
    "Idle": "",
    "Running": "run",
    "Awaiting approval": "warn",
    "Target achieved": "ok",
    "Completed below target": "warn",
    "Partial success": "warn",
    "Failed": "bad",
}


def pill_html(status):
    tone = STATUS_TONE.get(status, "")
    return (
        f'<div class="pill {tone}"><span class="pdot"></span>{esc(status)}</div>'
    )


def stats_html(items):
    cells = "".join(
        f'<div class="stat"><div class="stat-label">{esc(label)}</div>'
        f'<div class="stat-value">{esc(value)}</div></div>'
        for label, value in items
    )
    return f'<div class="stats">{cells}</div>'


# ==================================================
# LIVE LOG CAPTURE
# ==================================================

class QueueLogHandler(logging.Handler):

    def __init__(self, log_queue):
        super().__init__()
        self.log_queue = log_queue

    def emit(self, record):
        self.log_queue.put(self.format(record))


def process_log(message):
    st.session_state.logs.append(message)

    content = message.split("] ", 1)[-1]

    for prefix, stage in STAGES.items():
        if content.startswith(prefix + " -"):
            st.session_state.activity[stage] = (
                content.split(" - ", 1)[-1]
            )
            st.session_state.active_stage = stage
            break


def render_activity(placeholder):
    activity = st.session_state.activity
    running = st.session_state.run_status == "Running"

    rows = []

    for stage in STAGES.values():
        detail = activity.get(stage)

        if detail is None:
            state = "pend"
            node = '<span class="node pend"></span>'
        elif stage == st.session_state.active_stage and running:
            state = "run"
            node = '<span class="node run"></span>'
        else:
            state = "done"
            node = '<span class="node done">✓</span>'

        detail_html = (
            f'<div class="step-detail">{esc(detail)}</div>' if detail else ""
        )

        rows.append(
            f'<div class="step {state}"><div class="rail">{node}</div>'
            f'<div><div class="step-name">{esc(stage)}</div>{detail_html}</div></div>'
        )

    placeholder.markdown(
        '<div class="panel"><div class="panel-head"><span>Pipeline</span>'
        f'<span class="count">{len(activity)} stages visited</span></div>'        + "".join(rows)
        + "</div>",
        unsafe_allow_html=True,
    )


def render_console(placeholder):
    messages = st.session_state.logs[-100:]

    if messages:
        lines = []
        for m in messages:
            level = ""
            if m.startswith(("[ERROR]", "[CRITICAL]")):
                level = "err"
            elif m.startswith("[WARNING]"):
                level = "warn"
            lines.append(f'<div class="ln {level}">{esc(m)}</div>')
        body = "".join(lines)
    else:
        body = '<div class="ln dim">Waiting for an experiment to start…</div>'

    placeholder.markdown(
        '<div class="term"><div class="term-bar">'
        '<span class="td r"></span><span class="td y"></span><span class="td g"></span>'
        '<span class="term-title">Execution console</span></div>'
        f'<div class="term-body"><div>{body}</div></div></div>',
        unsafe_allow_html=True,
    )


@st.cache_resource
def get_executor():
    return ThreadPoolExecutor(max_workers=1)


def worker_task(task, log_queue, lock):
    with lock:
        handler = QueueLogHandler(log_queue)

        handler.setFormatter(
            logging.Formatter("[%(levelname)s] %(message)s")
        )

        logger = logging.getLogger("IteraML")
        previous_level = logger.level

        logger.setLevel(logging.INFO)
        logger.addHandler(handler)

        try:
            return task()

        finally:
            logger.removeHandler(handler)
            logger.setLevel(previous_level)


def submit_workflow(task):
    if st.session_state.future is not None:
        return

    log_queue = Queue()

    st.session_state.log_queue = log_queue
    st.session_state.run_status = "Running"

    st.session_state.future = get_executor().submit(
        worker_task,
        task,
        log_queue,
        get_execution_lock()
    )
# ==================================================
# EXPERIMENT FUNCTIONS
# ==================================================

def finish_experiment(result):

    st.session_state.result = result

    if result.get("__interrupt__"):
        st.session_state.run_status = "Awaiting approval"
        return

    st.session_state.report = generate_report(
        result,
        st.session_state.initial_state,
    )

    if result.get("history"):
        if result.get("fatal_error") or result.get(
            "execution_status"
        ) == "failed" or result.get(
            "finalization_status"
        ) == "failed":
            st.session_state.run_status = "Partial success"

        elif result["best_score"] >= result["target_score"]:
            st.session_state.run_status = "Target achieved"

        else:
            st.session_state.run_status = "Completed below target"

    else:
        st.session_state.run_status = "Failed"


# ==================================================
# SIDEBAR
# ==================================================

with st.sidebar:

    st.markdown(
        '<div class="side-title">Settings</div>',
        unsafe_allow_html=True
    )

    with st.expander("Model configuration", expanded=True):

        provider = st.selectbox(
            "Provider",
            ["ollama", "groq", "openai", "openrouter"],
            disabled=is_locked,
        )

        model = st.text_input(
            "Model name",
            value="gpt-oss:20b" if provider == "ollama" else "",
            key=f"model_{provider}",
            disabled=is_locked,
        )

        api_key = None

        if provider != "ollama":
            api_key = st.text_input(
                "API key",
                type="password",
                key=f"key_{provider}",
                disabled=is_locked,
            )

        base_url = "http://localhost:11434"

        if provider == "ollama":
            base_url = st.text_input(
                "Ollama URL",
                value=base_url,
                disabled=is_locked,
            )

    with st.expander("Stopping rules", expanded=True):

        target_score = st.slider(
            "Target CV score",
            0.0,
            1.0,
            0.95,
            0.01,
            disabled=is_locked,
        )

        execution_timeout = st.number_input(
            "Timeout per execution (seconds)",
            min_value=30,
            value=120,
            step=30,
            disabled=is_locked,
        )

        max_runtime = st.number_input(
            "Workflow runtime budget (seconds)",
            min_value=300,
            value=1800,
            step=60,
            disabled=is_locked,
        )

    st.divider()
    st.caption("IteraML v1.1")
    st.caption("Docker-isolated ML execution")


# ==================================================
# TOP BAR + HERO
# ==================================================

brand_col, status_col = st.columns([3, 2])

with brand_col:
    st.markdown(
        """
        <div class="brand">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <defs>
                    <linearGradient id="ig" x1="0" y1="0" x2="32" y2="32">
                        <stop offset="0" stop-color="#818CF8"/>
                        <stop offset="1" stop-color="#4F46E5"/>
                    </linearGradient>
                </defs>
                <rect width="32" height="32" rx="9" fill="url(#ig)"/>
                <path d="M9.5 16A6.5 6.5 0 0 1 21 11.8M21.5 7.5V12H17" stroke="#fff"
                      stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M22.5 16A6.5 6.5 0 0 1 11 20.2M10.5 24.5V20H15" stroke="#fff"
                      stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="brand-name">IteraML</span>
            <span class="brand-tag">Autonomous ML workspace</span>
        </div>
        """,
        unsafe_allow_html=True,
    )

with status_col:
    status_placeholder = st.empty()


def set_status(status):
    status_placeholder.markdown(
        f'<div class="topright">{pill_html(status)}<span class="ver">v1.1</span></div>',
        unsafe_allow_html=True,
    )


set_status(st.session_state.run_status)

st.markdown(
    '<h1 class="page-title">New experiment</h1>'
    '<p class="page-sub">Upload a dataset and describe your goal. '
    "The agents take it from there.</p>",
    unsafe_allow_html=True,
)

st.markdown(
    stats_html(
        [
            ("Provider", provider.capitalize()),
            ("Model", model.strip() or "—"),
            ("Target CV score", f"{target_score:.2f}"),
            ("Runtime budget", f"{max_runtime // 60} min"),
        ]
    ),
    unsafe_allow_html=True,
)


# ==================================================
# EXPERIMENT CONFIGURATION
# ==================================================

left, right = st.columns([1.7, 1], gap="large")

with left:

    with st.container(border=True):

        st.markdown(
            '<div class="card-title">Dataset</div>'
            '<div class="card-sub">CSV file, up to 25 MB</div>',
            unsafe_allow_html=True,
        )

        uploaded_file = st.file_uploader(
                "Upload a CSV dataset",
                type=["csv"],
                label_visibility="collapsed",
                disabled=is_locked,
            )

        df = None

        if uploaded_file is not None:
            try:
                if uploaded_file.size > 25 * 1024 * 1024:
                    raise ValueError(
                        "Dataset exceeds the 25 MB limit."
                    )

                uploaded_file.seek(0)
                df = pd.read_csv(uploaded_file)

                if df.empty:
                    df = None
                    st.error("The dataset is empty.")

            except Exception as e:
                df = None
                st.error(f"CSV error: {e}")

        if df is not None:

            st.markdown(
                '<div class="chips">'
                f'<div class="chip"><b>{len(df):,}</b> rows</div>'
                f'<div class="chip"><b>{df.shape[1]}</b> columns</div>'
                f'<div class="chip"><b>{int(df.isna().sum().sum()):,}</b> missing values</div>'
                "</div>",
                unsafe_allow_html=True,
            )

            with st.expander("Dataset preview"):
                st.dataframe(df.head(50))

            with st.expander("Column information"):
                column_info = pd.DataFrame({
                    "Column": df.columns,
                    "Data type": df.dtypes.astype(str).values,
                    "Missing": df.isna().sum().values,
                })

                st.dataframe(column_info, hide_index=True)

    with st.container(border=True):

        st.markdown(
            '<div class="card-title">Goal</div>'
            '<div class="card-sub">What should the model predict, and how?</div>',
            unsafe_allow_html=True,
        )

        user_query = st.text_area(
            "What do you want to build?",
            placeholder="Predict penguin species using classification",
            label_visibility="collapsed",
            disabled=is_locked,
        )

        # Start as a single line and grow with the text
        components.html(
            """
            <script>
            const doc = window.parent.document;
            const sel = 'textarea[aria-label="What do you want to build?"]';
            function fit(ta) {
                ta.style.minHeight = '0';
                ta.style.height = 'auto';
                ta.style.height = Math.max(ta.scrollHeight, 42) + 'px';
            }
            function setup() {
                const ta = doc.querySelector(sel);
                if (!ta) return;
                if (!ta.dataset.autogrow) {
                    ta.dataset.autogrow = '1';
                    ta.addEventListener('input', () => fit(ta));
                }
                fit(ta);
            }
            setup();
            setInterval(setup, 500);
            </script>
            """,
            height=0,
        )

    issues = []

    if df is None:
        issues.append("Upload a valid CSV dataset.")

    if not user_query.strip():
        issues.append("Enter an ML goal.")

    if not model.strip():
        issues.append("Enter a model name.")

    if provider != "ollama" and not (api_key or "").strip():
        issues.append("Enter your API key.")

    if max_runtime < execution_timeout:
        issues.append("Runtime budget must exceed the execution timeout.")

    if st.session_state.run_status == "Awaiting approval":
        issues.append("Resolve the current outlier approval first.")

    def request_start():
        st.session_state.pending_action = "start"
        st.session_state.run_status = "Running"

    st.button(
        "Start experiment",
        type="primary",
        disabled=bool(issues) or is_locked,
        on_click=request_start,
    )

    if issues:
        st.caption(" ".join(issues))


# ==================================================
# PIPELINE PANEL
# ==================================================

with right:
    activity_placeholder = st.empty()

render_activity(activity_placeholder)


# ==================================================
# CONSOLE
# ==================================================

st.markdown('<div class="section">Execution console</div>', unsafe_allow_html=True)

console_placeholder = st.empty()

render_console(console_placeholder)


# ==================================================
# START EXPERIMENT
# ==================================================

if st.session_state.pending_action == "start":

    st.session_state.pending_action = None
    st.session_state.logs = []
    st.session_state.activity = {}
    st.session_state.active_stage = None
    st.session_state.result = None
    st.session_state.report = None
    st.session_state.agent = None
    st.session_state.llm_context = None
    st.session_state.graph_config = None
    st.session_state.initial_state = None

    try:
        run_dir = (
            Path("output")
            / "web_runs"
            / uuid4().hex
        ).resolve()

        run_dir.mkdir(parents=True, exist_ok=False)

        dataset_path = run_dir / "dataset.csv"
        dataset_path.write_bytes(uploaded_file.getvalue())

        st.session_state.run_dir = str(run_dir)

        with st.spinner("Connecting to the selected model..."):

            llm_context = initialize_llms(
                provider=provider,
                model=model.strip(),
                plan_schema=Plan,
                retry_schema=RetryDecision,
                api_key=api_key,
                base_url=base_url,
            )

        initial_state = create_initial_state(
            user_query=user_query.strip(),
            dataset_name=str(dataset_path),
            target_score=float(target_score),
            output_dir=str(run_dir),
            execution_timeout=int(execution_timeout),
            max_runtime=int(max_runtime),
        )

        agent, config = create_session(workflow)

        st.session_state.agent = agent
        st.session_state.graph_config = config
        st.session_state.llm_context = llm_context
        st.session_state.initial_state = initial_state

        submit_workflow(
            lambda: run_workflow(
                agent,
                initial_state,
                config,
                llm_context,
            )
        )

    except Exception as e:
        st.session_state.run_status = "Failed"
        process_log(f"[ERROR] {type(e).__name__}: {e}")

    st.rerun()


# ==================================================
# OUTLIER APPROVAL
# ==================================================

result = st.session_state.result

if result and result.get("__interrupt__"):

    st.markdown(
        '<div class="section">Outlier approval required</div>',
        unsafe_allow_html=True,
    )

    payload = result["__interrupt__"][0].value

    with st.container(border=True):

        st.warning(payload["message"])

        approval = st.radio(
            payload["question"],
            options=["1", "2", "3", "4", "5", "6"],
            format_func=lambda value: {
                "1": "1.5 IQR",
                "2": "3 IQR",
                "3": "5 IQR",
                "4": "10 IQR",
                "5": "20 IQR",
                "6": "Keep all rows",
            }[value],
            index=5,
        )

        if st.button(
            "Resume experiment",
            type="primary",
            disabled=st.session_state.future is not None,
        ):

            agent = st.session_state.agent
            config = st.session_state.graph_config
            context = st.session_state.llm_context

            try:
                submit_workflow(
                    lambda: resume_workflow(
                        agent,
                        approval,
                        config,
                        context,
                    )
                )

                st.session_state.result = None

            except Exception as e:
                st.session_state.run_status = "Awaiting approval"
                process_log(f"[ERROR] {type(e).__name__}: {e}")

            st.rerun()
# ==================================================
# LIVE WORKFLOW MONITOR
# ==================================================

@st.fragment(
    run_every=0.5 if st.session_state.future is not None else None
)
def monitor_execution():

    future = st.session_state.future
    log_queue = st.session_state.log_queue

    def drain_logs():
        if log_queue is not None:
            while True:
                try:
                    process_log(log_queue.get_nowait())
                except Empty:
                    break

    drain_logs()

    if future is not None and future.done():

        drain_logs()

        try:
            result = future.result()
            finish_experiment(result)

        except Exception as e:
            st.session_state.run_status = "Failed"
            process_log(f"[ERROR] {type(e).__name__}: {e}")

        finally:
            st.session_state.future = None
            st.session_state.log_queue = None

        st.rerun()

    render_activity(activity_placeholder)
    render_console(console_placeholder)
    set_status(st.session_state.run_status)


monitor_execution()
# ==================================================
# RESULTS DASHBOARD
# ==================================================

result = st.session_state.result

if result and not result.get("__interrupt__"):

    st.markdown('<div class="section">Experiment results</div>', unsafe_allow_html=True)

    if result.get("history"):

        plan = result.get("best_plan") or result.get("plan")

        test_metrics = result.get("best_test_results", {})

        metric_name = (
            "r2"
            if plan and plan.task_type == "regression"
            else "accuracy"
        )

        test_score = test_metrics.get(metric_name)

        elapsed = time.monotonic() - result["started_at"]

        st.markdown(
            '<div class="best"><div>'
            '<div class="stat-label">Best model</div>'
            f'<div class="best-name">{esc(result["best_model_name"])}</div></div>'
            f'{pill_html(st.session_state.run_status)}</div>',
            unsafe_allow_html=True,
        )

        st.markdown(
            stats_html(
                [
                    ("Best CV score", f"{result['best_score']:.4f}"),
                    (
                        f"Test {metric_name}",
                        f"{test_score:.4f}"
                        if isinstance(test_score, (int, float))
                        else "Unavailable",
                    ),
                    ("Successful rounds", str(len(result["history"]))),
                ]
            ),
            unsafe_allow_html=True,
        )

        scores = []

        for round_number, history in enumerate(
            result["history"], start=1
        ):
            for model_name, score in history["scores"].items():
                scores.append({
                    "Round": round_number,
                    "Model": model_name,
                    "CV Score": score,
                })

        scores_df = pd.DataFrame(scores)

        tab1, tab2, tab3, tab4 = st.tabs([
            "Model comparison",
            "Test metrics",
            "EDA",
            "Report & files",
        ])

        with tab1:

            st.dataframe(scores_df, hide_index=True)

            chart_df = scores_df.pivot_table(
                index="Model",
                columns="Round",
                values="CV Score",
            )

            st.bar_chart(chart_df)

        with tab2:

            st.json(test_metrics)

        with tab3:

            eda_path = Path(
                st.session_state.run_dir
            ) / "eda.png"

            if eda_path.is_file():
                st.image(str(eda_path))
            else:
                st.info("No EDA visualization available.")

        with tab4:

            if st.session_state.report:
                st.markdown(st.session_state.report)

            run_dir = Path(st.session_state.run_dir)

            for filename in [
                "best_model.py",
                "best_output.txt",
                "final_output.txt",
                "generated_requirements.txt",
                "report.md",
                "plan.txt",
                "eda.png",
            ]:

                path = run_dir / filename

                if path.is_file():
                    st.download_button(
                        label=f"Download {filename}",
                        data=path.read_bytes(),
                        file_name=filename,
                        key=f"download_{filename}",
                    )

    else:
        st.error("No successful model was produced.")

        st.write(
            result.get("fatal_error")
            or result.get("evaluation_result")
            or result.get("problems")
            or "Check the execution console."
        )

        if st.session_state.report:
            st.markdown(st.session_state.report)