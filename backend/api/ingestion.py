import io
import json
import uuid
from pathlib import Path
from typing import Optional

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from backend.database.db import get_connection

router = APIRouter(prefix="/api/ingestion", tags=["Historical Data Ingestion"])

CONFIG_DIR = Path(__file__).resolve().parents[2] / "junction_configs"


def load_junction_config(junction_id: str) -> dict:
    for cfg_file in CONFIG_DIR.glob("*.json"):
        data = json.loads(cfg_file.read_text(encoding="utf-8"))
        if data.get("junction_id") == junction_id:
            return data
    raise HTTPException(status_code=404, detail=f"Junction config not found for '{junction_id}'")


@router.post("/historical")
async def upload_historical_data(
    file: UploadFile = File(...),
    junction_id: str = Form(...),
    column_mapping: str = Form(
        default='{"approach":"approach","timestamp":"timestamp","vehicle_class":"vehicle_class","count":"count","queue_length":"queue_length"}'
    ),
    default_approach: Optional[str] = Form(default=None),
):
    """
    Upload a CSV or Excel (.xlsx/.xls) traffic survey file, validate records,
    and store them in SQLite with data_source = 'historical'.
    """
    # 1. Verify junction config and allowed approaches
    config = load_junction_config(junction_id)
    valid_approaches = {a["approach_id"] for a in config.get("approaches", [])}

    # 2. Parse column mapping JSON
    try:
        mapping: dict = json.loads(column_mapping)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid column_mapping JSON: {exc}")

    # 3. Read CSV or Excel into Pandas
    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    try:
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(raw_bytes))
        elif filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(raw_bytes))
        else:
            raise HTTPException(status_code=400, detail="Only .csv, .xlsx, or .xls files are supported.")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse spreadsheet: {exc}")

    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded file contains no rows.")

    # 4. Rename source columns to standard platform schema
    reverse_map = {src_col: std_col for std_col, src_col in mapping.items() if src_col in df.columns}
    df = df.rename(columns=reverse_map)

    if "approach" not in df.columns and default_approach:
        df["approach"] = default_approach

    required_cols = ["approach", "timestamp", "vehicle_class", "count"]
    missing_cols = [c for c in required_cols if c not in df.columns]
    if missing_cols:
        raise HTTPException(
            status_code=422,
            detail=f"Missing required mapped columns: {missing_cols}. Available columns: {list(df.columns)}",
        )

    # 5. Row-level validation
    errors = []
    valid_rows = []
    seen_keys = set()
    batch_id = f"hist_{uuid.uuid4().hex[:8]}"

    for idx, row in df.iterrows():
        row_num = int(idx) + 2  # Account for 1-based indexing + header row
        approach = str(row["approach"]).strip() if pd.notna(row["approach"]) else ""
        vehicle_class = str(row["vehicle_class"]).strip().lower() if pd.notna(row["vehicle_class"]) else ""
        ts_raw = row["timestamp"]

        if not approach or (valid_approaches and approach not in valid_approaches):
            errors.append({"row": row_num, "error": f"Invalid or unknown approach '{approach}'"})
            continue

        if not vehicle_class:
            errors.append({"row": row_num, "error": "Missing vehicle_class"})
            continue

        parsed_ts = pd.to_datetime(ts_raw, errors="coerce")
        if pd.isna(parsed_ts):
            errors.append({"row": row_num, "error": f"Invalid timestamp '{ts_raw}'"})
            continue
        iso_ts = parsed_ts.isoformat()

        try:
            count_val = int(float(row["count"]))
            if count_val < 0:
                raise ValueError
        except (ValueError, TypeError):
            errors.append({"row": row_num, "error": f"Invalid count '{row['count']}' (must be integer >= 0)"})
            continue

        queue_val = None
        if "queue_length" in df.columns and pd.notna(row.get("queue_length")):
            try:
                queue_val = float(row["queue_length"])
                if queue_val < 0:
                    raise ValueError
            except (ValueError, TypeError):
                errors.append({"row": row_num, "error": f"Invalid queue_length '{row['queue_length']}'"})
                continue

        dedup_key = (junction_id, approach, iso_ts, vehicle_class)
        if dedup_key in seen_keys:
            errors.append({"row": row_num, "error": f"Duplicate record for {dedup_key}"})
            continue
        seen_keys.add(dedup_key)

        valid_rows.append(
            (
                junction_id,
                approach,
                iso_ts,
                vehicle_class,
                count_val,
                queue_val,
                "historical",  # Explicit data provenance tag
                None,          # Confidence is null for manual historical surveys
                batch_id,
            )
        )

    if not valid_rows:
        raise HTTPException(
            status_code=422,
            detail={"message": "No valid rows found in file.", "validation_errors": errors[:25]},
        )

    # 6. Insert validated records into SQLite
    with get_connection() as conn:
        conn.executemany(
            """
            INSERT INTO traffic_observations (
                junction_id, approach, timestamp, vehicle_class,
                count, queue_length, data_source, confidence, batch_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            valid_rows,
        )

    return {
        "status": "success",
        "batch_id": batch_id,
        "junction_id": junction_id,
        "data_source": "historical",
        "inserted_rows": len(valid_rows),
        "rejected_rows": len(errors),
        "validation_errors": errors[:25],
    }
