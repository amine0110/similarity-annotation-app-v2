"""Similarity annotation webapp — reads JSON tasks from a folder and saves annotations back."""

import json
import os
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

app = Flask(__name__, static_folder="static", static_url_path="")

DATA_DIR = os.environ.get("DATA_DIR", str(Path(__file__).parent / "sample_data"))


def _data_path() -> Path:
    return Path(DATA_DIR).resolve()


def _list_json_files() -> list[Path]:
    folder = _data_path()
    if not folder.is_dir():
        return []
    return sorted(folder.glob("*.json"), key=lambda p: p.name.lower())


def _load_task(filename: str) -> dict:
    path = _data_path() / filename
    if not path.is_file() or path.suffix.lower() != ".json":
        raise FileNotFoundError(filename)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _save_task(filename: str, data: dict) -> None:
    path = _data_path() / filename
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def _task_summary(filename: str) -> dict:
    data = _load_task(filename)
    annotated = "annotation" in data and isinstance(data["annotation"], dict)
    return {
        "filename": filename,
        "id": data.get("id", filename),
        "annotated": annotated,
        "display_mode": data.get("annotation", {}).get("display_mode") if annotated else None,
    }


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/config")
def get_config():
    folder = _data_path()
    return jsonify(
        {
            "data_dir": str(folder),
            "exists": folder.is_dir(),
            "task_count": len(_list_json_files()),
        }
    )


@app.post("/api/config")
def set_config():
    body = request.get_json(silent=True) or {}
    path = body.get("data_dir", "").strip()
    if not path:
        return jsonify({"error": "data_dir is required"}), 400
    resolved = Path(path).resolve()
    if not resolved.is_dir():
        return jsonify({"error": f"Not a directory: {resolved}"}), 400
    global DATA_DIR
    DATA_DIR = str(resolved)
    return jsonify({"data_dir": str(resolved), "task_count": len(_list_json_files())})


@app.get("/api/tasks")
def list_tasks():
    folder = _data_path()
    if not folder.is_dir():
        return jsonify({"error": f"Data folder not found: {folder}", "tasks": []}), 404
    tasks = [_task_summary(p.name) for p in _list_json_files()]
    done = sum(1 for t in tasks if t["annotated"])
    return jsonify({"tasks": tasks, "total": len(tasks), "done": done})


@app.get("/api/tasks/<filename>")
def get_task(filename: str):
    try:
        data = _load_task(filename)
    except FileNotFoundError:
        return jsonify({"error": "Task not found"}), 404
    except json.JSONDecodeError as exc:
        return jsonify({"error": f"Invalid JSON: {exc}"}), 400
    return jsonify(data)


@app.put("/api/tasks/<filename>")
def save_annotation(filename: str):
    body = request.get_json(silent=True) or {}
    display_mode = body.get("display_mode")
    scores = body.get("scores")
    annotator = body.get("annotator", "")

    if display_mode not in ("title", "text", "summary"):
        return jsonify({"error": "display_mode must be title, text, or summary"}), 400
    if not isinstance(scores, dict):
        return jsonify({"error": "scores must be an object mapping candidate id to float"}), 400

    try:
        data = _load_task(filename)
    except FileNotFoundError:
        return jsonify({"error": "Task not found"}), 404
    except json.JSONDecodeError as exc:
        return jsonify({"error": f"Invalid JSON: {exc}"}), 400

    candidate_ids = {c["id"] for c in data.get("candidates", []) if "id" in c}
    if set(scores.keys()) != candidate_ids:
        return jsonify({"error": f"scores must include exactly these candidate ids: {sorted(candidate_ids)}"}), 400

    parsed_scores = {}
    for cid, raw in scores.items():
        try:
            value = round(float(raw), 1)
        except (TypeError, ValueError):
            return jsonify({"error": f"Invalid score for {cid}"}), 400
        if value < 0 or value > 1 or abs(value * 10 - round(value * 10)) > 1e-9:
            return jsonify({"error": f"Score for {cid} must be between 0 and 1 in steps of 0.1"}), 400
        parsed_scores[cid] = value

    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    existing = data.get("annotation", {})
    data["annotation"] = {
        "display_mode": display_mode,
        "scores": parsed_scores,
        "annotator": annotator or existing.get("annotator", ""),
        "created_at": existing.get("created_at", now),
        "updated_at": now,
    }

    try:
        _save_task(filename, data)
    except OSError as exc:
        return jsonify({"error": f"Failed to write file: {exc}"}), 500

    return jsonify({"ok": True, "annotation": data["annotation"]})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print(f"Data folder: {_data_path()}")
    app.run(host="127.0.0.1", port=port, debug=True)
