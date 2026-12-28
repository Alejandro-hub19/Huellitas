# Especificación de la funcionalidad: Cuidado de mascotas y reportes

**Rama**: `006-cuidado-reportes`

**Creado**: 2026-12-23

**Estado**: Borrador, pendiente de revisión del equipo

**Responsable**: dueño del módulo CUI · **Revisa**: su revisor cruzado (sección 37.2 del informe)

**Entrada**: Casos CU-CUI-O1, CU-CUI-O2 y CU-CUI-O3 del informe del 13 de diciembre de 2026 (sección 41) y requisitos RF-17 a RF-23 (sección 23).

**Depende de**: 004 agenda y reservas, 005 cobros.

**Fuera de alcance**: cupos (004), cobros (005), casos de atención (007), liquidaciones (008) y los tableros CU-CUI-T1 a T3 y CU-CUI-E1 a E3.

## Escenarios de usuario y pruebas *(obligatorio)*

### Historia 1 - Recibir una mascota (CU-CUI-O1, prioridad P1)

Como cuidador, quiero recibir una mascota para entregar al equipo las indicaciones de la jornada.

**Por qué esta prioridad**: sin recepción no hay jornada a la cual vincular actividades ni reporte.

**Prueba independiente**: con una reserva confirmada para hoy, registrar la llegada y comprobar que queda la hora y el responsable.

**Escenarios de aceptación**:

1. **Dado** una reserva confirmada de la sede del cuidador, **cuando** registra la llegada, **entonces** se guardan la hora y el responsable, y la jornada queda en curso.
2. **Dado** una llegada ya registrada, **cuando** se repite el registro, **entonces** no se crea otra jornada y se conserva la hora original.
3. **Dado** una reserva cancelada o de otra sede, **cuando** el cuidador intenta recibirla, **entonces** se rechaza.
4. **Dado** que el dueño cambia las indicaciones después de reservar, **cuando** el cuidador abre la jornada, **entonces** ve las que se aceptaron con la reserva.

---

### Historia 2 - Registrar actividad de la jornada (CU-CUI-O2, prioridad P1)

Como cuidador, quiero registrar actividad de la jornada para documentar alimentación, descanso o paseo cuando sea relevante.

**Por qué esta prioridad**: es el contenido que respalda el reporte.

**Prueba independiente**: registrar una comida y comprobar que aparece con hora y autor en la jornada.

**Escenarios de aceptación**:

1. **Dado** una jornada en curso, **cuando** el cuidador registra una actividad, **entonces** queda con tipo, hora, observación y autor.
2. **Dado** una jornada que no ha empezado o ya terminó, **cuando** se intenta registrar una actividad, **entonces** se rechaza.
3. **Dado** un cuidador sin asignación activa en la sede, **cuando** intenta registrar, **entonces** se rechaza.

---

### Historia 3 - Publicar reporte privado (CU-CUI-O3, prioridad P1)

Como cuidador, quiero publicar el reporte privado para informar al dueño cómo estuvo su mascota.

**Por qué esta prioridad**: es la promesa principal del servicio.

**Prueba independiente**: publicar con resumen y foto verificada; abrirlo con la cuenta del dueño e intentar abrirlo con otra cuenta.

**Escenarios de aceptación**:

1. **Dado** un resumen y al menos una foto verificada, **cuando** el cuidador publica, **entonces** el dueño puede leer el reporte y queda registrado el aviso.
2. **Dado** que falta el resumen o la foto verificada, **cuando** intenta publicar, **entonces** el reporte sigue en borrador y se indica qué falta.
3. **Dado** un reporte publicado, **cuando** se repite la publicación, **entonces** no se crea otro para la misma reserva y fecha local.
4. **Dado** otro dueño o un cuidador de otra sede, **cuando** intenta abrir el reporte, **entonces** se rechaza sin mostrar contenido, foto ni metadatos.
5. **Dado** que falla el aviso, **cuando** el dueño entra por su cuenta, **entonces** el reporte sigue publicado.

---

### Historia 4 - Entregar la mascota y cerrar (RF-22, prioridad P1)

