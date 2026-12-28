FROM python:3.12-slim
WORKDIR /pruebas
RUN pip install --no-cache-dir pytest==8.3.4 httpx==0.28.1 "psycopg[binary]==3.2.3" redis==6.4.0 pillow==11.0.0
COPY . .
CMD ["pytest", "-q", "-p", "no:cacheprovider"]
