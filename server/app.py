"""Приёмник баг-репортов от расширения Bug Report Collector.

Запуск: uvicorn app:app --port 8765
Отчёты складываются в папку ../reports/
"""

import base64
import re
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Bug Report Receiver")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)

REPORTS_DIR = Path(__file__).resolve().parent.parent / "reports"
REPORTS_DIR.mkdir(exist_ok=True)


class BugReport(BaseModel):
    report: str
    screenshot: str | None = None  # data:image/png;base64,...


def slugify(text: str, limit: int = 40) -> str:
    """Безопасное имя папки из заголовка страницы."""
    slug = re.sub(r"[^\w\- ]", "", text.lower()).strip().replace(" ", "-")
    return slug[:limit] or "report"


@app.post("/report")
def receive(report: BugReport):
    now = datetime.now().strftime("%Y%m%d_%H%M%S")
    folder = REPORTS_DIR / f"{now}_{slugify(report.report.splitlines()[1])}"
    folder.mkdir(exist_ok=True)

    (folder / "report.md").write_text(report.report, encoding="utf-8")

    screenshot_note = "скриншот не приложен"
    if report.screenshot:
        b64 = report.screenshot.split(",", 1)[-1]
        (folder / "screenshot.png").write_bytes(base64.b64decode(b64))
        screenshot_note = "screenshot.png"

    return {"status": "ok", "folder": folder.name, "files": ["report.md", screenshot_note]}
