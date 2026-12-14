# Constitución del Proyecto: Microservicio de Clientes y Créditos (Grupo 5)

## Principios fundamentales

### I. Un servicio, una responsabilidad
El microservicio `clientes-api` atiende únicamente clientes, facturas y créditos (pagos y saldos). No contiene lógica de interfaz ni de otros dominios. Cualquier capacidad nueva que no sea de este dominio debe ir en un servicio distinto.

### II. Aislamiento por contenedor
Cada pieza del sistema (`web`, `clientes-api`, `db`) corre en su propio contenedor Docker y se levanta con un único `docker compose up`. Detener un contenedor no debe afectar a los demás: la falla de una pieza se contiene y se comunica con claridad.

### III. Contrato por API (NO NEGOCIABLE)
La web nunca accede a la base de datos. Toda consulta pasa por la API HTTP del microservicio, a través del API Gateway (`/api/*`). Los endpoints son de solo lectura (`GET`) y devuelven JSON.

### IV. Una consulta, un endpoint
Cada uno de los 5 SELECT requeridos corresponde a exactamente un endpoint, y su SQL está documentado en `sql/consultas.sql`, idéntico al que ejecuta la API.

### V. Fallas visibles y explicables
Cuando el servicio o su base de datos fallan, el sistema responde con un código HTTP claro (502 si el microservicio no responde, 503 si no llega a la base) y la web muestra qué pieza falló y por qué. Existe un endpoint `/health` que alimenta el indicador de estado. Esta capacidad es parte central de la demostración académica.

### VI. Simplicidad
Se usa la menor cantidad de piezas que cumpla el objetivo (YAGNI). No se agregan autenticación, escritura de datos ni más servicios mientras no sean requeridos.

## Restricciones técnicas

- **Backend:** Python 3.12 con FastAPI.
- **Base de datos:** PostgreSQL 16, con Northwind reducida y la tabla adicional `pagos`.
- **Frontend:** HTML, CSS y JavaScript sin dependencias externas ni de compilación.
- **Gateway y servidor web:** nginx.
- **Despliegue:** Docker y Docker Compose.
- **Saldo de una factura:** total de la factura menos la suma de sus pagos.
- **Datos:** los de prueba son ficticios; no se almacena información personal real.

## Flujo de trabajo

- Cada integrante trabaja en una rama propia y entrega mediante Pull Request.
- Reparto por carpetas: base de datos (`db/`, `sql/`), API (`api/`) y web con documentación (`web/`, `docs/`, `specs/`).
- Todo cambio de comportamiento se refleja primero en la especificación (`specs/`).
- Antes de una exposición se ensaya la demo completa con Docker, siguiendo `docs/demo-falla.md`.

## Gobierno

Esta constitución prevalece sobre otras prácticas del proyecto. Cambiarla requiere acuerdo del grupo y actualizar la versión. Cualquier complejidad adicional (por ejemplo, un segundo servicio) debe justificarse en el plan.

**Versión**: 1.0.0 | **Ratificada**: 2026-12-14 | **Última enmienda**: 2026-12-14
