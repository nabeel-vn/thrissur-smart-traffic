import argparse
import json
import math
import urllib.request
from collections import deque
from pathlib import Path
from typing import Any, Deque, Dict, Iterable, List, Optional, Tuple

import cv2
import numpy as np

from backend.vision.bytetrack_mapper import (
    ApproachTrackAggregator,
    build_simulation_compare_payload,
    normalize_vehicle_class,
)

# (line_y, x_min, x_max, direction) where direction is "down" or "up"
VirtualLine = Tuple[float, float, float, str]
# Tracked detection: (approach_id, track_id, class_name, x1, y1, x2, y2)
TrackedDet = Tuple[str, int, str, float, float, float, float]


class LineCrossingTracker:
    """Detects when a tracked object's bottom-center crosses an approach counting line."""

    def __init__(self, approach_lines: Dict[str, VirtualLine]) -> None:
        self.approach_lines = approach_lines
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
        line = self.approach_lines.get(approach_id)
        if line is None:
            return False

        line_y, x_min, x_max, direction = line
        cx = 0.5 * (float(x1) + float(x2))
        y_bottom = float(y2)
        key = (approach_id, int(track_id))

        prev = self._prev_anchors.get(key)
        self._prev_anchors[key] = (cx, y_bottom)
        if prev is None:
            return False

        prev_cx, prev_y = prev
        in_x_band = (x_min <= cx <= x_max) or (x_min <= prev_cx <= x_max)
        if not in_x_band:
            return False

        if direction == "down":
            return prev_y < line_y <= y_bottom
        if direction == "up":
            return prev_y > line_y >= y_bottom
        return False


class StationaryQueueTracker:
    """Marks a track as queued when bottom-center displacement stays <= max_move_px."""

    def __init__(self, window_frames: int = 12, max_move_px: float = 6.0) -> None:
        self.window_frames = max(2, int(window_frames))
        self.max_move_px = float(max_move_px)
        self._history: Dict[Tuple[str, int], Deque[Tuple[float, float]]] = {}
        self._classes: Dict[Tuple[str, int], str] = {}

    def update(
        self,
        approach_id: str,
        track_id: int,
        class_name: str,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
    ) -> None:
        key = (approach_id, int(track_id))
        cx = 0.5 * (float(x1) + float(x2))
        y_bottom = float(y2)

        buf = self._history.get(key)
        if buf is None:
            buf = deque(maxlen=self.window_frames)
            self._history[key] = buf
        buf.append((cx, y_bottom))
        self._classes[key] = class_name

    def queued_classes_by_approach(self, approaches: Iterable[str]) -> Dict[str, List[str]]:
        queued: Dict[str, List[str]] = {app: [] for app in approaches}
        for (app, tid), buf in self._history.items():
            if app not in queued or len(buf) < self.window_frames:
                continue
            disp = math.hypot(buf[-1][0] - buf[0][0], buf[-1][1] - buf[0][1])
            if disp <= self.max_move_px:
                queued[app].append(self._classes[(app, tid)])
        return queued


def estimate_approach_queues_m(
    approaches: Iterable[str],
    queued_classes_by_approach: Dict[str, List[str]],
    pcu_weights: Optional[Dict[str, float]] = None,
    avg_spacing_m: float = 6.0,
) -> Dict[str, float]:
    """Convert queued vehicle classes per approach into queue length in meters."""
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


def assign_approach_from_box(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    frame_width: int,
    frame_height: int,
) -> Optional[str]:
    """
    Default zone mapper using the bounding box's bottom-center point.
    Replace or refine with per-approach polygon/ROI checks for your camera view.
    """
    cx = 0.5 * (x1 + x2)
    cy = y2
    half_w = 0.5 * frame_width
    half_h = 0.5 * frame_height

    if cy < half_h and cx < half_w:
        return "North"
    if cy >= half_h and cx >= half_w:
        return "South"
    if cy < half_h and cx >= half_w:
        return "East"
    return "West"


