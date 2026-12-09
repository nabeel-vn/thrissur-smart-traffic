from typing import Dict, List, Tuple


def _ccw(a: Tuple[float, float], b: Tuple[float, float], c: Tuple[float, float]) -> bool:
    return (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0])


def segments_intersect(
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    q1: Tuple[float, float],
    q2: Tuple[float, float],
) -> bool:
    return (
        _ccw(p1, q1, q2) != _ccw(p2, q1, q2)
        and _ccw(p1, p2, q1) != _ccw(p1, p2, q2)
    )


class ApproachLineCounter:
    """
    Counts each tracked vehicle ID once when its trajectory crosses
    the configured virtual counting line for an approach.
    """

    def __init__(
        self,
        line_start: Tuple[float, float],
        line_end: Tuple[float, float],
    ) -> None:
        self.line_start = line_start
        self.line_end = line_end
        self.prev_centers: Dict[int, Tuple[float, float]] = {}
        self.counted_ids: set[int] = set()
        self.counts_by_class: Dict[str, int] = {}

    def update(self, detections: List[dict]) -> int:
        """
        Expects items with keys: track_id (int), class_name (str), bbox ([x1, y1, x2, y2]).
        Returns newly crossed count in this frame.
        """
        new_crossings = 0

        for det in detections:
            track_id = int(det["track_id"])
            class_name = str(det["class_name"]).lower()
            x1, y1, x2, y2 = det["bbox"]
            cx = (x1 + x2) / 2.0
            cy = (y1 + y2) / 2.0
            curr_center = (cx, cy)

            prev_center = self.prev_centers.get(track_id)
            self.prev_centers[track_id] = curr_center

            if track_id in self.counted_ids or prev_center is None:
                continue

            if segments_intersect(prev_center, curr_center, self.line_start, self.line_end):
                self.counted_ids.add(track_id)
                self.counts_by_class[class_name] = self.counts_by_class.get(class_name, 0) + 1
                new_crossings += 1

        return new_crossings
