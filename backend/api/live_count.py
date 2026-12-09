import threading
import time
from typing import Dict, List

import cv2
import numpy as np
import supervision as sv
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from ultralytics import YOLO

from backend.junction_registry import resolve_junction_config
from backend.signal_controller.controller import compute_adaptive_plan, get_baseline_plan

router = APIRouter(prefix="/api/live-count", tags=["Live YOLO Vehicle Counter"])

VEHICLE_CLASS_IDS = [2, 3, 5, 7]
LEGS = ["North", "South", "East", "West"]

_lock = threading.Lock()
_stop_event = threading.Event()
_active_flag = False
_four_leg_stop_event = threading.Event()
_four_leg_running = False
_model_cache: Dict[str, YOLO] = {}

_latest_stats: dict = {
    "running": False,
    "source": "./data/videos/sample.mp4",
    "line_crossed_total": 0,
    "in_count": 0,
    "out_count": 0,
    "active_tracks": 0,
    "unique_ids_seen": 0,
}

_four_leg_state: dict = {
    "running": False,
    "junction_id": "ASW-01",
    "sources": {
        "North": "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_NORTHSTAND.mp4",
        "South": "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PERINGAVU.mp4",
        "East": "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PATTURAIKKAL.mp4",
        "West": "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_ACADEMY.mp4",
    },
    "line_y_by_leg": {
        "North": 0.60,
        "South": 0.60,
        "East": 0.50,
        "West": 0.50,
    },
    "leg_counts": {"North": 0, "South": 0, "East": 0, "West": 0},
    "leg_active_tracks": {"North": 0, "South": 0, "East": 0, "West": 0},
    "active_phase_id": "P1",
    "active_phase_desc": "North-South Straight & Left",
    "active_light_mode": "GREEN",
    "active_report_green_sec": 30,
    "active_live_green_sec": 30,
    "phase_remaining_sec": 30,
    "cycle_sec": 90,
    "report_green_times": {"P1": 30, "P2": 30, "P3": 15},
    "live_green_times": {"P1": 30, "P2": 30, "P3": 15},
    "leg_signals": {
        "North": "GREEN",
        "South": "GREEN",
        "East": "RED",
        "West": "RED",
    },
    "phases": [],
}


def _get_model(weights: str) -> YOLO:
    if weights not in _model_cache:
        _model_cache[weights] = YOLO(weights)
    return _model_cache[weights]


def _extract_report_baseline(junction_id: str) -> dict:
    try:
        cfg_path = resolve_junction_config(junction_id, None)
        plan = get_baseline_plan(cfg_path)
        if isinstance(plan, dict):
            return plan
    except Exception:
        pass
    return {}


