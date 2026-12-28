# Contrato de `red`, `agenda` y `cuidado`

**Estado**: propuesta, pendiente de aprobación del equipo · **Versión**: 1 · **Fecha**: 2026-12-27

El detalle de cada campo está en `/api/<servicio>/docs` con los servicios encendidos.

## Reglas comunes

- La entrada es la web: `/api/<servicio>/…`. Los servicios no abren puertos hacia afuera.
- La sesión es una cookie `HttpOnly` firmada por `red`. Dura 8 horas y cada servicio comprueba la firma.
- Las sedes de un trabajador se preguntan a `red` en cada petición: retirarlo surte efecto en la siguiente.
- Los importes van en centavos y las horas en UTC con zona.
- Los errores responden `{"error": "texto para la persona"}`: 401 sin sesión, 403 sin permiso, 404 no existe o es ajeno, 409 regla no cumplida, 422 datos inválidos, 503 un servicio no responde.

## Peticiones de la página

| Servicio | Petición | Quién |
|---|---|---|
| red | `POST /cuentas` · `POST, GET, DELETE /sesion` | Cualquiera |
| red | `GET, POST /mascotas` · `PUT /mascotas/{id}` | Dueño, solo las suyas |
| red | `GET /sedes` | Con sesión |
| red | `POST /sedes` · `PUT /sedes/{id}/estado` · `GET /sedes/historial` | Operaciones |
| red | `GET /personal` · `POST /sedes/{id}/personal` · `DELETE /sedes/{id}/personal/{cuenta}` | Administración de esa sede |
| agenda | `GET /oferta` · `GET /reservas` | Con sesión; cada quien ve lo suyo |
| agenda | `POST, PUT /franjas` · `POST, PUT /servicios` | Administración de esa sede |
| agenda | `POST /reservas` | Dueño. Con `clave`: repetirla devuelve la misma reserva |
| agenda | `POST /reservas/{id}/cancelacion` | Dueño o Atención |
| agenda | `PUT /reservas/{id}/cancelacion` | Atención |
| agenda | `GET /sin-cupo` | Operaciones |
| cuidado | `GET /jornadas` | Dueño, su sede, Operaciones y Atención |
| cuidado | `POST /jornadas/{reserva}/llegada, actividades, fotos, publicacion, correcciones, salida` · `PUT …/resumen` · `DELETE …/fotos/{id}` | Personal asignado a esa sede |
| cuidado | `POST /jornadas/{reserva}/consulta` · `GET /fotos/{id}` | Dueño, después de publicar |

Con `DEMO=1` existen además `red/demo/cuentas`, `red/demo/sesion` y `agenda/demo/reservas/{id}/pago`. Este último ocupa el lugar de `cobros` y no cobra nada.

## Entre servicios

Llevan una credencial firmada que dura 30 segundos. La web responde 404 a todo lo que empieza por `/interno`.

| Pide | Responde | Para qué |
|---|---|---|
| agenda, cuidado | `red GET /interno/cuentas/{id}` | Rol y sedes vigentes |
| agenda | `red GET /interno/mascotas/{id}` · `GET /interno/sedes` | Mascota del dueño y sede habilitada |
| cuidado | `agenda POST /interno/reservas/{id}/llegada` | `agenda` decide si puede entrar. Repetirlo no cambia nada |

## Eventos

Van por Redis Streams, corriente `eventos`, con `id`, `entidad_id`, `tipo`, `ocurrido_en` y `datos`. Pueden llegar repetidos: quien recibe guarda el `id` y no repite el efecto.

| Evento | Sale de | Lo usa | Efecto |
|---|---|---|---|
| ReservaConfirmada, ReservaCancelada | agenda | cuidado | Sabe a quién puede recibir. Uno atrasado no pisa al más nuevo |
| JornadaCerrada | cuidado | agenda | La reserva pasa a completada |

También se publican, sin receptor todavía: CupoRetenido, RetencionVencida, ReservaCompletada, SolicitudSinCupo, FranjaPublicada, CapacidadCambiada, PrecioPublicado, JornadaIniciada, ActividadRegistrada, ReportePublicado, ReporteRectificado, SedeHabilitada, SedeSuspendida, AliadoRegistrado, PersonalAsignado y PersonalRetirado.

## Diferencias con el plan

- El inicio de la jornada es una petición y no un evento: así no se puede cancelar una reserva mientras la mascota entra.
- `agenda` pregunta por la sede al reservar en vez de esperar SedeSuspendida: una sede en pausa deja de ofrecerse al instante.
- Columnas y tablas que no están en el informe: marcadas con `(+)` en cada `migraciones/001_inicial.sql`.
