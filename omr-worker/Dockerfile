FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl python3 python3-pip libgtk-3-0 \
    && rm -rf /var/lib/apt/lists/*

ARG AUDIVERIS_VERSION=5.11.0
RUN curl -fsSL "https://github.com/Audiveris/audiveris/releases/download/$AUDIVERIS_VERSION/Audiveris-$AUDIVERIS_VERSION-ubuntu22.04-x86_64.deb" -o /tmp/audiveris.deb \
    && mkdir -p /usr/share/desktop-directories /usr/share/applications /usr/share/mime/packages \
    && apt-get update \
    && apt-get install -y --no-install-recommends /tmp/audiveris.deb \
    && test -x /opt/audiveris/bin/Audiveris \
    && /opt/audiveris/bin/Audiveris -version \
    && rm -f /tmp/audiveris.deb \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip3 install --no-cache-dir -r requirements.txt

COPY app.py .
RUN useradd --system --uid 10001 --create-home omr \
    && mkdir -p /tmp/omr-jobs \
    && chown -R omr:omr /app /tmp/omr-jobs

USER omr
ENV AUDIVERIS_BIN=/opt/audiveris/bin/Audiveris \
    OMR_TEMP_DIR=/tmp/omr-jobs \
    OMR_MAX_UPLOAD_BYTES=31457280 \
    OMR_MAX_PAGES=30 \
    OMR_PROCESS_TIMEOUT_SECONDS=600 \
    OMR_MAX_CONCURRENT_JOBS=1

EXPOSE 8080
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080"]
