# Correr el proyecto con 2 máquinas virtuales

Tu PC queda como equipo **principal** (página web + API Gateway) y cada una de las otras dos piezas corre en **su propia máquina virtual**:

```
   TU PC (principal)               VM 1: "api"                  VM 2: "bd"
 ┌─────────────────────┐        ┌─────────────────────┐      ┌─────────────────────┐
 │ Web + Gateway nginx │ ─────► │ clientes-api        │ ───► │ PostgreSQL          │
 │ http://localhost:8080│  :8000 │ (FastAPI)           │ :5432│ Northwind + Pagos   │
 └─────────────────────┘        └─────────────────────┘      └─────────────────────┘
   192.168.56.1                   192.168.56.10                192.168.56.11
```

Es el mismo proyecto de siempre. Lo único que cambia es **dónde corre cada pieza** y que se hablan por **dirección IP** en vez de por nombre de contenedor.

> **Importante:** esta guía se probó con las tres piezas separadas en Docker en un solo equipo (cada una en su propio `docker compose`). Falta probarla con máquinas virtuales reales. Si algo falla al ensayar, mira la sección [Problemas comunes](#problemas-comunes).

## Qué se necesita

| Cosa | Para qué | Tamaño aprox. |
|---|---|---|
| [VirtualBox](https://www.virtualbox.org/wiki/Downloads) (para Windows) | Crear las máquinas virtuales | ~110 MB |
| [Ubuntu Server 24.04 LTS](https://ubuntu.com/download/server) (ISO) | Sistema de las VM | ~2 GB |
| Conexión a internet en las VM | Instalar Docker y bajar el proyecto | – |

Recursos por VM: **2 GB de RAM, 1 o 2 CPU y 12 GB de disco**. Tu PC (13,9 GB de RAM) alcanza de sobra.

Direcciones que usa la guía (puedes cambiarlas, ver más abajo):

| Máquina | IP |
|---|---|
| Tu PC (VirtualBox Host-Only) | `192.168.56.1` |
| VM 1 `api` | `192.168.56.10` |
| VM 2 `bd` | `192.168.56.11` |

## 1. Crear la primera VM (`api`)

1. En VirtualBox: **Nueva**. Nombre `api`, ISO de Ubuntu Server, y marca **Omitir instalación desatendida**.
2. **Hardware:** 2048 MB de RAM, 2 CPU. **Disco:** 12 GB.
3. Antes de iniciarla, en **Configuración → Red**:
   - **Adaptador 1:** *NAT* (da internet a la VM).
   - **Adaptador 2:** activar → *Adaptador sólo anfitrión (Host-only)*. Con él tu PC y la VM se ven por IP, **sin depender del Wi-Fi** (sirve aunque la red de la universidad bloquee equipos entre sí).
4. Inicia la VM e instala Ubuntu Server con las opciones por defecto. Crea tu usuario y marca **Install OpenSSH server** (así puedes copiar y pegar los comandos desde PowerShell).

## 2. Ponerle IP fija a la VM

En la VM, mira cómo se llama la segunda tarjeta de red (normalmente `enp0s8`):

```bash
ip -br a
```

Crea el archivo de red (cambia `enp0s8` si se llama distinto):

```bash
sudo tee /etc/netplan/60-hostonly.yaml > /dev/null <<'EOF'
network:
  version: 2
  ethernets:
    enp0s8:
      addresses: [192.168.56.10/24]
EOF
sudo chmod 600 /etc/netplan/60-hostonly.yaml
sudo netplan apply
ip -br a
```

Debe aparecer `192.168.56.10/24` en `enp0s8`. Desde **PowerShell en tu PC** comprueba que se ven:

```powershell
ping 192.168.56.10
```

## 3. Instalar Docker y bajar el proyecto en la VM

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Cierra la sesión y vuelve a entrar (para que el cambio de grupo funcione). Luego:

```bash
git clone https://github.com/Alejandro-hub19/Huellitas.git
cd Huellitas
docker --version
```

## 4. Crear la segunda VM (`bd`) sin repetir todo

Apaga la VM `api` y, en VirtualBox, clic derecho → **Clonar**:

- Nombre `bd`.
- Política de dirección MAC: **Generar nuevas direcciones MAC para todos los adaptadores de red**.
- Tipo: **Clonación completa**.

Inicia `bd` y cámbiale la IP y el nombre:

```bash
sudo sed -i 's/192.168.56.10/192.168.56.11/' /etc/netplan/60-hostonly.yaml
sudo hostnamectl set-hostname bd
sudo rm /etc/machine-id && sudo systemd-machine-id-setup
sudo netplan apply
sudo reboot
```

Al volver, `ip -br a` debe mostrar `192.168.56.11/24`. (Y en la VM `api`, opcional: `sudo hostnamectl set-hostname api`.)

## 5. Levantar cada pieza

El orden importa: **primero la base**, luego el microservicio, al final la web.

**VM 2 `bd`** (192.168.56.11), dentro de la carpeta `Huellitas`:

```bash
docker compose -f vm/compose.base-datos.yml up -d
docker ps
```

Debe decir `db ... (healthy)`.

**VM 1 `api`** (192.168.56.10), dentro de la carpeta `Huellitas`:

```bash
docker compose -f vm/compose.api.yml up -d --build
docker ps
```

Debe decir `clientes-api ... (healthy)`. Si tu base no está en `192.168.56.11`, usa `DB_HOST=la.otra.ip docker compose -f vm/compose.api.yml up -d --build`.

**Tu PC** (PowerShell, en la carpeta del proyecto). Primero apaga la versión normal, porque usa el mismo puerto 8080 y los mismos nombres de contenedor:

```powershell
docker compose down
docker compose -f vm\compose.web.yml up -d --build
```

Si la VM `api` no está en `192.168.56.10`: `$env:API_HOST = "la.otra.ip"` antes del segundo comando.

Abre **http://localhost:8080**. Las 5 consultas deben funcionar, y el indicador del menú debe decir "Todos los servicios activos".

### Comprobaciones, de a una pieza

Desde PowerShell en tu PC:

```powershell
curl.exe http://192.168.56.10:8000/health
```

Debe responder `{"servicio":"clientes-api","estado":"ok","base_datos":"ok"}`. Eso demuestra que la VM `api` llega a la VM `bd`.

```powershell
Test-NetConnection 192.168.56.11 -Port 5432
```

Debe decir `TcpTestSucceeded : True`.

## 6. La demo de la falla con máquinas virtuales

Ahora la falla es más real: cada pieza vive en **otro computador**.

Redis corre junto a la API. Activa **Consultar sin caché** antes de comprobar el **503** por una caída de PostgreSQL.

| Qué haces | Qué ve la web | Por qué |
|---|---|---|
| En la VM `api`: `docker stop clientes-api` | Indicador **rojo**, error **502** (al instante) | El gateway sigue vivo en tu PC, pero la máquina `api` ya no atiende en el puerto 8000. |
| En VirtualBox: **apagar la VM `api`** | Indicador **rojo**, error **502** (tarda ~3 s) | Es como si se hubiera caído todo el servidor: el gateway espera 3 segundos y se rinde. |
| En la VM `bd`: `docker stop db` | Indicador **naranja**, error **503** | El microservicio sigue vivo, pero la base de datos ya no responde. |
| En VirtualBox: **apagar la VM `bd`** | Indicador **naranja**, error **503** (tarda ~3 s) | Igual: el microservicio responde con un error controlado en lugar de colgarse. |

Para recuperar: `docker start clientes-api` / `docker start db`, o **encender** la VM correspondiente. Los contenedores tienen `restart: unless-stopped`, así que **vuelven solos** cuando la VM arranca; solo hay que esperar unos segundos y presionar **Reintentar**.

**Qué decir:** "El mismo sistema, pero cada pieza en una máquina distinta. Si cae la base, sabemos que el problema es de la base. Si cae la máquina del microservicio, el gateway lo detecta y responde con un error claro. Esa independencia es lo que da una arquitectura de microservicios."

### Mostrar las tablas en la VM de la base

En la VM `bd`:

```bash
docker exec db psql -U postgres -d northwind -f /sql/demo-tablas.sql
```

## Volver al modo normal (todo en tu PC)

```powershell
docker compose -f vm\compose.web.yml down
docker compose up -d
```

## Problemas comunes

| Síntoma | Qué revisar |
|---|---|
| `ping 192.168.56.10` no responde | El adaptador 2 de la VM debe ser **Host-only**. Dentro de la VM, `ip -br a` debe mostrar la IP en `enp0s8` (o como se llame). En Windows, la IP del adaptador *VirtualBox Host-Only* debe ser `192.168.56.1`. |
| La VM no arranca o dice que no hay VT-x | En Windows con Docker Desktop (WSL 2), VirtualBox corre sobre Hyper-V y es más lento, pero funciona. Cierra otros programas pesados. Si no arranca, reinicia el PC y vuelve a probar. |
| `curl.exe http://192.168.56.10:8000/health` falla pero el ping funciona | En la VM `api`, `docker ps` debe mostrar `clientes-api` arriba. Prueba `curl localhost:8000/health` dentro de la VM. |
| `/health` dice `"base_datos":"caida"` | La VM `api` no llega a la VM `bd`. Desde la VM `api`: `nc -zv 192.168.56.11 5432`. Comprueba que `db` esté `healthy` en la VM `bd` y que la IP sea la correcta. |
| El navegador muestra 502 aunque `curl.exe` desde tu PC sí funciona | El contenedor `web` no llega a la VM. Prueba: `docker exec web wget -qO- http://192.168.56.10:8000/health`. Si falla, revisa el Firewall de Windows y que `API_HOST` tenga la IP correcta. |
| `port is already allocated` al levantar la web | Falta `docker compose down` del modo normal (usa el mismo puerto 8080). |
| Se perdió la IP tras reiniciar la VM | Revisa que `/etc/netplan/60-hostonly.yaml` exista y tenga `chmod 600`. |
