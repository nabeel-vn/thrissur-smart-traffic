import argparse
import cv2
import supervision as sv
from ultralytics import YOLO

VEHICLE_CLASS_IDS = [2, 3, 5, 7]


def main() -> None:
    parser = argparse.ArgumentParser(description="Live vehicle counter using YOLO + ByteTrack")
    parser.add_argument("--source", default="sample.mp4", help="Path to .mp4 video or camera index like 0")
    parser.add_argument("--model", default="yolov5su.pt", help="YOLO weights path (e.g., yolov5su.pt or yolov8n.pt)")
    parser.add_argument("--imgsz", type=int, default=640, help="Inference image size")
    parser.add_argument("--conf", type=float, default=0.35, help="Confidence threshold")
    parser.add_argument("--line-y", type=float, default=0.62, help="Horizontal counting line height (0.0 to 1.0)")
    args = parser.parse_args()

    src = int(args.source) if args.source.isdigit() else args.source
    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video source: {args.source}")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    line_y_px = int(height * args.line_y)

    model = YOLO(args.model)
    tracker = sv.ByteTrack()
    line_zone = sv.LineZone(
        start=sv.Point(0, line_y_px),
        end=sv.Point(width, line_y_px),
    )

    box_annotator = sv.BoxAnnotator(thickness=2)
    label_annotator = sv.LabelAnnotator()
    line_annotator = sv.LineZoneAnnotator(thickness=2, text_thickness=1, text_scale=0.6)

    seen_track_ids = set()

    while True:
        ok, frame = cap.read()
        if not ok:
            break

        results = model(frame, imgsz=args.imgsz, conf=args.conf, verbose=False)[0]
        detections = sv.Detections.from_ultralytics(results)

        if detections.class_id is not None and len(detections) > 0:
            mask = [cid in VEHICLE_CLASS_IDS for cid in detections.class_id]
            detections = detections[mask]

        detections = tracker.update_with_detections(detections)
        line_zone.trigger(detections)

        if detections.tracker_id is not None:
            for tid in detections.tracker_id:
                if tid is not None:
                    seen_track_ids.add(int(tid))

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
            annotated = label_annotator.annotate(scene=annotated, detections=detections, labels=labels)
        annotated = line_annotator.annotate(annotated, line_counter=line_zone)

        total_crossed = line_zone.in_count + line_zone.out_count
        hud_lines = [
            f"Line Crossed Total: {total_crossed} (In: {line_zone.in_count} | Out: {line_zone.out_count})",
            f"Active Tracks: {len(detections)} | Unique IDs Seen: {len(seen_track_ids)}",
            "Press 'q' to stop",
        ]
        cv2.rectangle(annotated, (12, 12), (540, 92), (18, 18, 24), -1)
        for i, text in enumerate(hud_lines):
            cv2.putText(
                annotated,
                text,
                (22, 36 + i * 24),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 255),
                2 if i == 0 else 1,
                cv2.LINE_AA,
            )

        cv2.imshow("Thrissur Smart Traffic — Live YOLO Count", annotated)
        if (cv2.waitKey(1) & 0xFF) == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
