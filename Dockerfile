FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000 \
    PROCLASH_ISO_URL="" \
    PROCLASH_PSP_ISO_URL="https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp.iso" \
    PROCLASH_PSP_DATA_URL="https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp-data.zip"

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY tools ./tools
COPY web ./web
COPY Arquivos ./Arquivos

# A ISO e os dados PSP ficam no Cloudflare R2; o emulador os busca quando inicia.
# As variaveis PSP abaixo apontam para os objetos publicados do Bomba Patch PSP.
RUN mkdir -p /app/data /app/web/assets/players/.miss

EXPOSE 10000

CMD ["python", "tools/serve.py"]
