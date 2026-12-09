import json
from pathlib import Path
from typing import Dict, List, Optional


def compute_approach_pcu(
    counts_by_class: Dict[str, int],
    pcu_weights: Dict[str, float],
) -> float:
    """Convert vehicle class counts into Passenger Car Units (PCU)."""
    total_pcu = 0.0
    for vehicle_class, count in counts_by_class.items():
        key = str(vehicle_class).lower()
        weight = float(pcu_weights.get(key, 1.0))
        total_pcu += max(0, int(count)) * weight
    return round(total_pcu, 2)


def get_baseline_plan(config_path: str) -> dict:
    """Return the static baseline signal plan defined in the junction config."""
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    signal_plan = cfg["signal_plan"]
    cycle_limits = signal_plan["cycle_limits_sec"]

    phases_out = []
    total_baseline_sec = 0

    for phase in signal_plan["phases"]:
        green = int(phase["baseline_green_sec"])
        amber = int(phase.get("amber_sec", 3))
        all_red = int(phase.get("all_red_sec", 2))
        stage_total = green + amber + all_red
        total_baseline_sec += stage_total

        phases_out.append(
            {
                "phase_id": phase["phase_id"],
                "description": phase["description"],
                "served_approaches": phase["served_approaches"],
                "allowed_movements": phase["allowed_movements"],
                "recommended_green_sec": green,
                "amber_sec": amber,
                "all_red_sec": all_red,
                "stage_total_sec": stage_total,
                "reason": "Baseline fixed-time plan from junction configuration.",
            }
        )

    return {
        "junction_id": cfg["junction_id"],
        "display_name": cfg.get("display_name", cfg["junction_id"]),
        "mode": "baseline_fixed",
        "advisory_only": True,
        "target_cycle_sec": cycle_limits.get("baseline_fixed_cycle", total_baseline_sec),
        "computed_cycle_sec": total_baseline_sec,
        "phases": phases_out,
    }


def compute_adaptive_plan(
    config_path: str,
    approach_counts: Dict[str, Dict[str, int]],
    approach_queues_m: Optional[Dict[str, float]] = None,
    data_source: str = "historical",
    right_turn_share_factor: float = 0.25,
) -> dict:
    """
    Rule-based adaptive green-time allocator using PCU demand and optional queue lengths.
    Enforces min_green_sec, max_green_sec, pedestrian minimum green + clearance,
    and cycle_limits_sec bounds while generating human-readable justifications.
    """
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    pcu_weights = cfg.get("pcu_weights", {})
    signal_plan = cfg["signal_plan"]
    cycle_limits = signal_plan["cycle_limits_sec"]
    min_cycle = int(cycle_limits.get("min_cycle", 60))
    max_cycle = int(cycle_limits.get("max_cycle", 150))
    queues_m = approach_queues_m or {}

    # 1. Compute PCU demand per approach
    approach_pcu: Dict[str, float] = {}
    for app in cfg.get("approaches", []):
        app_id = app["approach_id"]
        counts = approach_counts.get(app_id, {})
        approach_pcu[app_id] = compute_approach_pcu(counts, pcu_weights)

    # 2. Compute raw demand per phase (scaling protected right-only phases when unsplit)
    phases_cfg = signal_plan["phases"]
    phase_demands: List[float] = []
    for phase in phases_cfg:
        allowed = [m.lower() for m in phase.get("allowed_movements", [])]
        movement_factor = right_turn_share_factor if allowed == ["right"] else 1.0
        demand = (
            sum(approach_pcu.get(app_id, 0.0) for app_id in phase["served_approaches"])
            * movement_factor
        )
        phase_demands.append(round(demand, 2))

    total_demand = sum(phase_demands)
    n_phases = len(phases_cfg)

    # Fixed intergreen (amber + all_red) across all phases
    total_intergreen = sum(
        int(p.get("amber_sec", 3)) + int(p.get("all_red_sec", 2)) for p in phases_cfg
    )

    # Choose an advisory cycle length scaled gently by total demand
    if total_demand <= 0:
        desired_cycle = int(cycle_limits.get("baseline_fixed_cycle", 90))
    else:
        scale = min(1.5, max(0.75, total_demand / 60.0))
        desired_cycle = int(round(cycle_limits.get("baseline_fixed_cycle", 90) * scale))

    target_cycle = max(min_cycle, min(max_cycle, desired_cycle))
    available_green = max(n_phases * 10, target_cycle - total_intergreen)

    # 3. Proportional green allocation + safety floor/ceiling clamping
    raw_greens: List[int] = []
    reasons: List[str] = []

    for idx, phase in enumerate(phases_cfg):
        min_g = int(phase["min_green_sec"])
        max_g = int(phase["max_green_sec"])
        ped = phase.get("pedestrian_crossing", {})
        ped_req = int(ped.get("min_pedestrian_green_sec", 0)) + int(ped.get("clearance_sec", 0))
        effective_min_g = max(min_g, ped_req)

        demand = phase_demands[idx]
        served = phase["served_approaches"]
        max_queue = max((float(queues_m.get(a, 0.0)) for a in served), default=0.0)

        if total_demand > 0:
            share = demand / total_demand
            candidate = int(round(available_green * share))
        else:
            share = 1.0 / max(1, n_phases)
            candidate = int(phase["baseline_green_sec"])

        queue_bonus = 0
        if max_queue >= 25.0:
            queue_bonus = 4
            candidate += queue_bonus

        clamped = max(effective_min_g, min(max_g, candidate))
        raw_greens.append(clamped)

        reasons.append(
            f"{phase['phase_id']} ({phase['description']}): demand={demand:.1f} PCU "
            f"({share * 100:.0f}% share), max_queue={max_queue:.1f}m"
            f"{' [+4s queue nudge]' if queue_bonus else ''}, "
            f"clamped to [{effective_min_g}s..{max_g}s] -> {clamped}s green."
        )

    # 4. Build final phase timing records
    phases_out = []
    computed_cycle = 0

    for idx, phase in enumerate(phases_cfg):
        green = raw_greens[idx]
        amber = int(phase.get("amber_sec", 3))
        all_red = int(phase.get("all_red_sec", 2))
        stage_total = green + amber + all_red
        computed_cycle += stage_total

        phases_out.append(
            {
                "phase_id": phase["phase_id"],
                "description": phase["description"],
                "served_approaches": phase["served_approaches"],
                "allowed_movements": phase["allowed_movements"],
                "demand_pcu": round(phase_demands[idx], 2),
                "recommended_green_sec": green,
                "amber_sec": amber,
                "all_red_sec": all_red,
                "stage_total_sec": stage_total,
                "reason": reasons[idx],
            }
        )

    return {
        "junction_id": cfg["junction_id"],
        "display_name": cfg.get("display_name", cfg["junction_id"]),
        "mode": "rule_based_adaptive",
        "advisory_only": True,
        "data_source": data_source,
        "approach_pcu": approach_pcu,
        "total_demand_pcu": round(total_demand, 2),
        "target_cycle_sec": target_cycle,
        "computed_cycle_sec": computed_cycle,
        "phases": phases_out,
    }
