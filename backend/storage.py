import sqlite3
import json
from datetime import datetime, timezone
from contextlib import closing

from pathlib import Path

DB_PATH = Path("output/experiments.db").resolve()


def get_connection():
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with closing(get_connection()) as conn, conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS experiments (
                experiment_id TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                run_dir TEXT,
                result TEXT,
                error TEXT
            )
        """)

def save_experiment(experiment):

    updated_at = datetime.now(timezone.utc).isoformat()

    result = experiment.get("result")

    result_json = (
        json.dumps(result, allow_nan=False)
        if result is not None else None
    )

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                INSERT INTO experiments (
                    experiment_id,
                    status,
                    created_at,
                    updated_at,
                    run_dir,
                    result,
                    error
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT(experiment_id) DO UPDATE SET
                    status = excluded.status,
                    updated_at = excluded.updated_at,
                    run_dir = excluded.run_dir,
                    result = excluded.result,
                    error = excluded.error
            """, (
                experiment["experiment_id"],
                experiment["status"],
                experiment["created_at"],
                updated_at,
                experiment.get("run_dir"),
                result_json,
                experiment.get("error")
            ))


def load_experiment(experiment_id):

    with closing(get_connection()) as conn:
        row = conn.execute("""
            SELECT * FROM experiments
            WHERE experiment_id = ?
        """, (experiment_id,)).fetchone()

    if row is None:
        return None

    experiment = dict(row)

    if experiment["result"] is not None:
        experiment["result"] = json.loads(
            experiment["result"]
        )

    return experiment
def recover_interrupted_experiments():

    with closing(get_connection()) as conn, conn:
        conn.execute("""
            UPDATE experiments
            SET status = ?,
                error = ?,
                updated_at = ?
            WHERE status IN (
                'queued',
                'running',
                'awaiting_approval'
            )
        """, (
            "failed",
            "Experiment interrupted by server restart.",
            datetime.now(timezone.utc).isoformat()
        ))


def list_experiments():
    with closing(get_connection()) as conn:
        rows = conn.execute("""
            SELECT experiment_id, status, created_at, result, error
            FROM experiments
            ORDER BY created_at DESC, experiment_id DESC
            LIMIT 100
        """).fetchall()

    records = []
    for row in rows:
        record = dict(row)
        if record["result"] is not None:
            record["result"] = json.loads(record["result"])
        records.append(record)
    return records
