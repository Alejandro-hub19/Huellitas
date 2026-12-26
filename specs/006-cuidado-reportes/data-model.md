# Modelo de datos: Cuidado de mascotas y reportes

Parte del esquema `cuidado` (sección 52.3 del informe). Las tablas `foto` y `evento_salida` no cambian.

## Cambios propuestos

El esquema del informe no permite cumplir tres requisitos P0:

| Requisito | Qué falta hoy | Cambio propuesto |
|---|---|---|
| RF-17 | No hay dónde guardar hora y responsable de ingreso | Tabla `cuidado.jornada` |
| RF-18 | `cuidado.actividad` no guarda el autor | Columna `autor_ref` |
| RF-21 | `cuidado.reporte` solo guarda la publicación | Columnas `avisado_en` y `consultado_en` |
| RF-22 | No hay dónde guardar salida ni quien recibe | Tabla `cuidado.jornada` |

```sql
-- Propuesta, sin ejecutar: falta el SQL base del informe para probarla.
CREATE TABLE cuidado.jornada (
  reserva_id       uuid PRIMARY KEY,          -- una recepción por reserva
  recibida_en      timestamptz NOT NULL,
  recibida_por_ref uuid NOT NULL,
  entregada_en     timestamptz,
  entregada_por_ref uuid,
  entregada_a      text,
  CHECK (entregada_en IS NULL OR entregada_en >= recibida_en),
  CHECK ((entregada_en IS NULL) = (entregada_por_ref IS NULL)),
  CHECK ((entregada_en IS NULL) = (entregada_a IS NULL))
);

ALTER TABLE cuidado.reporte
  ADD FOREIGN KEY (reserva_id) REFERENCES cuidado.jornada (reserva_id),
  ADD COLUMN avisado_en timestamptz,
  ADD COLUMN consultado_en timestamptz;

-- Con filas existentes, primero hay que completar autor_ref y después exigirlo.
ALTER TABLE cuidado.actividad ADD COLUMN autor_ref uuid NOT NULL;
```

Los campos terminados en `_ref` apuntan a cuentas del esquema `red`; se validan por contrato, no con clave foránea.

El informe cuenta 78 tablas. Si el equipo aprueba `jornada`, serán 79 y hay que actualizar las secciones 37.5 y 52.

## Estados

- **Reserva** (dueño: 004): confirmada → en curso (llegada) → completada (salida).
- **Reporte**: borrador → publicado. Una corrección crea una versión y no regresa a borrador.
