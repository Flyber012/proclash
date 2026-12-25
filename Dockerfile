FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000 \
    PROCLASH_ISO_URL=

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY tools ./tools
COPY web ./web
COPY Arquivos ./Arquivos

# A ISO (~1,5 GB) fica no Cloudflare R2 e e lida sob demanda via byte ranges.
# Defina PROCLASH_ISO_URL = URL publica do objeto no Render (nao baixar no build nem no boot).
RUN mkdir -p /app/data /app/web/assets/players/.miss

EXPOSE 10000

CMD ["python", "tools/serve.py"]
