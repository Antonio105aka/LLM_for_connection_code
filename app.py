from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Dict, List

from flask import Flask, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename


BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

FOCUS_METRICS = [
    "并网设备的PQ能力",
    "低压穿越",
    "有功调频",
    "无功调压",
    "故障清除",
    "频率变化率",
    "故障保护",
    "电压电流谐波畸变",
    "闪变",
    "黑启动",
]

knowledge_items: List[Dict[str, str]] = []
notes_store: str = ""

app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")


@app.get("/")
def index() -> str:
    return app.send_static_file("index.html")


@app.post("/api/knowledge/upload")
def upload_knowledge():
    files = request.files.getlist("files")
    if not files:
        return jsonify({"error": "未接收到文件"}), 400

    uploaded = []
    for file in files:
        filename = secure_filename(file.filename)
        if not filename:
            continue
        timestamp = datetime.utcnow().strftime("%Y%m%d%H%M%S%f")
        stored_name = f"{timestamp}_{filename}"
        target = UPLOAD_DIR / stored_name
        file.save(target)
        item = {
            "name": filename,
            "stored_name": stored_name,
            "size": str(target.stat().st_size),
            "uploaded_at": datetime.utcnow().isoformat() + "Z",
        }
        knowledge_items.append(item)
        uploaded.append(item)

    return jsonify({"items": knowledge_items, "uploaded": uploaded})


@app.get("/api/knowledge/list")
def list_knowledge():
    return jsonify({"items": knowledge_items, "notes": notes_store})


@app.post("/api/knowledge/notes")
def save_notes():
    global notes_store
    payload = request.get_json(silent=True) or {}
    notes = payload.get("notes", "").strip()
    if not notes:
        return jsonify({"error": "请输入要点"}), 400
    notes_store = notes
    return jsonify({"notes": notes_store})


@app.get("/api/metrics")
def list_metrics():
    return jsonify({"metrics": FOCUS_METRICS})


@app.post("/api/chat")
def chat():
    payload = request.get_json(silent=True) or {}
    question = payload.get("question", "").strip()
    if not question:
        return jsonify({"error": "请输入问题"}), 400

    response = {
        "answer": "\n".join(
            [
                f"已收到问题：{question}",
                f"已加载 {len(knowledge_items)} 份法规资料。",
                f"当前重点指标：{', '.join(FOCUS_METRICS)}。",
                "你可以在这里接入 DeepSeek / 豆包等模型，并将资料作为检索或提示词上下文。",
            ]
        ),
        "knowledge": knowledge_items,
        "notes": notes_store,
    }
    return jsonify(response)


@app.get("/uploads/<path:filename>")
def get_upload(filename: str):
    return send_from_directory(UPLOAD_DIR, filename)


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=False)
