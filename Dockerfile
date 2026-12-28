# Initial GPU-enabled development image for PhotoAlbum-organizer.
# Requires an NVIDIA GPU, compatible host driver, and NVIDIA Container Toolkit.
FROM nvidia/cuda:12.1.0-devel-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    CUDAHOSTCXX=/usr/bin/g++ \
    DLIB_USE_CUDA=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-dev \
    build-essential \
    cmake \
    libopenblas-dev \
    liblapack-dev \
    libx11-6 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    libwebp-dev \
    libavif-dev \
    libheif-dev \
    libjpeg-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install application dependencies from the existing backend requirements file.
COPY backend/requirements.txt /app/requirements.txt
RUN python3 -m pip install --no-cache-dir --upgrade pip setuptools wheel && \
    python3 -m pip install --no-cache-dir -r /app/requirements.txt && \
    python3 -m pip install --no-cache-dir cmake tomli && \
    python3 -m pip install --no-cache-dir --verbose --no-binary=:all: --force-reinstall dlib==19.24.2

# Application source and frontend assets.
COPY backend/ /app/backend/
COPY frontend/index.html /app/backend/templates/index.html
COPY frontend/app.js /app/backend/static/app.js
COPY frontend/styles.css /app/backend/static/styles.css

WORKDIR /app/backend
EXPOSE 5000

# Development entry point. Verify the backend's actual startup configuration
# and CUDA/dlib build before treating this image as production-ready.
CMD ["python3", "app.py"]
