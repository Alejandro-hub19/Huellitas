# Investigación: decisiones técnicas

## 1. Backend: FastAPI (Python)

- **Decisión**: FastAPI con Uvicorn.
- **Motivo**: se escribe rápido, valida parámetros por tipo (por ejemplo, el número de factura debe ser entero) y genera la documentación interactiva en `/docs`, útil para mostrar los endpoints en la exposición.
- **Alternativa descartada**: Node.js con Express. Es igual de válido, pero FastAPI da la documentación de la API sin trabajo extra.

## 2. Base de datos: PostgreSQL

- **Decisión**: PostgreSQL 16 en contenedor, con los scripts de `db/` cargados automáticamente al crear la base.
- **Motivo**: imagen oficial ligera y gratuita, y funciones útiles para las consultas (`COUNT(*) FILTER`, expresiones `WITH`).
- **Alternativa descartada**: SQL Server. Su imagen es mucho más pesada y exige más memoria en un portátil.

## 3. Cómo se calcula el saldo

- **Decisión**: el saldo no se guarda; se calcula como total de la factura menos la suma de sus pagos.
- **Motivo**: evita tener un dato duplicado que pueda quedar desactualizado al registrar un pago.
- **Consecuencia**: la consulta de créditos pendientes agrupa totales por factura y pagos por factura, y luego los suma por cliente.

## 4. Gateway: nginx

- **Decisión**: el mismo contenedor `web` sirve la página y reenvía `/api/*` al microservicio.
- **Motivo**: es un API Gateway real y sencillo; evita problemas de CORS en el navegador y deja un solo punto de entrada (`:8080`).
- **Detalle clave**: se usa el DNS interno de Docker en cada petición (`resolver 127.0.0.11`). Sin eso, nginx no arranca o se cae si `clientes-api` está detenido, y no se podría mostrar la falla.

## 5. Cómo se muestran las fallas

- **Decisión**: dos códigos distintos.
  - **502**: lo devuelve el gateway cuando el microservicio no responde.
  - **503**: lo devuelve el microservicio cuando no llega a la base de datos.
- **Motivo**: permite explicar dos fallas diferentes en la demo y mostrar qué pieza se cayó.
- **Detalle**: la conexión a la base usa un tiempo máximo de espera de 3 segundos para no dejar la página colgada.

## 6. Estado en vivo

- **Decisión**: la web consulta `/health` cada 3 segundos y pinta un diagrama de las tres piezas.
- **Motivo**: la falla se ve en pantalla sin necesidad de abrir una terminal.

## 7. Frontend

- **Decisión**: HTML, CSS y JavaScript puros, sin librerías ni pasos de compilación. Los íconos son SVG en línea.
- **Motivo**: funciona sin internet durante la exposición y todo el grupo puede entender y modificar el código.

## 8. Datos de prueba

- **Decisión**: Northwind reducida con las mismas tablas y columnas de la original, y pagos inventados con tres situaciones: factura pagada, con abono parcial y sin pagos.
- **Motivo**: demo clara y números fáciles de verificar a mano.
- **Riesgo**: no es la base completa. Mitigación: los nombres de tablas y columnas coinciden con Northwind, así que se puede reemplazar el script.
