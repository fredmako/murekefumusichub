from __future__ import annotations

import io
import sys
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app as worker


def make_mxl(path: Path) -> None:
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>',
        )
        archive.writestr("score.xml", "<score-partwise version='3.1'><part-list/></score-partwise>")


def client(monkeypatch, tmp_path):
    monkeypatch.setattr(worker, "API_TOKEN", "test-secret")
    monkeypatch.setattr(worker, "TEMP_ROOT", tmp_path)
    monkeypatch.setattr(worker, "MAX_UPLOAD_BYTES", 1024)
    monkeypatch.setattr(worker, "MAX_PAGES", 3)
    return TestClient(worker.app)


def test_health_does_not_require_token(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    response = c.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_recognition_rejects_missing_token(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    response = c.post("/v1/recognize", files={"file": ("score.pdf", b"%PDF-1.7", "application/pdf")})
    assert response.status_code == 401


def test_recognition_rejects_non_pdf(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    response = c.post(
        "/v1/recognize",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("score.txt", b"not a pdf", "text/plain")},
    )
    assert response.status_code == 415


def test_recognition_rejects_upload_over_limit(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    response = c.post(
        "/v1/recognize",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("score.pdf", b"%PDF-" + b"x" * 1024, "application/pdf")},
    )
    assert response.status_code == 413


def test_recognition_rejects_excessive_page_count(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    monkeypatch.setattr(worker, "PdfReader", lambda _data: SimpleNamespace(pages=[1, 2, 3, 4]))
    response = c.post(
        "/v1/recognize",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("score.pdf", b"%PDF-1.7", "application/pdf")},
    )
    assert response.status_code == 422


def test_recognition_returns_validated_musicxml(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    monkeypatch.setattr(worker, "PdfReader", lambda _data: SimpleNamespace(pages=[1, 2]))

    async def fake_create_subprocess_exec(*args, **kwargs):
        output_dir = Path(args[args.index("-output") + 1])
        make_mxl(output_dir / "score.mxl")
        return SimpleNamespace(returncode=0, communicate=AsyncMock(return_value=(b"recognition complete", None)))

    monkeypatch.setattr(worker.asyncio, "create_subprocess_exec", fake_create_subprocess_exec)
    response = c.post(
        "/v1/recognize",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("Nakubaliana.pdf", b"%PDF-1.7", "application/pdf")},
    )

    assert response.status_code == 200
    assert response.headers["x-omr-page-count"] == "2"
    assert response.headers["x-omr-engine"] == "Audiveris 5.11.0"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert "score.xml" in archive.namelist()
