FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000 \
    PROCLASH_ISO_URL="" \
    PROCLASH_PSP_ISO_URL=""

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY tools ./tools
COPY web ./web
COPY Arquivos ./Arquivos

# As ISOs ficam no Cloudflare R2 e sao lidas sob demanda via byte ranges.
# Configure PROCLASH_ISO_URL (PS2) e PROCLASH_PSP_ISO_URL (PSP) no Render.
RUN mkdir -p /app/data /app/web/assets/players/.miss

EXPOSE 10000

CMD ["python", "tools/serve.py"]
