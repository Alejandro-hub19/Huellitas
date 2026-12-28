# Una sola receta para los tres servicios: docker build --build-arg SERVICIO=agenda .
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --system huellitas && mkdir /fotos && chown huellitas /fotos
ARG SERVICIO
COPY comun.py ./
COPY ${SERVICIO}/ ./
USER huellitas
EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=4s --retries=12 --start-period=5s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/salud', timeout=3)"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
