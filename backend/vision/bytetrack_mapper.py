from typing import Any, Dict, Iterable, List, Optional, Set

DEFAULT_APPROACHES: List[str] = ["North", "South", "East", "West"]

CLASS_ALIASES: Dict[str, str] = {
    # Two-wheelers
    "two_wheeler": "two_wheeler",
    "two-wheeler": "two_wheeler",
    "motorcycle": "two_wheeler",
    "motorbike": "two_wheeler",
    "scooter": "two_wheeler",
    "bike": "two_wheeler",
    # Auto-rickshaws / three-wheelers
    "auto_rickshaw": "auto_rickshaw",
    "auto-rickshaw": "auto_rickshaw",
    "auto": "auto_rickshaw",
    "rickshaw": "auto_rickshaw",
    "three_wheeler": "auto_rickshaw",
    # Cars & light passenger vehicles
    "car": "car",
    "sedan": "car",
    "suv": "car",
    "hatchback": "car",
    "taxi": "car",
    # Buses
    "bus": "bus",
    "coach": "bus",
    "minibus": "bus",
    # Trucks & heavy commercial vehicles
    "truck": "truck",
    "lorry": "truck",
    "van": "truck",
    "hgv": "truck",
}


def normalize_vehicle_class(raw_label: str) -> Optional[str]:
    """Map a YOLOv5/custom detector class label to a canonical traffic key."""
    cleaned = str(raw_label).strip().lower()
    return CLASS_ALIASES.get(cleaned)


class ApproachTrackAggregator:
    """Accumulates unique ByteTrack track IDs per approach over an observation window."""

    def __init__(self, approaches: Optional[Iterable[str]] = None) -> None:
        self.approaches: List[str] = (
            list(approaches) if approaches is not None else list(DEFAULT_APPROACHES)
        )
        self._seen_tracks: Dict[str, Set[int]] = {app: set() for app in self.approaches}
        self._counts: Dict[str, Dict[str, int]] = {app: {} for app in self.approaches}

    def register_crossing(
        self,
        approach_id: str,
        track_id: int,
        raw_class_name: str,
    ) -> bool:
        """Record a unique tracked object once for approach_id. Returns True if counted."""
        if approach_id not in self._seen_tracks:
            return False

        tid = int(track_id)
        if tid in self._seen_tracks[approach_id]:
            return False

        canonical = normalize_vehicle_class(raw_class_name)
        if canonical is None:
            return False

        self._seen_tracks[approach_id].add(tid)
        approach_map = self._counts[approach_id]
        approach_map[canonical] = approach_map.get(canonical, 0) + 1
        return True

    def to_approach_counts(self) -> Dict[str, Dict[str, int]]:
        """Return a fresh dict of per-approach class counts ready for API payloads."""
        return {
            app: {cls_name: int(cnt) for cls_name, cnt in sorted(self._counts[app].items())}
            for app in self.approaches
        }


def build_recommend_payload(
    junction_id: str,
    approach_counts: Dict[str, Dict[str, int]],
    approach_queues_m: Dict[str, float],
    config_path: Optional[str] = None,
    data_source: str = "live_video",
) -> Dict[str, Any]:
    """Build payload for POST /api/signal/recommend."""
    payload: Dict[str, Any] = {
        "junction_id": junction_id,
        "data_source": data_source,
        "approach_counts": approach_counts,
        "approach_queues_m": {k: float(v) for k, v in approach_queues_m.items()},
    }
    if config_path:
        payload["config_path"] = config_path
    return payload


def build_simulation_compare_payload(
    junction_id: str,
    approach_counts: Dict[str, Dict[str, int]],
    approach_queues_m: Dict[str, float],
    observation_window_min: int = 15,
    horizon_min: int = 15,
    config_path: Optional[str] = None,
    data_source: str = "live_video",
) -> Dict[str, Any]:
    """Build payload for POST /api/simulation/compare."""
    payload: Dict[str, Any] = {
        "junction_id": junction_id,
        "data_source": data_source,
        "observation_window_min": int(observation_window_min),
        "horizon_min": int(horizon_min),
        "approach_counts": approach_counts,
        "approach_queues_m": {k: float(v) for k, v in approach_queues_m.items()},
    }
    if config_path:
        payload["config_path"] = config_path
    return payload
