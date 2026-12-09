from typing import Dict, Iterable, List, Optional, Tuple

from backend.vision.bytetrack_mapper import (
    ApproachTrackAggregator,
    build_simulation_compare_payload,
    normalize_vehicle_class,
)

# Virtual counting line per approach:
# (y_px, x_min_px, x_max_px, direction) where direction is "down" or "up"
VirtualLine = Tuple[float, float, float, str]


class LineCrossingTracker:
    """Detects when a ByteTrack ID crosses an approach's virtual counting line."""

    def __init__(self, approach_lines: Dict[str, VirtualLine]) -> None:
        self.approach_lines = approach_lines
        # Keyed by (approach_id, track_id) -> previous (cx, y_bottom)
        self._prev_anchors: Dict[Tuple[str, int], Tuple[float, float]] = {}

    def update_box(
        self,
        approach_id: str,
        track_id: int,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
    ) -> bool:
        """Return True on the frame where `(track_id)` crosses `approach_id`'s line."""
        line = self.approach_lines.get(approach_id)
        if line is None:
            return False

        line_y, x_min, x_max, direction = line
        cx = 0.5 * (float(x1) + float(x2))
        y_bottom = float(y2)
        tid = int(track_id)

        key = (approach_id, tid)
        prev = self._prev_anchors.get(key)
        self._prev_anchors[key] = (cx, y_bottom)

        if prev is None:
            return False

        prev_cx, prev_y = prev
        # Check horizontal overlap with either previous or current x-center
        in_x_band = (x_min <= cx <= x_max) or (x_min <= prev_cx <= x_max)
        if not in_x_band:
            return False

        if direction == "down":
            return prev_y < line_y <= y_bottom
        if direction == "up":
            return prev_y > line_y >= y_bottom
        return False


def estimate_approach_queues_m(
    approaches: Iterable[str],
    queued_classes_by_approach: Dict[str, List[str]],
    pcu_weights: Optional[Dict[str, float]] = None,
    avg_spacing_m: float = 6.0,
) -> Dict[str, float]:
    """Estimate queue length (meters) from stationary/slow vehicles per approach."""
    weights = pcu_weights or {
        "two_wheeler": 0.5,
        "auto_rickshaw": 1.0,
        "car": 1.0,
        "bus": 2.5,
        "truck": 3.0,
    }
    queues: Dict[str, float] = {}
    for app in approaches:
        classes = queued_classes_by_approach.get(app, [])
        pcu = sum(
            float(weights.get(normalize_vehicle_class(c) or c, 1.0))
            for c in classes
        )
        queues[app] = round(pcu * float(avg_spacing_m), 1)
    return queues
