import json
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
import supervision as sv
import torch

from backend.tracking.line_counter import ApproachLineCounter

COCO_TO_TRAFFIC_CLASS = {
    "motorcycle": "two_wheeler",
    "bicycle": "two_wheeler",
    "car": "car",
    "bus": "bus",
    "truck": "truck",
}

VEHICLE_COCO_IDS = {1, 2, 3, 5, 7}  # bicycle, car, motorcycle, bus, truck


def load_yolov5_model(weights_path: Optional[str] = None):
    if weights_path and Path(weights_path).exists():
        model = torch.hub.load("ultralytics/yolov5", "custom", path=weights_path, trust_repo=True)
    else:
        model = torch.hub.load("ultralytics/yolov5", "yolov5s", pretrained=True, trust_repo=True)
    model.conf = 0.35
    model.classes = list(VEHICLE_COCO_IDS)
    return model


def process_approach_video(
    config_path: str,
    approach_id: str,
    video_path: str,
    weights_path: Optional[str] = None,
    output_video_path: Optional[str] = None,
    frame_stride: int = 1,
) -> dict:
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    approach_cfg = next(
        (a for a in cfg.get("approaches", []) if a.get("approach_id") == approach_id),
        None,
    )
    if approach_cfg is None:
        raise ValueError(f"Approach '{approach_id}' not found in {config_path}")

    line_cfg = approach_cfg["camera"]["virtual_counting_line"]
    line_start = tuple(line_cfg["start"])
    line_end = tuple(line_cfg["end"])

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video file: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    writer = None
    if output_video_path:
        Path(output_video_path).parent.mkdir(parents=True, exist_ok=True)
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(output_video_path, fourcc, fps / max(1, frame_stride), (width, height))

    model = load_yolov5_model(weights_path)
    tracker = sv.ByteTrack()
    counter = ApproachLineCounter(line_start=line_start, line_end=line_end)

    frame_idx = 0
    processed_frames = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        frame_idx += 1
        if frame_stride > 1 and (frame_idx % frame_stride != 0):
            continue

        processed_frames += 1
        results = model(frame)
        detections = sv.Detections.from_ultralytics(results) if hasattr(sv.Detections, "from_ultralytics") else sv.Detections.from_yolov5(results)
        tracked = tracker.update_with_detections(detections)

        tracked_items = []
        if tracked.tracker_id is not None:
            for i in range(len(tracked)):
                xyxy = tracked.xyxy[i]
                track_id = int(tracked.tracker_id[i])
                class_id = int(tracked.class_id[i]) if tracked.class_id is not None else -1
                raw_name = model.names.get(class_id, str(class_id)) if hasattr(model, "names") else str(class_id)
                traffic_class = COCO_TO_TRAFFIC_CLASS.get(str(raw_name).lower(), str(raw_name).lower())

                tracked_items.append(
                    {
                        "track_id": track_id,
                        "class_name": traffic_class,
                        "bbox": [float(xyxy[0]), float(xyxy[1]), float(xyxy[2]), float(xyxy[3])],
                    }
                )

                if writer is not None:
                    x1, y1, x2, y2 = map(int, xyxy)
                    cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 200, 120), 2)
                    cv2.putText(
                        frame,
                        f"ID {track_id} | {traffic_class}",
                        (x1, max(20, y1 - 8)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.55,
                        (0, 200, 120),
                        2,
                    )

        counter.update(tracked_items)

        if writer is not None:
            cv2.line(
                frame,
                (int(line_start[0]), int(line_start[1])),
                (int(line_end[0]), int(line_end[1])),
                (0, 180, 255),
                3,
            )
            writer.write(frame)

    cap.release()
    if writer is not None:
        writer.release()

    return {
        "junction_id": cfg["junction_id"],
        "approach": approach_id,
        "data_source": "live_video",
        "video_path": video_path,
        "output_video_path": output_video_path,
        "processed_frames": processed_frames,
        "total_counted": sum(counter.counts_by_class.values()),
        "counts_by_class": counter.counts_by_class,
    }
