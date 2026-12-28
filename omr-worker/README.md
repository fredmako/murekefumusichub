# Murekefu PDF score recognition worker

This isolated worker converts uploaded PDF sheet music into compressed MusicXML (.mxl) using Audiveris. It is separate from the main web/API process because optical music recognition is CPU- and memory-intensive.

## Current scope

- Accepts PDF scores only.
- Enforces a 30 MB upload limit and a 30-page limit by default.
- Requires a shared secret in the X-OMR-Token header.
- Runs Audiveris in headless batch mode.
- Returns a validated compressed MusicXML file.
- Renders reviewed MusicXML to MIDI for combined-part browser previews.
- Limits concurrent recognition jobs (one by default).
- Keeps temporary processing files outside the application repository.

Recognition is not guaranteed to be error-free. The MusicXML output must be reviewed against the source PDF before it is used to generate a public preview.

## Build and run

Use Docker on a Linux x86_64 host with at least 4 GB RAM (8 GB recommended for larger scores).

```bash
docker build -t murekefu-omr-worker ./omr-worker
docker run --rm -p 8080:8080 -e OMR_API_TOKEN="replace-with-a-long-random-secret" murekefu-omr-worker
```

The image installs the official Audiveris 5.11.0 Ubuntu 22.04 x86_64 release package.

## API

### Health

GET /health returns a readiness response without exposing configuration secrets.

### Recognize PDF

POST /v1/recognize

- Header: X-OMR-Token: <shared-secret>
- Content type: multipart/form-data
- File field: file
- Accepted extension: .pdf
- Success: compressed MusicXML file (.mxl)
- Response headers: X-OMR-Page-Count and X-OMR-Engine

Example:

```bash
curl -fS -X POST http://localhost:8080/v1/recognize -H "X-OMR-Token: $OMR_API_TOKEN" -F "file=@Nakubaliana.pdf" -o Nakubaliana.mxl
```

### Render MusicXML as MIDI

POST /v1/musicxml-to-midi

- Header: X-OMR-Token: <shared-secret>
- Content type: multipart/form-data
- File field: file (.mxl)
- Success: Standard MIDI file containing the score's parts together

The application only makes this MIDI available after the composer approves the recognized notation.

## Configuration

| Variable | Default | Purpose |
|---|---:|---|
| OMR_API_TOKEN | unset | Required shared secret |
| AUDIVERIS_BIN | /opt/audiveris/bin/Audiveris | Audiveris executable |
| OMR_MAX_UPLOAD_BYTES | 31457280 | Maximum PDF size |
| OMR_MAX_PAGES | 30 | Maximum PDF pages |
| OMR_PROCESS_TIMEOUT_SECONDS | 600 | Per-score timeout |
| OMR_MAX_CONCURRENT_JOBS | 1 | Concurrent recognition limit |
| OMR_TEMP_DIR | /tmp/omr-jobs | Temporary working directory |

## Nakubaliana pilot

Use the supplied 14-page SATB score as the first manual acceptance fixture. Check the exported MusicXML for separate solo, soprano, alto, tenor and bass parts; opening tempo and meter; note/rest timing; ties; lyrics; and repeat/ending structure. Do not mark the composition playable until the recognized output has been checked against the PDF.

## Deployment and security notes

- Keep this worker on a private network; do not expose it directly to the public internet.
- Store the token in backend secrets only. Never put it in Vite/client environment variables.
- Configure an ingress request-size limit consistent with the 30 MB application limit.
- Monitor memory and CPU. OMR processing is not suitable for a serverless request lifecycle.
- Temporary score files are removed after the response has been streamed to the caller, including successful responses.
- Audiveris is distributed under AGPL-3.0. Review license and distribution obligations before shipping a hosted or bundled deployment.
