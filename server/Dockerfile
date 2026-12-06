# syntax=docker/dockerfile:1.7
# copisteria necesita Python >= 3.12.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_DEFAULT_TIMEOUT=120

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ffmpeg \
        libglib2.0-0 \
        libgl1 \
        libsm6 \
        libsndfile1 \
        libxext6 \
        libxrender1 \
        build-essential \
        libcairo2 \
        fontconfig \
        fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# Índice de PyTorch: cu126 (GPU NVIDIA, también funciona en CPU) o cpu (imagen ~5 GB más ligera).
ARG TORCH_INDEX=cu126

COPY requirements.txt ./
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --upgrade pip \
    && pip install --index-url https://download.pytorch.org/whl/${TORCH_INDEX} torch torchvision \
    && pip install --prefer-binary -r requirements.txt

# Exportación a PDF (services/score_export.py): Verovio escribe algunos textos
# (la figura de las indicaciones de tempo) con su fuente musical Leipzig, que solo
# trae incrustada en CSS. Se instala en el sistema para que Cairo la encuentre.
RUN python - <<'PY' && fc-cache -f
import base64, os, re, verovio
css = open(os.path.join(os.path.dirname(verovio.__file__), "data", "Leipzig.css"), encoding="utf-8").read()
os.makedirs("/usr/local/share/fonts", exist_ok=True)
with open("/usr/local/share/fonts/Leipzig.woff2", "wb") as font:
    font.write(base64.b64decode(re.search(r"base64,([A-Za-z0-9+/=]+)", css).group(1)))
PY

# Motor copisteria (Apache-2.0), fijado a una versión probada. Se instala con la
# estructura del repo (lee archivos de su carpeta models/) fuera de /app, que en
# desarrollo se sustituye por el código montado. Los pesos (~120 MB) se descargan
# de Hugging Face al construir la imagen.
ARG COPISTERIA_REF=2be4a9d88c15fd6b36fe7c97e0fa816f08804570
RUN --mount=type=cache,target=/root/.cache/pip     python -c "import io, tarfile, urllib.request; tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen('https://github.com/kobimusic/copisteria/archive/${COPISTERIA_REF}.tar.gz').read())).extractall('/opt')"     && mv /opt/copisteria-${COPISTERIA_REF} /opt/copisteria     && pip install -e /opt/copisteria     && python -c "from huggingface_hub import snapshot_download as d; [d(r, allow_patterns=['*.pt'], local_dir='/opt/copisteria/models') for r in ('kobimusic/copista-2m', 'kobimusic/copista-28m')]"     && find /opt/copisteria/models -name '*.pt' -exec ls -la {} +

COPY . .

EXPOSE 5000

CMD ["gunicorn", "-b", "0.0.0.0:5000", "server:app", "--workers", "1", "--threads", "4", "--timeout", "180", "--access-logfile", "-", "--error-logfile", "-", "--log-level", "info"]
