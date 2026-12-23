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
# (os ARGs viram variaveis de ambiente do RUN; nao escrever $GH_TOKEN aqui para nao vazar no log)
RUN python tools/fetch_iso.py --build

RUN mkdir -p /app/data /app/web/assets/players/.miss

EXPOSE 10000

# Se a ISO nao veio no build, baixa ao iniciar; depois sobe o servidor.
CMD ["sh", "-c", "python tools/fetch_iso.py && python tools/serve.py"]
