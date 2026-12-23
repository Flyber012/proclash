FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY tools ./tools
COPY web ./web
COPY Arquivos ./Arquivos

# Baixa a ISO do Release do GitHub durante o build (Render repassa as variaveis de ambiente como build args).
ARG GH_REPO=""
ARG GH_TOKEN=""
ARG GH_TAG="iso"
ARG ISO_ASSET="bomba6.iso"
ARG ISO_URL=""
RUN if [ -n "$GH_REPO" ] || [ -n "$ISO_URL" ]; then \
      GH_REPO="$GH_REPO" GH_TOKEN="$GH_TOKEN" GH_TAG="$GH_TAG" ISO_ASSET="$ISO_ASSET" ISO_URL="$ISO_URL" python tools/fetch_iso.py; \
    else echo "Sem GH_REPO/ISO_URL no build: a ISO sera baixada ao iniciar."; fi

RUN mkdir -p /app/data /app/web/assets/players/.miss

EXPOSE 10000

# Se a ISO nao veio no build, baixa ao iniciar; depois sobe o servidor.
CMD ["sh", "-c", "python tools/fetch_iso.py && python tools/serve.py"]