class Yolov5ByteTrackRunner:
    """Runs YOLOv5 detection and associates ByteTrack track IDs per frame."""

    def __init__(
        self,
        weights_path: str,
        conf_threshold: float = 0.35,
        device: str = "cpu",
    ) -> None:
        import torch

        self.device = device
        # Loads local custom .pt weights if path exists, otherwise YOLOv5 hub model
        if Path(weights_path).exists():
            self.model = torch.hub.load(
                "ultralytics/yolov5", "custom", path=weights_path, trust_repo=True
            )
        else:
            self.model = torch.hub.load(
                "ultralytics/yolov5", weights_path, trust_repo=True
            )
        self.model.to(self.device)
        self.model.conf = float(conf_threshold)

        # Optional supervision ByteTrack integration if installed
        self._sv_tracker: Optional[Any] = None
        try:
            import supervision as sv

            self._sv_tracker = sv.ByteTrack()
        except Exception:
            self._sv_tracker = None

        self._fallback_next_id = 1

    def track_frame(
        self,
        frame_bgr: np.ndarray,
        frame_width: int,
        frame_height: int,
    ) -> List[TrackedDet]:
        frame_rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
        results = self.model(frame_rgb, size=640)
        # pandas DataFrame rows: xmin, ymin, xmax, ymax, confidence, class, name
        df = results.pandas().xyxy[0]

        if df.empty:
            return []

        xyxy = df[["xmin", "ymin", "xmax", "ymax"]].to_numpy(dtype=np.float32)
        confs = df["confidence"].to_numpy(dtype=np.float32)
        class_ids = df["class"].to_numpy(dtype=np.int32)
        names = df["name"].tolist()

        tracked_rows: List[Tuple[int, str, float, float, float, float]] = []

        if self._sv_tracker is not None:
            import supervision as sv

            detections = sv.Detections(
                xyxy=xyxy,
                confidence=confs,
                class_id=class_ids,
            )
            tracked = self._sv_tracker.update_with_detections(detections)
            tracker_ids = (
                tracked.tracker_id
                if tracked.tracker_id is not None
                else np.arange(1, len(tracked.xyxy) + 1)
            )
            for idx, box in enumerate(tracked.xyxy):
                tid = int(tracker_ids[idx]) if tracker_ids[idx] is not None else idx + 1
                cls_idx = (
                    int(tracked.class_id[idx])
                    if tracked.class_id is not None and tracked.class_id[idx] is not None
                    else 0
                )
                label = names[cls_idx] if 0 <= cls_idx < len(names) else "car"
                tracked_rows.append((tid, str(label), float(box[0]), float(box[1]), float(box[2]), float(box[3])))
        else:
            # Lightweight fallback when `supervision` isn't installed in .venv
            for i in range(len(xyxy)):
                x1, y1, x2, y2 = [float(v) for v in xyxy[i]]
                tid = self._fallback_next_id
                self._fallback_next_id += 1
                tracked_rows.append((tid, str(names[i]), x1, y1, x2, y2))

        output: List[TrackedDet] = []
        for tid, label, x1, y1, x2, y2 in tracked_rows:
            if normalize_vehicle_class(label) is None:
                continue
            approach = assign_approach_from_box(x1, y1, x2, y2, frame_width, frame_height)
            if approach is not None:
                output.append((approach, tid, label, x1, y1, x2, y2))
        return output


def post_simulation_compare(api_url: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_on_video(
    video_path: str,
    junction_id: str,
    config_path: Optional[str],
    weights_path: str,
    api_url: str,
    horizon_min: int = 15,
) -> Dict[str, Any]:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video file: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or fps <= 1.0:
        fps = 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1280)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 720)

    approaches = ["North", "South", "East", "West"]
    # Scale default counting lines proportionally to frame dimensions; tune per camera
    approach_lines: Dict[str, VirtualLine] = {
        "North": (0.42 * height, 0.05 * width, 0.55 * width, "down"),
        "South": (0.58 * height, 0.45 * width, 0.95 * width, "up"),
        "East": (0.45 * height, 0.55 * width, 0.95 * width, "down"),
        "West": (0.55 * height, 0.05 * width, 0.45 * width, "up"),
    }

    runner = Yolov5ByteTrackRunner(weights_path=weights_path)
    line_tracker = LineCrossingTracker(approach_lines)
    queue_tracker = StationaryQueueTracker(window_frames=12, max_move_px=6.0)
    aggregator = ApproachTrackAggregator(approaches)

    processed_frames = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            processed_frames += 1

            detections = runner.track_frame(frame, width, height)
            for approach_id, track_id, cls_name, x1, y1, x2, y2 in detections:
                queue_tracker.update(approach_id, track_id, cls_name, x1, y1, x2, y2)
                if line_tracker.update_box(approach_id, track_id, x1, y1, x2, y2):
                    aggregator.register_crossing(approach_id, track_id, cls_name)
    finally:
        cap.release()

    elapsed_min = max(1, int(round((processed_frames / fps) / 60.0)))
    approach_counts = aggregator.to_approach_counts()
    approach_queues_m = estimate_approach_queues_m(
        approaches=approaches,
        queued_classes_by_approach=queue_tracker.queued_classes_by_approach(approaches),
        avg_spacing_m=6.0,
    )

    payload = build_simulation_compare_payload(
        junction_id=junction_id,
        approach_counts=approach_counts,
        approach_queues_m=approach_queues_m,
        observation_window_min=elapsed_min,
        horizon_min=horizon_min,
        config_path=config_path,
        data_source="live_video",
    )
    return post_simulation_compare(api_url, payload)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run YOLOv5 + ByteTrack simulation payload")
    parser.add_argument("--video", required=True, help="Path to input .mp4/.avi video file")
    parser.add_argument("--junction", default="ASW-01", help="Junction ID (ASW-01, PAT-02, JCT-03)")
    parser.add_argument("--config", default="junction_configs/aswini.json", help="Junction config path")
    parser.add_argument("--weights", default="yolov5s", help="Path to YOLOv5 .pt file or hub model name")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000/api/simulation/compare")
    parser.add_argument("--horizon-min", type=int, default=15)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    result = run_on_video(
        video_path=args.video,
        junction_id=args.junction,
        config_path=args.config,
        weights_path=args.weights,
        api_url=args.api_url,
        horizon_min=args.horizon_min,
    )
    print("data_source:", result.get("data_source"))
    print("advisory_only:", result.get("advisory_only"))
    print("comparison:", result.get("comparison"))


if __name__ == "__main__":
    main()
