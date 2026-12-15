FROM python:3.13-slim

WORKDIR /app

# Copiar y instalar dependencias
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt

# Copiar código de la aplicación
COPY ./app ./app

RUN useradd --system --create-home --uid 10001 app
USER app

# Exponer puerto del servicio
EXPOSE 8080

# Healthcheck para monitoreo
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen(f\"http://localhost:{os.getenv('PORT', '8080')}/health\").read()" || exit 1

# Comando de inicio
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
