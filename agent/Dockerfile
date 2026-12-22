# Pipecat agent container (Cloud Run). One process holds one WebSocket per
# visitor and runs VAD and turn detection on CPU; speech, lip sync and the
# LLM are remote services.
FROM python:3.13-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY *.py ./

# Cloud Run sets PORT. Bind 0.0.0.0 so traffic from outside the container
# reaches the server.
CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080} --ws-ping-interval 20 --ws-ping-timeout 20"]
