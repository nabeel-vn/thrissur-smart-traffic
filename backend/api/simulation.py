import inspect
from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.junction_registry import resolve_junction_config
from backend.simulator.engine import run_comparison_simulation

router = APIRouter(prefix="/api/simulation", tags=["Junction Simulation & KPIs"])


class SimulationRequest(BaseModel):
    junction_id: str = "ASW-01"
    config_path: Optional[str] = None
    data_source: str = "historical"
    observation_window_min: int = Field(default=15, ge=1, le=240)
    horizon_min: int = Field(default=15, ge=1, le=240)
    approach_counts: Dict[str, Dict[str, int]] = Field(default_factory=dict)
    approach_queues_m: Dict[str, float] = Field(default_factory=dict)


def _call_comparison_engine(cfg_path: str, req: SimulationRequest) -> Dict[str, Any]:
    """Pass supported arguments matching whatever signature engine.py defines."""
    sig = inspect.signature(run_comparison_simulation)
    params = sig.parameters

    candidate_kwargs: Dict[str, Any] = {
        "config_path": cfg_path,
        "junction_config_path": cfg_path,
        "approach_counts": req.approach_counts,
        "approach_queues_m": req.approach_queues_m,
        "observation_window_min": req.observation_window_min,
        "window_min": req.observation_window_min,
        "horizon_min": req.horizon_min,
        "sim_horizon_min": req.horizon_min,
        "data_source": req.data_source,
        "source": req.data_source,
    }

    accepted_kwargs = {
        name: value for name, value in candidate_kwargs.items() if name in params
    }

    if "config_path" not in accepted_kwargs and "junction_config_path" not in accepted_kwargs:
        return run_comparison_simulation(cfg_path, req.approach_counts, req.approach_queues_m)

    return run_comparison_simulation(**accepted_kwargs)


@router.post("/compare")
def compare_plans(req: SimulationRequest):
    try:
        cfg_path = resolve_junction_config(req.junction_id, req.config_path)
        return _call_comparison_engine(cfg_path, req)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except (KeyError, ValueError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid simulation input or config: {exc}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {type(exc).__name__}: {exc}")
