import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[2] / "data" / "processed" / "traffic.db"


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS traffic_observations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                junction_id TEXT NOT NULL,
                approach TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                vehicle_class TEXT NOT NULL,
                count INTEGER NOT NULL CHECK (count >= 0),
                queue_length REAL,
                data_source TEXT NOT NULL,
                confidence REAL,
                batch_id TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_junction_time
            ON traffic_observations (junction_id, timestamp)
            """
        )
