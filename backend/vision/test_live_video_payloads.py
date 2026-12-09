import json
import urllib.request

from backend.vision.bytetrack_mapper import (
    ApproachTrackAggregator,
    build_recommend_payload,
    build_simulation_compare_payload,
)

# Simulated line-crossing events emitted by YOLOv5 + ByteTrack over a 15-min window
line_crossing_events = [
    ("North", 101, "motorcycle"),
    ("North", 101, "motorcycle"),  # duplicate track_id -> ignored
    ("North", 102, "auto"),
    ("North", 103, "car"),
    ("North", 104, "bus"),
    ("North", 105, "lorry"),
    ("South", 201, "bike"),
    ("South", 202, "car"),
    ("South", 203, "bus"),
    ("East", 301, "auto"),
    ("East", 302, "car"),
    ("West", 401, "motorcycle"),
    ("West", 402, "car"),
]

aggregator = ApproachTrackAggregator(["North", "South", "East", "West"])
for approach_id, track_id, cls_name in line_crossing_events:
    aggregator.register_crossing(approach_id, track_id, cls_name)

approach_counts = aggregator.to_approach_counts()
approach_queues_m = {
    "North": 48.0,
    "South": 36.0,
    "East": 10.0,
    "West": 8.0,
}

recommend_body = build_recommend_payload(
    junction_id="ASW-01",
    config_path="junction_configs/aswini.json",
    approach_counts=approach_counts,
    approach_queues_m=approach_queues_m,
    data_source="live_video",
)

compare_body = build_simulation_compare_payload(
    junction_id="ASW-01",
    config_path="junction_configs/aswini.json",
    approach_counts=approach_counts,
    approach_queues_m=approach_queues_m,
    observation_window_min=15,
    horizon_min=15,
    data_source="live_video",
)


def post_json(url: str, body: dict) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


rec_out = post_json("http://127.0.0.1:8000/api/signal/recommend", recommend_body)
sim_out = post_json("http://127.0.0.1:8000/api/simulation/compare", compare_body)

print("Recommend data_source:", rec_out.get("data_source"), "| cycle_sec:", rec_out.get("computed_cycle_sec"))
print("Compare data_source:", sim_out.get("data_source"), "| comparison:", sim_out.get("comparison"))
