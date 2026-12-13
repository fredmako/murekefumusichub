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
    parts = [
        ("P1", "Soprano", "C", "5"),
        ("P2", "Alto", "A", "4"),
        ("P3", "Tenor", "E", "4"),
        ("P4", "Bass", "C", "3"),
    ]
    part_list = "".join(
        f'<score-part id="{part_id}"><part-name>{name}</part-name></score-part>'
        for part_id, name, _, _ in parts
    )
    score_parts = "".join(
        f'<part id="{part_id}"><measure number="1"><attributes><divisions>1</divisions>'
        '<time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
        f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch>'
        '<duration>1</duration><type>quarter</type></note></measure></part>'
        for part_id, _, step, octave in parts
    )
    score_xml = (
        '<?xml version="1.0"?><score-partwise version="3.1">'
        f"<part-list>{part_list}</part-list>{score_parts}</score-partwise>"
    )
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>',
        )
        archive.writestr("score.xml", score_xml)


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


def test_musicxml_to_midi_returns_valid_midi(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    monkeypatch.setattr(worker, "MAX_UPLOAD_BYTES", 8192)
    mxl_path = tmp_path / "input.mxl"
    make_mxl(mxl_path)
    response = c.post(
        "/v1/musicxml-to-midi",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("score.mxl", mxl_path.read_bytes(), "application/vnd.recordare.musicxml")},
    )

    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/midi"
    assert response.content.startswith(b"MThd")
    midi_path = tmp_path / "preview.mid"
    midi_path.write_bytes(response.content)
    from music21 import converter

    midi_score = converter.parse(str(midi_path))
    assert [
        note.pitch.nameWithOctave
        for part in midi_score.parts
        for note in part.recurse().notes
    ] == ["C5", "A4", "E4", "C3"]


def test_musicxml_to_midi_rejects_non_mxl(monkeypatch, tmp_path):
    c = client(monkeypatch, tmp_path)
    response = c.post(
        "/v1/musicxml-to-midi",
        headers={"X-OMR-Token": "test-secret"},
        files={"file": ("score.pdf", b"%PDF-1.7", "application/pdf")},
    )

    assert response.status_code == 415
