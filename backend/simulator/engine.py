import json
from pathlib import Path
from typing import Dict, Optional

from backend.signal_controller.controller import (
    compute_adaptive_plan,
    compute_approach_pcu,
    get_baseline_plan,
)


def _simulate_plan(
    cfg: dict,
    plan: dict,
    approach_pcu_per_hr: Dict[str, float],
    initial_queues_m: Dict[str, float],
    horizon_sec: int = 900,
    avg_vehicle_spacing_m: float = 6.0,
) -> dict:
    """
    Fixed-horizon cycle-step simulation over `horizon_sec` (default 900s = 15 min).
    Uses fractional cycle ratio on the final partial cycle so total arrivals and
    simulated horizon match across baseline and adaptive plans.
    """
    approaches_cfg = {a["approach_id"]: a for a in cfg.get("approaches", [])}
    phases_out = plan["phases"]
    cycle_sec = max(1, int(plan["computed_cycle_sec"]))

    queues_pcu: Dict[str, float] = {}
    for app_id, q_m in initial_queues_m.items():
        queues_pcu[app_id] = max(0.0, float(q_m) / avg_vehicle_spacing_m)
    for app_id in approaches_cfg:
        queues_pcu.setdefault(app_id, 0.0)

    total_arrivals_pcu = 0.0
    total_served_pcu = 0.0
    total_delay_pcu_sec = 0.0
    peak_queue_m = max(
        (queues_pcu[k] * avg_vehicle_spacing_m for k in queues_pcu), default=0.0
    )

    green_per_cycle_by_approach: Dict[str, int] = {k: 0 for k in approaches_cfg}
    for p in phases_out:
        g_sec = int(p["recommended_green_sec"])
        for app_id in p.get("served_approaches", []):
            if app_id in green_per_cycle_by_approach:
                green_per_cycle_by_approach[app_id] += g_sec

    remaining_sec = float(horizon_sec)
    while remaining_sec > 0:
        dt = min(float(cycle_sec), remaining_sec)
        cycle_ratio = dt / float(cycle_sec)
        remaining_sec -= dt

        for app_id, app_cfg in approaches_cfg.items():
            sat_rate_per_sec = float(app_cfg.get("saturation_flow_pcu_hr", 1800.0)) / 3600.0
            arrival_rate_per_sec = float(approach_pcu_per_hr.get(app_id, 0.0)) / 3600.0

            eff_green_sec = green_per_cycle_by_approach[app_id] * cycle_ratio
            arrivals = arrival_rate_per_sec * dt
            capacity = sat_rate_per_sec * eff_green_sec
            demand_available = queues_pcu[app_id] + arrivals
            served = min(demand_available, capacity)

            avg_q = max(0.0, 0.5 * (queues_pcu[app_id] + max(0.0, demand_available - served)))
            total_delay_pcu_sec += avg_q * dt

            queues_pcu[app_id] = max(0.0, demand_available - served)
            total_arrivals_pcu += arrivals
            total_served_pcu += served
            peak_queue_m = max(peak_queue_m, queues_pcu[app_id] * avg_vehicle_spacing_m)

    end_queue_m_by_approach = {
        app_id: round(q_pcu * avg_vehicle_spacing_m, 1)
        for app_id, q_pcu in queues_pcu.items()
    }
    avg_delay_sec = (
        round(total_delay_pcu_sec / total_arrivals_pcu, 1) if total_arrivals_pcu > 0 else 0.0
    )
    avg_end_queue_m = round(
        sum(end_queue_m_by_approach.values()) / max(1, len(end_queue_m_by_approach)), 1
    )

    return {
        "mode": plan["mode"],
        "cycle_sec": cycle_sec,
        "simulated_horizon_sec": horizon_sec,
        "total_arrivals_pcu": round(total_arrivals_pcu, 1),
        "throughput_pcu": round(total_served_pcu, 1),
        "avg_delay_sec_per_pcu": avg_delay_sec,
        "avg_end_queue_m": avg_end_queue_m,
        "peak_queue_m": round(peak_queue_m, 1),
        "end_queue_m_by_approach": end_queue_m_by_approach,
        "phases": plan["phases"],
    }


def run_comparison_simulation(
    config_path: str,
    approach_counts: Dict[str, Dict[str, int]],
    approach_queues_m: Optional[Dict[str, float]] = None,
    observation_window_min: int = 15,
    horizon_min: int = 15,
    data_source: str = "historical",
) -> dict:
    """
    Converts observed counts over `observation_window_min` into hourly PCU rates,
    runs baseline vs. rule-based adaptive signal plans, and returns side-by-side KPIs.
    """
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    pcu_weights = cfg.get("pcu_weights", {})
    queues_m = approach_queues_m or {}
    window_hr = max(1e-6, observation_window_min / 60.0)

    approach_pcu_hr: Dict[str, float] = {}
    for app in cfg.get("approaches", []):
        app_id = app["approach_id"]
        obs_pcu = compute_approach_pcu(approach_counts.get(app_id, {}), pcu_weights)
        approach_pcu_hr[app_id] = round(obs_pcu / window_hr, 2)

    baseline_plan = get_baseline_plan(config_path)
    adaptive_plan = compute_adaptive_plan(
        config_path=config_path,
        approach_counts=approach_counts,
        approach_queues_m=queues_m,
        data_source=data_source,
    )

    horizon_sec = max(60, horizon_min * 60)
    baseline_sim = _simulate_plan(cfg, baseline_plan, approach_pcu_hr, queues_m, horizon_sec)
    adaptive_sim = _simulate_plan(cfg, adaptive_plan, approach_pcu_hr, queues_m, horizon_sec)

    delay_delta_sec = round(
        adaptive_sim["avg_delay_sec_per_pcu"] - baseline_sim["avg_delay_sec_per_pcu"], 1
    )
    delay_delta_pct = (
        round((delay_delta_sec / baseline_sim["avg_delay_sec_per_pcu"]) * 100.0, 1)
        if baseline_sim["avg_delay_sec_per_pcu"] > 0
        else 0.0
    )
    queue_delta_m = round(adaptive_sim["avg_end_queue_m"] - baseline_sim["avg_end_queue_m"], 1)
    throughput_delta_pcu = round(adaptive_sim["throughput_pcu"] - baseline_sim["throughput_pcu"], 1)

    return {
        "junction_id": cfg["junction_id"],
        "display_name": cfg.get("display_name", cfg["junction_id"]),
        "advisory_only": True,
        "data_source": data_source,
        "estimated_hourly_pcu_by_approach": approach_pcu_hr,
        "baseline": baseline_sim,
        "adaptive": adaptive_sim,
        "comparison": {
            "delay_change_sec": delay_delta_sec,
            "delay_change_pct": delay_delta_pct,
            "avg_end_queue_change_m": queue_delta_m,
            "throughput_change_pcu": throughput_delta_pcu,
        },
    }
