from typing import Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.junction_registry import list_available_junctions, resolve_junction_config
from backend.signal_controller.controller import compute_adaptive_plan, get_baseline_plan

router = APIRouter(prefix="/api/signal", tags=["Advisory Signal Controller"])


class SignalPlanRequest(BaseModel):
    junction_id: str = "ASW-01"
    config_path: Optional[str] = None
    data_source: str = "historical"
    approach_counts: Dict[str, Dict[str, int]] = Field(default_factory=dict)
    approach_queues_m: Dict[str, float] = Field(default_factory=dict)


@router.get("/junctions")
def get_junctions():
    return {"junctions": list_available_junctions()}


@router.get("/baseline/{junction_id}")
def baseline_plan(junction_id: str, config_path: Optional[str] = None):
    try:
        cfg_path = resolve_junction_config(junction_id, config_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return get_baseline_plan(cfg_path)


@router.post("/recommend")
def recommend_timing(req: SignalPlanRequest):
    try:
        cfg_path = resolve_junction_config(req.junction_id, req.config_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return compute_adaptive_plan(
        config_path=cfg_path,
        approach_counts=req.approach_counts,
        approach_queues_m=req.approach_queues_m,
        data_source=req.data_source,
    )
