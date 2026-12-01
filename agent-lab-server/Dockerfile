# syntax=docker/dockerfile:1
FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HF_HOME=/models/huggingface

WORKDIR /app

# Cài dependencies trước khi copy code (tận dụng cache layer khi code thay đổi).
# torch cài từ index CPU của PyTorch TRƯỚC requirements.txt — để pip tự cài từ PyPI
# trên Linux sẽ kéo bản CUDA (vài GB không cần).
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install -r requirements.txt

COPY . .

EXPOSE 8100

# Model embedding tải về HF_HOME lần đầu dùng (volume giữ lại giữa các lần chạy).
CMD ["uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8100"]