def _build_phase_schedule(junction_id: str, leg_counts: Dict[str, int]) -> tuple[List[dict], dict, dict]:
    baseline_plan = _extract_report_baseline(junction_id)
    report_greens: Dict[str, int] = {}

    base_phases = baseline_plan.get("phases") if isinstance(baseline_plan, dict) else None
    if isinstance(base_phases, list):
        for idx, bp in enumerate(base_phases):
            pid = str(bp.get("phase_id") or f"P{idx + 1}")
            g_val = bp.get("recommended_green_sec") or bp.get("green_sec") or 20
            report_greens[pid] = int(g_val)

    adaptive_plan = {}
    try:
        cfg_path = resolve_junction_config(junction_id, None)
        adaptive_plan = compute_adaptive_plan(
            config_path=cfg_path,
            approach_counts={
                leg: {"car": max(1, cnt), "two_wheeler": max(1, cnt // 2)}
                for leg, cnt in leg_counts.items()
            },
            approach_queues_m={leg: float(min(45, cnt * 2)) for leg, cnt in leg_counts.items()},
            data_source="live_video",
        )
    except Exception:
        adaptive_plan = baseline_plan

    source_phases = (
        adaptive_plan.get("phases")
        if isinstance(adaptive_plan, dict)
        and isinstance(adaptive_plan.get("phases"), list)
        and len(adaptive_plan["phases"]) > 0
        else base_phases
    )

    total_vehicles = max(1, sum(max(0, v) for v in leg_counts.values()))
    ns_share = (max(0, leg_counts.get("North", 0)) + max(0, leg_counts.get("South", 0))) / total_vehicles
    ew_share = (max(0, leg_counts.get("East", 0)) + max(0, leg_counts.get("West", 0))) / total_vehicles

    normalized: List[dict] = []
    live_greens: Dict[str, int] = {}

    if isinstance(source_phases, list) and len(source_phases) > 0:
        for idx, p in enumerate(source_phases):
            pid = str(p.get("phase_id") or f"P{idx + 1}")
            desc = str(p.get("description") or f"Stage {idx + 1}")
            served = list(p.get("served_approaches") or [])
            rep_g = report_greens.get(pid, int(p.get("recommended_green_sec") or p.get("green_sec") or 20))
            base_g = int(p.get("recommended_green_sec") or p.get("green_sec") or rep_g)
            amber = int(p.get("amber_sec") or 3)
            all_red = int(p.get("all_red_sec") or 2)

            demand_factor = 1.0
            if any(leg in served for leg in ("North", "South")) and not any(
                leg in served for leg in ("East", "West")
            ):
                demand_factor = 0.75 + 0.65 * ns_share
            elif any(leg in served for leg in ("East", "West")) and not any(
                leg in served for leg in ("North", "South")
            ):
                demand_factor = 0.75 + 0.65 * ew_share

            adj_green = max(8, min(60, int(round(base_g * demand_factor))))
            live_greens[pid] = adj_green

            normalized.append(
                {
                    "phase_id": pid,
                    "description": desc,
                    "served_approaches": served,
                    "report_green_sec": rep_g,
                    "green_sec": adj_green,
                    "amber_sec": amber,
                    "all_red_sec": all_red,
                }
            )
        return normalized, report_greens, live_greens

    fallback_phases = [
        {
            "phase_id": "P1",
            "description": "North-South Straight & Left",
            "served_approaches": ["North", "South"],
            "report_green_sec": 30,
            "green_sec": max(10, int(round(30 * (0.7 + 0.7 * ns_share)))),
            "amber_sec": 3,
            "all_red_sec": 2,
        },
        {
            "phase_id": "P2",
            "description": "East-West Straight & Left",
            "served_approaches": ["East", "West"],
            "report_green_sec": 30,
            "green_sec": max(10, int(round(30 * (0.7 + 0.7 * ew_share)))),
            "amber_sec": 3,
            "all_red_sec": 2,
        },
        {
            "phase_id": "P3",
            "description": "Protected Right Turns",
            "served_approaches": ["North", "South", "East", "West"],
            "report_green_sec": 15,
            "green_sec": 15,
            "amber_sec": 3,
            "all_red_sec": 2,
        },
    ]
    for fp in fallback_phases:
        report_greens[fp["phase_id"]] = fp["report_green_sec"]
        live_greens[fp["phase_id"]] = fp["green_sec"]
    return fallback_phases, report_greens, live_greens


def _compute_signal_clock(phases: List[dict], elapsed_sec: float) -> dict:
    blocks = []
    for p in phases:
        green = max(1, int(p["green_sec"]))
        amber = max(0, int(p["amber_sec"]))
        all_red = max(0, int(p["all_red_sec"]))
        blocks.append(("GREEN", green, p))
        if amber > 0:
            blocks.append(("AMBER", amber, p))
        if all_red > 0:
            blocks.append(("ALL_RED", all_red, p))

    total_cycle = sum(b[1] for b in blocks) or 60
    pos = elapsed_sec % total_cycle

    acc = 0.0
    chosen_light = "GREEN"
    chosen_remaining = 0
    chosen_phase = phases[0]

    for light_mode, dur, p in blocks:
        if pos < acc + dur:
            chosen_light = light_mode
            chosen_remaining = max(0, int(round((acc + dur) - pos)))
            chosen_phase = p
            break
        acc += dur

    served = set(chosen_phase.get("served_approaches") or [])
    leg_signals: Dict[str, str] = {}
    for leg in LEGS:
        if chosen_light == "ALL_RED":
            leg_signals[leg] = "ALL_RED"
        elif leg in served:
            leg_signals[leg] = "GREEN" if chosen_light == "GREEN" else "AMBER"
        else:
            leg_signals[leg] = "RED"

    return {
        "active_phase_id": chosen_phase["phase_id"],
        "active_phase_desc": chosen_phase["description"],
        "active_light_mode": chosen_light,
        "active_report_green_sec": int(chosen_phase.get("report_green_sec", chosen_phase["green_sec"])),
        "active_live_green_sec": int(chosen_phase["green_sec"]),
        "phase_remaining_sec": chosen_remaining,
        "cycle_sec": total_cycle,
        "leg_signals": leg_signals,
    }


@router.get("/status")
def get_live_status():
    with _lock:
        return dict(_latest_stats, running=_active_flag)


@router.post("/stop")
def stop_live_count():
    global _active_flag
    _stop_event.set()
    with _lock:
        _active_flag = False
        _latest_stats["running"] = False
    return {"status": "stopped"}


@router.get("/four-leg/status")
def get_four_leg_status():
    with _lock:
        return {
            "running": _four_leg_running,
            "junction_id": _four_leg_state["junction_id"],
            "sources": dict(_four_leg_state["sources"]),
            "line_y_by_leg": dict(_four_leg_state["line_y_by_leg"]),
            "leg_counts": dict(_four_leg_state["leg_counts"]),
            "leg_active_tracks": dict(_four_leg_state["leg_active_tracks"]),
            "active_phase_id": _four_leg_state["active_phase_id"],
            "active_phase_desc": _four_leg_state["active_phase_desc"],
            "active_light_mode": _four_leg_state.get("active_light_mode", "GREEN"),
            "active_report_green_sec": _four_leg_state.get("active_report_green_sec", 30),
            "active_live_green_sec": _four_leg_state.get("active_live_green_sec", 30),
            "phase_remaining_sec": _four_leg_state["phase_remaining_sec"],
            "cycle_sec": _four_leg_state["cycle_sec"],
            "report_green_times": dict(_four_leg_state.get("report_green_times", {})),
            "live_green_times": dict(_four_leg_state.get("live_green_times", {})),
            "leg_signals": dict(_four_leg_state["leg_signals"]),
            "phases": list(_four_leg_state["phases"]),
        }


@router.post("/four-leg/stop")
def stop_four_leg():
    global _four_leg_running
    _four_leg_stop_event.set()
    with _lock:
        _four_leg_running = False
        _four_leg_state["running"] = False
    return {"status": "stopped"}


@router.get("/four-leg/stream")
def stream_four_leg(
    junction_id: str = Query(default="ASW-01"),
    north_src: str = Query(default="/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_NORTHSTAND.mp4"),
    south_src: str = Query(default="/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PERINGAVU.mp4"),
    east_src: str = Query(default="/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PATTURAIKKAL.mp4"),
    west_src: str = Query(default="/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_ACADEMY.mp4"),
    north_line_y: float = Query(default=0.60, ge=0.1, le=0.9),
    south_line_y: float = Query(default=0.60, ge=0.1, le=0.9),
    east_line_y: float = Query(default=0.50, ge=0.1, le=0.9),
    west_line_y: float = Query(default=0.50, ge=0.1, le=0.9),
    model_name: str = Query(default="yolov5su.pt"),
    imgsz: int = Query(default=480, ge=320, le=960),
    conf: float = Query(default=0.35, ge=0.05, le=0.95),
):
    global _four_leg_running

    sources_map = {
        "North": north_src,
        "South": south_src,
        "East": east_src,
        "West": west_src,
    }
    line_y_map = {
        "North": north_line_y,
        "South": south_line_y,
        "East": east_line_y,
        "West": west_line_y,
    }

    caps: Dict[str, cv2.VideoCapture] = {}
    for leg, path in sources_map.items():
        cap = cv2.VideoCapture(path)
        if not cap.isOpened():
            for opened in caps.values():
                opened.release()
            raise HTTPException(
                status_code=400,
                detail=f"Could not open {leg} video source: {path}",
            )
        caps[leg] = cap

    _four_leg_stop_event.set()
    time.sleep(0.05)
    _four_leg_stop_event.clear()

    model = _get_model(model_name)
    trackers: Dict[str, sv.ByteTrack] = {leg: sv.ByteTrack() for leg in LEGS}
    line_zones: Dict[str, sv.LineZone] = {}
    seen_sets: Dict[str, set[int]] = {leg: set() for leg in LEGS}

    tile_w, tile_h = 640, 360
    for leg in LEGS:
        line_y_px = int(tile_h * line_y_map[leg])
        line_zones[leg] = sv.LineZone(
            start=sv.Point(0, line_y_px),
            end=sv.Point(tile_w, line_y_px),
            triggering_anchors=[sv.Position.CENTER, sv.Position.BOTTOM_CENTER],
        )

    box_annotator = sv.BoxAnnotator(thickness=2)
    label_annotator = sv.LabelAnnotator()
    line_annotator = sv.LineZoneAnnotator(thickness=2, text_thickness=1, text_scale=0.5)

    initial_counts = {leg: 0 for leg in LEGS}
    phases, report_greens, live_greens = _build_phase_schedule(junction_id, initial_counts)
    start_ts = time.monotonic()
    last_replan_ts = start_ts

    with _lock:
        _four_leg_running = True
        _four_leg_state.update(
            {
                "running": True,
                "junction_id": junction_id,
                "sources": dict(sources_map),
                "line_y_by_leg": dict(line_y_map),
                "leg_counts": dict(initial_counts),
                "leg_active_tracks": {leg: 0 for leg in LEGS},
                "report_green_times": report_greens,
                "live_green_times": live_greens,
                "phases": phases,
            }
        )

    def grid_generator():
        global _four_leg_running
        nonlocal phases, report_greens, live_greens, last_replan_ts
        try:
            while not _four_leg_stop_event.is_set():
                tiles: Dict[str, np.ndarray] = {}
                leg_counts_now: Dict[str, int] = {}
                leg_active_now: Dict[str, int] = {}
                any_frame_read = False

                for leg in LEGS:
                    ok, frame = caps[leg].read()
                    if not ok:
                        caps[leg].set(cv2.CAP_PROP_POS_FRAMES, 0)
                        ok, frame = caps[leg].read()
                    if not ok or frame is None:
                        frame = np.full((tile_h, tile_w, 3), 20, dtype=np.uint8)
                    else:
                        any_frame_read = True
                        frame = cv2.resize(frame, (tile_w, tile_h))

                    results = model(frame, imgsz=imgsz, conf=conf, verbose=False)[0]
                    detections = sv.Detections.from_ultralytics(results)

                    if detections.class_id is not None and len(detections) > 0:
                        mask = [cid in VEHICLE_CLASS_IDS for cid in detections.class_id]
                        detections = detections[mask]

                    detections = trackers[leg].update_with_detections(detections)
                    line_zones[leg].trigger(detections)

                    if detections.tracker_id is not None:
                        for tid in detections.tracker_id:
                            if tid is not None:
                                seen_sets[leg].add(int(tid))

                    labels = []
                    if detections.tracker_id is not None:
                        for idx, tid in enumerate(detections.tracker_id):
                            cls_name = ""
                            if detections.class_id is not None and len(detections.class_id) > idx:
                                cls_name = model.names.get(int(detections.class_id[idx]), "veh")
                            labels.append(f"#{tid} {cls_name}".strip())

                    annotated = frame.copy()
                    annotated = box_annotator.annotate(scene=annotated, detections=detections)
                    if labels:
                        annotated = label_annotator.annotate(
                            scene=annotated, detections=detections, labels=labels
                        )
                    annotated = line_annotator.annotate(annotated, line_counter=line_zones[leg])

                    crossed_count = line_zones[leg].in_count + line_zones[leg].out_count
                    leg_counts_now[leg] = crossed_count
                    leg_active_now[leg] = len(detections)

                    cv2.rectangle(annotated, (8, 8), (365, 56), (15, 23, 42), -1)
                    cv2.putText(
                        annotated,
                        f"{leg} (LineY {line_y_map[leg]:.2f}) | Count: {crossed_count} | Act: {len(detections)}",
                        (14, 28),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.5,
                        (255, 255, 255),
                        1,
                        cv2.LINE_AA,
                    )
                    cv2.putText(
                        annotated,
                        f"Unique IDs: {len(seen_sets[leg])}",
                        (14, 48),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.5,
                        (148, 163, 184),
                        1,
                        cv2.LINE_AA,
                    )
                    tiles[leg] = annotated

                if not any_frame_read:
                    break

                now_mono = time.monotonic()
                if now_mono - last_replan_ts >= 4.0:
                    phases, report_greens, live_greens = _build_phase_schedule(junction_id, leg_counts_now)
                    last_replan_ts = now_mono

                clock = _compute_signal_clock(phases, now_mono - start_ts)

                for leg in LEGS:
                    sig = clock["leg_signals"][leg]
                    is_red = sig in ("RED", "ALL_RED")
                    is_amber = sig == "AMBER"
                    is_green = sig == "GREEN"

                    hx, hy = tile_w - 42, 12
                    cv2.rectangle(tiles[leg], (hx, hy), (hx + 28, hy + 78), (15, 23, 42), -1)
                    cv2.rectangle(tiles[leg], (hx, hy), (hx + 28, hy + 78), (148, 163, 184), 1)

                    cv2.circle(
                        tiles[leg],
                        (hx + 14, hy + 15),
                        8,
                        (68, 68, 239) if is_red else (45, 20, 20),
                        -1,
                    )
                    cv2.circle(
                        tiles[leg],
                        (hx + 14, hy + 39),
                        8,
                        (11, 158, 245) if is_amber else (45, 35, 15),
                        -1,
                    )
                    cv2.circle(
                        tiles[leg],
                        (hx + 14, hy + 63),
                        8,
                        (34, 197, 94) if is_green else (15, 45, 25),
                        -1,
                    )

                    label_bgr = (
                        (34, 197, 94)
                        if is_green
                        else (11, 158, 245)
                        if is_amber
                        else (68, 68, 239)
                    )
                    cv2.putText(
                        tiles[leg],
                        f"{sig} {clock['phase_remaining_sec']}s",
                        (tile_w - 175, 32),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.52,
                        label_bgr,
                        2,
                        cv2.LINE_AA,
                    )

                top_row = cv2.hconcat([tiles["North"], tiles["South"]])
                bottom_row = cv2.hconcat([tiles["East"], tiles["West"]])
                grid = cv2.vconcat([top_row, bottom_row])

                with _lock:
                    _four_leg_state.update(
                        {
                            "running": True,
                            "line_y_by_leg": dict(line_y_map),
                            "leg_counts": leg_counts_now,
                            "leg_active_tracks": leg_active_now,
                            "active_phase_id": clock["active_phase_id"],
                            "active_phase_desc": clock["active_phase_desc"],
                            "active_light_mode": clock["active_light_mode"],
                            "active_report_green_sec": clock["active_report_green_sec"],
                            "active_live_green_sec": clock["active_live_green_sec"],
                            "phase_remaining_sec": clock["phase_remaining_sec"],
                            "cycle_sec": clock["cycle_sec"],
                            "report_green_times": report_greens,
                            "live_green_times": live_greens,
                            "leg_signals": clock["leg_signals"],
                            "phases": phases,
                        }
                    )

                ok_jpg, buf = cv2.imencode(".jpg", grid, [int(cv2.IMWRITE_JPEG_QUALITY), 78])
                if not ok_jpg:
                    continue

                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n"
                )
        finally:
            for cap in caps.values():
                cap.release()
            with _lock:
                _four_leg_running = False
                _four_leg_state["running"] = False

    return StreamingResponse(
        grid_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@router.get("/stream")
def stream_live_count(
    source: str = Query(default="./data/videos/sample.mp4"),
    model_name: str = Query(default="yolov5su.pt"),
    imgsz: int = Query(default=640, ge=320, le=1280),
    conf: float = Query(default=0.35, ge=0.05, le=0.95),
    line_y: float = Query(default=0.60, ge=0.1, le=0.9),
):
    global _active_flag

    _stop_event.set()
    with _lock:
        _active_flag = True
        _latest_stats.update(
            {
                "running": True,
                "source": source,
                "line_crossed_total": 0,
                "in_count": 0,
                "out_count": 0,
                "active_tracks": 0,
                "unique_ids_seen": 0,
            }
        )
    _stop_event.clear()

    src: int | str = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        with _lock:
            _active_flag = False
            _latest_stats["running"] = False
        raise HTTPException(status_code=400, detail=f"Could not open video source: {source}")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 1280
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
    line_y_px = int(height * line_y)

    model = _get_model(model_name)
    tracker = sv.ByteTrack()
    line_zone = sv.LineZone(
        start=sv.Point(0, line_y_px),
        end=sv.Point(width, line_y_px),
        triggering_anchors=[sv.Position.CENTER, sv.Position.BOTTOM_CENTER],
    )

    box_annotator = sv.BoxAnnotator(thickness=2)
    label_annotator = sv.LabelAnnotator()
    line_annotator = sv.LineZoneAnnotator(thickness=2, text_thickness=1, text_scale=0.6)
    seen_ids: set[int] = set()

    def frame_generator():
        global _active_flag
        try:
            while not _stop_event.is_set():
                ok, frame = cap.read()
                if not ok:
                    break

                results = model(frame, imgsz=imgsz, conf=conf, verbose=False)[0]
                detections = sv.Detections.from_ultralytics(results)

                if detections.class_id is not None and len(detections) > 0:
                    mask = [cid in VEHICLE_CLASS_IDS for cid in detections.class_id]
                    detections = detections[mask]

                detections = tracker.update_with_detections(detections)
                line_zone.trigger(detections)

                if detections.tracker_id is not None:
                    for tid in detections.tracker_id:
                        if tid is not None:
                            seen_ids.add(int(tid))

                labels = []
                if detections.tracker_id is not None:
                    for idx, tid in enumerate(detections.tracker_id):
                        cls_name = ""
                        if detections.class_id is not None and len(detections.class_id) > idx:
                            cls_name = model.names.get(int(detections.class_id[idx]), "veh")
                        labels.append(f"#{tid} {cls_name}".strip())

                annotated = frame.copy()
                annotated = box_annotator.annotate(scene=annotated, detections=detections)
                if labels:
                    annotated = label_annotator.annotate(
                        scene=annotated, detections=detections, labels=labels
                    )
                annotated = line_annotator.annotate(annotated, line_counter=line_zone)

                total_crossed = line_zone.in_count + line_zone.out_count
                hud_lines = [
                    f"Crossed: {total_crossed} (In: {line_zone.in_count} | Out: {line_zone.out_count})",
                    f"Active: {len(detections)} | Unique IDs: {len(seen_ids)}",
                ]
                cv2.rectangle(annotated, (12, 12), (480, 68), (18, 18, 24), -1)
                for i, text in enumerate(hud_lines):
                    cv2.putText(
                        annotated,
                        text,
                        (22, 34 + i * 24),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 255),
                        2 if i == 0 else 1,
                        cv2.LINE_AA,
                    )

                with _lock:
                    _latest_stats.update(
                        {
                            "running": True,
                            "line_crossed_total": total_crossed,
                            "in_count": line_zone.in_count,
                            "out_count": line_zone.out_count,
                            "active_tracks": len(detections),
                            "unique_ids_seen": len(seen_ids),
                        }
                    )

                ok_jpg, buf = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                if not ok_jpg:
                    continue

                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n"
                )
        finally:
            cap.release()
            with _lock:
                _active_flag = False
                _latest_stats["running"] = False

    return StreamingResponse(
        frame_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )
