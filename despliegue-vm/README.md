# Despliegue en 3 máquinas virtuales (Grupo 5)

Cada pieza corre en su propia VM (Ubuntu Server 24.04 + Docker), conectadas por una red solo-anfitrión de VirtualBox (192.168.56.0/24).

| VM | IP | Archivo | Puerto |
|---|---|---|---|
| vm-db | 192.168.56.13 | docker-compose.db.yml | 5432 |
| vm-api (FastAPI y Redis) | 192.168.56.12 | docker-compose.api.yml | 8000 |
| vm-web | 192.168.56.11 | docker-compose.web.yml | 8080 |

## Cómo levantarlo
Cada VM tiene este repo clonado en ~/huellitas. Orden: db, api, web.

- vm-db: `docker compose -f despliegue-vm/docker-compose.db.yml up -d`
- vm-api: `docker compose -f despliegue-vm/docker-compose.api.yml up -d --build`
- vm-web: `docker compose -f despliegue-vm/docker-compose.web.yml up -d --build`

Cambios frente al despliegue local: la API usa DATABASE_URL con la IP de la BD (192.168.56.13) y nginx apunta a http://192.168.56.12:8000 en vez de los nombres de servicio.

## Prueba de fallas
Abrir http://192.168.56.11:8080
- Apagar vm-api: el gateway responde 502 (microservicio caído).
- Apagar vm-db y activar **Consultar sin caché** en el panel. La API responde 503.
- Al encender cada VM todo se recupera solo (restart: unless-stopped).
