# Guía rápida: levantar y comprobar el sistema

**Requisito**: Docker Desktop instalado y abierto.

## 1. Levantar

```powershell
docker compose up -d --build
docker compose ps
```

Deben aparecer 3 contenedores en estado *running*: `db`, `clientes-api` y `web`.

## 2. Comprobar que funciona

Abre http://localhost:8080. El indicador de arriba a la derecha debe decir **"Todos los servicios activos"**.

| Consulta | Dato de entrada | Resultado esperado |
|---|---|---|
| 1. Clientes | (ninguno) | 12 clientes |
| 2. Facturas de un cliente | `ALFKI` | 3 facturas: 230,00 · 254,00 · 100,00 |
| 3. Detalle de factura | `10249` | 2 productos, total 254,00 |
| 4. Pagos y saldo | `10249` | Pagado 154,00, saldo 100,00 |
| 5. Créditos pendientes | (ninguno) | 9 clientes; primero Ernst Handel, 1 360,00; deuda total 3 852,00 |

También puedes probar la API directo en http://localhost:8000/docs.

## 3. Comprobar la falla (escenario de la historia 5)

```powershell
docker stop clientes-api
```

En unos 3 segundos: el indicador pasa a rojo, el diagrama marca `clientes-api` caído y cualquier consulta muestra el error 502.

```powershell
docker start clientes-api
```

La web vuelve a mostrar datos sin reiniciar nada más.

Para una falla distinta (error 503), detener y volver a iniciar `db`.

## 4. Apagar

```powershell
docker compose down        # apaga todo
docker compose down -v     # apaga y borra la base (se recrea al volver a subir)
```
