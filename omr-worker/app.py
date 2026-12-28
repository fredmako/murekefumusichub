from __future__ import annotations

import asyncio
import hmac
import io
import os
import re
import shutil
import tempfile
import zipfile
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from pypdf import PdfReader

app = FastAPI(title="Murekefu Score Recognition Worker", version="0.1.0", docs_url=None, redoc_url=None)

MAX_UPLOAD_BYTES = int(os.getenv("OMR_MAX_UPLOAD_BYTES", str(30 * 1024 * 1024)))
MAX_PAGES = int(os.getenv("OMR_MAX_PAGES", "30"))
PROCESS_TIMEOUT = int(os.getenv("OMR_PROCESS_TIMEOUT_SECONDS", "600"))
TEMP_ROOT = Path(os.getenv("OMR_TEMP_DIR", "/tmp/omr-jobs"))
AUDIVERIS_BIN = os.getenv("AUDIVERIS_BIN", "audiveris")
API_TOKEN = os.getenv("OMR_API_TOKEN", "")
JOB_LIMIT = max(1, int(os.getenv("OMR_MAX_CONCURRENT_JOBS", "1")))
job_semaphore = asyncio.Semaphore(JOB_LIMIT)


@app.on_event("startup")
async def ensure_temp_root() -> None:
    TEMP_ROOT.mkdir(parents=True, exist_ok=True)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "engine": "audiveris", "version": "5.11.0"}


def require_token(provided: str | None) -> None:
    if not API_TOKEN:
        raise HTTPException(status_code=503, detail="OMR worker is not configured")
    if not provided or not hmac.compare_digest(provided, API_TOKEN):
        raise HTTPException(status_code=401, detail="Invalid worker token")


def validate_mxl(path: Path) -> None:
    if not path.is_file() or path.stat().st_size == 0:
        raise HTTPException(status_code=422, detail="Recognition completed without a MusicXML export")
    try:
        with zipfile.ZipFile(path) as archive:
            names = set(archive.namelist())
            if "META-INF/container.xml" not in names:
                raise ValueError("Missing MusicXML container")
            container = archive.read("META-INF/container.xml").decode("utf-8", errors="replace")
            if "rootfile" not in container:
                raise ValueError("Invalid MusicXML container")
            rootfiles = [name for name in names if name.lower().endswith((".xml", ".musicxml")) and name != "META-INF/container.xml"]
            if not rootfiles:
                raise ValueError("No score XML found")
    except (zipfile.BadZipFile, OSError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="Audiveris produced an invalid MusicXML file") from exc


def musicxml_to_midi(mxl_path: Path, midi_path: Path) -> None:
    from music21 import converter

    score = converter.parse(str(mxl_path))
    score.write("midi", fp=str(midi_path))
    if not midi_path.is_file() or midi_path.stat().st_size < 14:
        raise ValueError("MusicXML did not produce a valid MIDI file")
    with midi_path.open("rb") as midi_file:
        if midi_file.read(4) != b"MThd":
            raise ValueError("MusicXML did not produce a valid MIDI file")


@app.post("/v1/recognize")
async def recognize_pdf(
    file: Annotated[UploadFile, File(description="PDF sheet music to convert to compressed MusicXML")],
    x_omr_token: Annotated[str | None, Header()] = None,
):
    require_token(x_omr_token)

    filename = Path(file.filename or "score.pdf").name
    if Path(filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=415, detail="Only PDF sheet music is supported")

    payload = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="PDF exceeds the configured upload limit")
    if not payload.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="Uploaded file is not a valid PDF")

    try:
        page_count = len(PdfReader(io.BytesIO(payload)).pages)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="PDF is damaged or cannot be read") from exc
    if page_count < 1 or page_count > MAX_PAGES:
        raise HTTPException(status_code=422, detail=f"PDF must contain between 1 and {MAX_PAGES} pages")

    async with job_semaphore:
        job_dir = Path(tempfile.mkdtemp(prefix="score-", dir=TEMP_ROOT))
        try:
            input_path = job_dir / "source.pdf"
            output_dir = job_dir / "output"
            output_dir.mkdir()
            input_path.write_bytes(payload)

            command = [AUDIVERIS_BIN, "-batch", "-export", "-output", str(output_dir), "--", str(input_path)]
            try:
                process = await asyncio.create_subprocess_exec(
                    *command,
                    cwd=str(job_dir),
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                )
                stdout, _ = await asyncio.wait_for(process.communicate(), timeout=PROCESS_TIMEOUT)
            except asyncio.TimeoutError as exc:
                if "process" in locals():
                    process.kill()
                    await process.wait()
                raise HTTPException(status_code=504, detail="Score recognition timed out") from exc
            except FileNotFoundError as exc:
                raise HTTPException(status_code=503, detail="Audiveris executable is unavailable") from exc

            if process.returncode != 0:
                log = (stdout or b"").decode("utf-8", errors="replace")[-2000:]
                raise HTTPException(status_code=422, detail={"message": "Audiveris could not transcribe this score", "diagnostic": log})

            candidates = list(output_dir.rglob("*.mxl")) or list(job_dir.rglob("*.mxl"))
            if not candidates:
                raise HTTPException(status_code=422, detail="No MusicXML export was produced")
            mxl_path = max(candidates, key=lambda item: item.stat().st_size)
            validate_mxl(mxl_path)

            safe_name = re.sub(r"[^A-Za-z0-9._-]+", "-", Path(filename).stem).strip("-") or "score"
            response_path = job_dir / f"{safe_name}.mxl"
            shutil.copyfile(mxl_path, response_path)
            return FileResponse(
                response_path,
                media_type="application/vnd.recordare.musicxml",
                filename=f"{safe_name}.mxl",
                headers={"X-OMR-Page-Count": str(page_count), "X-OMR-Engine": "Audiveris 5.11.0"},
                background=BackgroundTask(shutil.rmtree, job_dir, ignore_errors=True),
            )
        except HTTPException:
            shutil.rmtree(job_dir, ignore_errors=True)
            raise
        except Exception as exc:
            shutil.rmtree(job_dir, ignore_errors=True)
            raise HTTPException(status_code=500, detail="Unexpected score recognition error") from exc


@app.post("/v1/musicxml-to-midi")
async def convert_musicxml_to_midi(
    file: Annotated[UploadFile, File(description="Compressed MusicXML score to render as MIDI")],
    x_omr_token: Annotated[str | None, Header()] = None,
):
    require_token(x_omr_token)

    filename = Path(file.filename or "score.mxl").name
    if Path(filename).suffix.lower() != ".mxl":
        raise HTTPException(status_code=415, detail="Only compressed MusicXML (.mxl) scores are supported")

    payload = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="MusicXML exceeds the configured upload limit")

    async with job_semaphore:
        job_dir = Path(tempfile.mkdtemp(prefix="midi-", dir=TEMP_ROOT))
        try:
            input_path = job_dir / "score.mxl"
            midi_path = job_dir / "preview.mid"
            input_path.write_bytes(payload)
            validate_mxl(input_path)
            await asyncio.to_thread(musicxml_to_midi, input_path, midi_path)
            return FileResponse(
                midi_path,
                media_type="audio/midi",
                filename="preview.mid",
                background=BackgroundTask(shutil.rmtree, job_dir, ignore_errors=True),
            )
        except HTTPException:
            shutil.rmtree(job_dir, ignore_errors=True)
            raise
        except Exception as exc:
            shutil.rmtree(job_dir, ignore_errors=True)
            raise HTTPException(status_code=422, detail="MusicXML could not be rendered as MIDI") from exc
