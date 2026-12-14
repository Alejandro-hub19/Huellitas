# Especificación de la funcionalidad: Consulta de clientes, facturas y créditos

**Rama**: `001-microservicio-clientes-creditos`

**Creado**: 2026-12-14

**Estado**: Implementada (especificación redactada sobre el prototipo existente)

**Entrada**: Prototipo funcional del Grupo 5: un microservicio de clientes y facturas/pagos (créditos) que hace 5 consultas sobre la base Northwind y las muestra en una web sencilla. En la exposición se debe mostrar el sistema funcionando, detener el servicio, mostrar la falla y explicar por qué ocurre.

## Escenarios de usuario y pruebas *(obligatorio)*

### Historia 1 - Consultar clientes y sus facturas (Prioridad: P1)

Un usuario del área de créditos quiere ver la lista de clientes con su país y ciudad, elegir uno y ver todas sus facturas con el total de cada una.

**Por qué esta prioridad**: Es el punto de partida de todo el flujo; sin saber qué clientes existen y qué facturas tienen, no se puede consultar nada más.

**Prueba independiente**: Abrir la consulta de clientes, elegir uno (por ejemplo, ALFKI) y comprobar que aparecen sus 3 facturas con sus totales.

**Escenarios de aceptación**:

1. **Dado** que existen clientes registrados, **cuando** el usuario abre la lista de clientes, **entonces** ve cada cliente con su identificador, empresa, contacto, ciudad y país.
2. **Dado** un cliente con facturas, **cuando** el usuario consulta sus facturas, **entonces** ve cada factura con su fecha y su total, y el total general facturado.
3. **Dado** un identificador de cliente que no existe, **cuando** el usuario lo consulta, **entonces** recibe un mensaje indicando que el cliente no existe.

---

### Historia 2 - Ver el detalle de una factura (Prioridad: P1)

El usuario quiere ver qué se vendió en una factura: productos, cantidades, precios, descuentos y subtotales.

**Por qué esta prioridad**: Permite justificar el total de cada factura y es la base para calcular el saldo.

**Prueba independiente**: Consultar la factura 10249 y comprobar que muestra sus 2 productos y un total de 254,00.

**Escenarios de aceptación**:

1. **Dado** una factura existente, **cuando** el usuario consulta su detalle, **entonces** ve cada producto con su cantidad, precio unitario, descuento y subtotal, además del total.
2. **Dado** una factura que no existe, **cuando** el usuario la consulta, **entonces** recibe un mensaje indicando que la factura no existe.

---

### Historia 3 - Consultar pagos y saldo de una factura (Prioridad: P1)

El usuario quiere saber cuánto se ha abonado a una factura y cuánto falta por cobrar.

**Por qué esta prioridad**: Es el núcleo del dominio de créditos; sin el saldo por factura no hay gestión de deudas.

**Prueba independiente**: Consultar la factura 10249 (total 254,00, con abonos de 100,00 y 54,00) y comprobar que el saldo es 100,00. Consultar la 10250 (sin pagos) y comprobar que el saldo es igual a su total.

**Escenarios de aceptación**:

1. **Dado** una factura con abonos, **cuando** el usuario consulta sus pagos, **entonces** ve cada abono con fecha, método y monto, y también el total, lo pagado y el saldo.
2. **Dado** una factura sin pagos, **cuando** el usuario consulta sus pagos, **entonces** el saldo es igual al total y se indica que no hay pagos registrados.
3. **Dado** una factura pagada por completo, **cuando** el usuario consulta sus pagos, **entonces** el saldo es cero y se indica que está pagada.

---

### Historia 4 - Identificar clientes con deuda (Prioridad: P2)

El usuario quiere ver qué clientes deben dinero, ordenados del que más debe al que menos.

**Por qué esta prioridad**: Es una vista de resumen para decidir a quién cobrar primero; depende de que los saldos por factura (Historia 3) ya sean correctos.

**Prueba independiente**: Abrir la consulta de créditos pendientes y comprobar que el primer cliente es Ernst Handel con un saldo de 1 360,00 y que el orden es descendente.

**Escenarios de aceptación**:

1. **Dado** que hay clientes con facturas sin pagar del todo, **cuando** el usuario abre los créditos pendientes, **entonces** ve solo los clientes con saldo mayor que cero, ordenados de mayor a menor saldo.
2. **Dado** un cliente con todas sus facturas pagadas, **cuando** el usuario abre los créditos pendientes, **entonces** ese cliente no aparece.
3. **Dado** un cliente en la lista, **cuando** el usuario lo selecciona, **entonces** puede ver sus facturas.

---

### Historia 5 - Detectar y entender la falla de un servicio (Prioridad: P1)

En la exposición, el presentador detiene el microservicio y necesita mostrar que la falla ocurre, qué pieza falló y por qué, y luego recuperar el servicio.

**Por qué esta prioridad**: Es un requisito explícito de la presentación académica y demuestra el valor de separar el sistema en piezas aisladas.

**Prueba independiente**: Con todo en funcionamiento, detener el contenedor del microservicio y comprobar que la web lo indica; volver a iniciarlo y comprobar que todo funciona sin reiniciar nada más.

**Escenarios de aceptación**:

1. **Dado** que el sistema funciona, **cuando** se detiene el microservicio, **entonces** en pocos segundos la web muestra que está caído y cualquier consulta explica que el servicio no está disponible, indicando que la web y la base de datos siguen activas.
2. **Dado** que el microservicio está activo pero la base de datos se detuvo, **cuando** el usuario hace una consulta, **entonces** la web explica que el servicio no puede llegar a la base de datos, de forma distinta a la falla anterior.
3. **Dado** una falla, **cuando** el servicio se vuelve a iniciar, **entonces** la web vuelve a mostrar datos sin perder información y sin reiniciar las demás piezas.
4. **Dado** una falla, **cuando** el usuario pulsa "Reintentar", **entonces** la consulta se repite.

---

### Casos límite

- Se consulta una factura o un cliente que no existe: se informa con un mensaje claro, no con un error genérico.
- El cliente escribe su identificador en minúsculas: se acepta igual.
- Una factura sin ningún pago: el saldo es el total completo.
- Un cliente sin facturas pendientes: no aparece en los créditos pendientes.
- El servicio tarda en responder o no responde: la web no se queda esperando indefinidamente y muestra el error.
- El sistema recién iniciado: la base de datos tarda unos segundos en estar lista y el servicio no arranca hasta que lo esté.

## Requisitos *(obligatorio)*

### Requisitos funcionales

- **RF-001**: El sistema DEBE listar los clientes con su identificador, empresa, contacto, ciudad y país.
- **RF-002**: El sistema DEBE mostrar las facturas de un cliente con la fecha y el total de cada una.
- **RF-003**: El sistema DEBE mostrar el detalle de una factura: productos, cantidades, precios unitarios, descuentos y subtotales, más el total.
- **RF-004**: El sistema DEBE mostrar los pagos de una factura (fecha, método y monto) junto con el total, lo pagado y el saldo.
- **RF-005**: El sistema DEBE calcular el saldo de una factura como su total menos la suma de sus pagos.
- **RF-006**: El sistema DEBE listar los clientes con deuda, con su total facturado, total pagado, saldo y número de facturas pendientes, ordenados de mayor a menor saldo.
- **RF-007**: El sistema DEBE informar con un mensaje claro cuando se consulta un cliente o una factura que no existe.
- **RF-008**: El sistema DEBE ofrecer una interfaz con un menú de 5 opciones, una por consulta, y un campo para elegir el cliente o la factura cuando la consulta lo requiera.
- **RF-009**: El sistema DEBE permitir ir de un cliente a sus facturas, y de una factura a su detalle y a sus pagos, sin volver a escribir los datos.
- **RF-010**: El sistema DEBE mostrar de forma continua el estado de cada pieza (web, microservicio y base de datos).
- **RF-011**: El sistema DEBE distinguir y explicar dos tipos de falla: microservicio no disponible, y base de datos no disponible.
- **RF-012**: El sistema DEBE permitir recuperarse de una falla volviendo a iniciar solo la pieza detenida, sin perder datos.
- **RF-013**: El sistema DEBE registrar los pagos en una tabla propia, porque Northwind no incluye pagos ni créditos.
- **RF-014**: Cada pieza del sistema (web, microservicio, base de datos) DEBE poder detenerse y arrancarse por separado.
- **RF-015**: El sistema DEBE iniciarse completo con una sola orden y cargar datos de prueba automáticamente.

### Entidades clave

- **Cliente**: empresa que compra. Tiene identificador, nombre de empresa, contacto, ciudad y país. Tiene muchas facturas.
- **Producto**: artículo que se vende. Tiene nombre y precio unitario.
- **Factura**: venta hecha a un cliente en una fecha. Tiene líneas de detalle y puede tener pagos.
- **Línea de factura**: producto vendido dentro de una factura, con cantidad, precio y descuento.
- **Pago**: abono hecho a una factura. Tiene fecha, monto y método (efectivo, tarjeta, transferencia o cheque).
- **Saldo**: valor derivado, no almacenado. Es el total de la factura menos sus pagos.

## Criterios de éxito *(obligatorio)*

### Resultados medibles

- **CE-001**: Las 5 consultas funcionan en vivo y cada una muestra su resultado en menos de 1 segundo con los datos de prueba.
- **CE-002**: Para la factura 10249 el sistema muestra un total de 254,00, pagado de 154,00 y saldo de 100,00.
- **CE-003**: En los créditos pendientes aparecen 9 clientes, con Ernst Handel primero (saldo 1 360,00) y una deuda total de 3 852,00.
- **CE-004**: Después de detener el microservicio, la web indica la falla en 3 segundos o menos.
- **CE-005**: Una persona que no participó en el desarrollo entiende, solo con lo que muestra la pantalla, qué pieza falló y qué sigue funcionando.
- **CE-006**: Tras volver a iniciar el servicio detenido, la web vuelve a mostrar datos en 10 segundos o menos, sin reiniciar nada más.
- **CE-007**: Un integrante nuevo levanta todo el sistema con una sola orden siguiendo el README.

## Supuestos

- Los usuarios son del área de créditos y cobranza, o el profesor y compañeros durante la exposición; solo consultan datos.
- El sistema es de solo lectura: no se crean, modifican ni borran clientes, facturas o pagos desde la web.
- No hay autenticación ni control de acceso, porque es un prototipo académico.
- Se usa una versión reducida de Northwind (12 clientes, 12 productos, 24 facturas) para que la demostración sea clara. Las tablas conservan los nombres de la Northwind original.
- Los pagos son datos de prueba inventados, creados para que existan facturas pagadas, con abonos parciales y sin pagos.
- Los montos se expresan en dólares y no se manejan impuestos ni intereses.
- Se necesita Docker instalado en el equipo donde se presenta.
- Queda fuera de alcance: más de un microservicio, registro de pagos desde la web, reportes exportables, paginación y tiempos reales de producción.