Como cuidador, quiero registrar la salida para dejar constancia de cuándo y a quién se entregó la mascota.

**Por qué esta prioridad**: RF-22 es P0 y el informe no le asigna un caso operativo; aparece solo en CU-CUI-T1. Se incluye aquí porque sin salida no se completa la reserva ni empieza a contar el plazo del reporte.

**Prueba independiente**: registrar la salida de una jornada en curso y comprobar que la reserva queda completada.

**Escenarios de aceptación**:

1. **Dado** una jornada en curso, **cuando** el cuidador registra a quién entrega, **entonces** se guardan la hora, el responsable y quien recibe, y la reserva queda completada.
2. **Dado** una salida sin reporte publicado, **cuando** se consulta la jornada, **entonces** aparece como pendiente dentro de plazo o vencida.

---

### Historia 5 - Corregir un reporte (RF-23, prioridad P2)

Como cuidador autorizado, quiero corregir un reporte publicado para rectificar un dato sin borrar lo que se informó antes.

**Prueba independiente**: corregir un resumen y comprobar que se ven la versión vigente y la anterior con su motivo.

**Escenarios de aceptación**:

1. **Dado** un reporte publicado, **cuando** se corrige con un motivo, **entonces** el dueño ve la versión vigente y se conserva la anterior con autor, motivo y hora.
2. **Dado** un cuidador sin acceso a la sede, **cuando** intenta corregir, **entonces** se rechaza.

### Casos límite

- El archivo tiene extensión de imagen pero no se puede abrir: no cuenta como foto verificada.
- La mascota se entrega antes de publicar: la publicación sigue permitida.
- El cuidador pierde su asignación a media jornada: su siguiente petición se rechaza y otro cuidador de la sede continúa.
- La jornada termina cerca de medianoche: la fecha del reporte es la local de Quevedo.

## Requisitos *(obligatorio)*

- **RF-17**: registrar una sola recepción por reserva confirmada, con hora y responsable.
- **RF-18**: registrar actividades con tipo, hora, observación y autor.
- **RF-19**: guardar las fotos en almacenamiento privado y verificarlas antes de usarlas.
- **RF-20**: publicar un solo reporte por reserva y fecha local, con resumen y al menos una foto verificada.
- **RF-21**: registrar por separado publicación, aviso y consulta, y limitar la lectura a quien tenga permiso.
- **RF-22**: registrar hora de salida, responsable y quien recibe; completar la reserva y señalar si falta el reporte.
- **RF-23**: corregir conservando la versión anterior, el autor, el motivo y la hora.

### Propuestas fuera del informe

Están en la demostración y necesitan el acuerdo del equipo antes de pasar a los servicios.

- **Seguimiento en vivo**: durante la jornada el dueño ve el tipo y la hora de cada actividad. Las observaciones y las fotos siguen esperando al reporte publicado (RF-20 y RF-21).
- **Historia del día**: presenta el reporte ya publicado en unos 20 segundos. No agrega datos ni cambia quién puede verlos.

### Entidades

Jornada, actividad, foto, reporte y versión del reporte. El detalle y los cambios al esquema están en [data-model.md](data-model.md).

## Criterios de éxito *(obligatorio)*

- **CE-01**: el 100 % de los intentos de acceso de otra cuenta o de otra sede se rechaza.
- **CE-02**: repetir recepción, publicación o salida nunca crea un segundo registro.
- **CE-03**: ningún reporte publicado carece de resumen o de foto verificada.
- **CE-04**: un cuidador completa recepción, actividad, foto, publicación y salida desde un teléfono.

## Por aclarar con las guarderías

1. **Plazo del reporte**: el informe no lo fija. La interfaz usa 2 horas desde la salida como valor de prueba.
2. **Formatos y tamaño de foto**: la interfaz admite JPG, PNG y WebP de hasta 10 MB como valor de prueba.
3. **Conservación de las fotos**: falta definir cuánto tiempo se guardan.
4. **Seguimiento en vivo**: falta saber si las guarderías aceptan que el dueño vea cada actividad al momento.
5. **Entrega a un tercero**: falta decidir si el dueño debe autorizar antes a quien retira.
