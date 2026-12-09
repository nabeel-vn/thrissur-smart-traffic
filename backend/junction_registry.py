import json
from pathlib import Path
from typing import Dict, List, Optional

JUNCTION_CONFIG_PATHS: Dict[str, str] = {
    "ASW-01": "junction_configs/aswini.json",
    "PAT-02": "junction_configs/patturaikkal.json",
    "JCT-03": "junction_configs/jct_03_placeholder.json",
}


def resolve_junction_config(
    junction_id: str, config_path: Optional[str] = None
) -> str:
    resolved = config_path or JUNCTION_CONFIG_PATHS.get(junction_id)
    if not resolved:
        raise FileNotFoundError(f"Unknown junction_id '{junction_id}'.")

    path_obj = Path(resolved)
    if not path_obj.exists() or not path_obj.is_file():
        raise FileNotFoundError(
            f"Junction configuration file not found for '{junction_id}': '{resolved}'."
        )

    # Validate JSON structure early so malformed configs fail cleanly
    json.loads(path_obj.read_text(encoding="utf-8"))
    return str(path_obj)


def list_available_junctions() -> List[dict]:
    items: List[dict] = []
    for j_id, path_str in JUNCTION_CONFIG_PATHS.items():
        p = Path(path_str)
        if not p.exists() or not p.is_file():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        items.append(
            {
                "junction_id": data.get("junction_id", j_id),
                "display_name": data.get("display_name", j_id),
                "status": data.get("status", "unknown"),
                "advisory_only": bool(data.get("advisory_only", True)),
                "config_path": path_str,
            }
        )
    return items
