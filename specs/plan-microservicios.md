# Plan de microservicios de Huellitas al Día

**Estado**: propuesta para revisión del equipo · **Fecha**: 2026-12-26

Este plan pasa la interfaz de demostración (`web/huellitas/`) a servicios reales. Lo que viene del informe se cita con su sección. Lo que es propuesta de este plan se marca con **[P]**.

## 1. Resumen

- 8 microservicios para el piloto y 2 para después. Entre todos cubren las 78 tablas de la sección 52.
- Cada servicio es un **contenedor**, no una máquina virtual. Varios contenedores comparten una máquina.
- Las 4 máquinas virtuales forman un solo grupo con Docker Swarm, que reparte los contenedores. **[P]**
- Se construye por fases, con un subagente por microservicio y otro que revisa. **[P]**

## 2. ¿Y si hicieran falta 100 máquinas virtuales?

Un microservicio no necesita una máquina propia. La máquina virtual carga un sistema operativo completo; el contenedor comparte el del anfitrión y solo lleva la aplicación. Por eso 100 microservicios caben en muchas menos de 100 máquinas.

| | 4 máquinas | 100 máquinas |
|---|---|---|
| Memoria, a 2 GB cada una | 8 GB | 200 GB |
| Disco, a 12 GB cada una | 48 GB | 1,2 TB |
| Pasos manuales, a 6 por máquina clonada | 24 | 600 |
| ¿Cabe en la PC de la guía (13,9 GB de RAM)? | Sí, con poco margen | No |

Las medidas por máquina salen de `docs/maquinas-virtuales.md`.

Si algún día la carga exige 100 máquinas, cambian tres cosas:

1. **Nadie las configura a mano.** Vagrant crea las máquinas de laboratorio y Ansible instala lo mismo en todas. Agregar una es agregar una línea al inventario.
2. **Nadie decide a mano dónde va cada contenedor.** Swarm recibe "quiero 5 copias de agenda" y las reparte. Si una máquina cae, levanta esas copias en otra.
3. **Las máquinas están en varios servidores o en la nube.** En una sola PC, si la PC se apaga se pierden todas.

Swarm necesita 3 administradores para tolerar la caída de uno, y Docker recomienda no pasar de 7. En un grupo de 100 máquinas habría de 3 a 7 administradores y el resto serían trabajadoras.

**Huellitas no necesita 100.** El equilibrio es de 254 reservas al mes (sección 13) y el informe presupuesta un servidor de 4 GiB con PostgreSQL aparte (sección 12.1). Se agregan copias o máquinas cuando una medición lo pida, por ejemplo si la consulta de cupos supera 2 segundos en el percentil 95 (RNF-06).

## 3. Los microservicios

El informe exige que cada servicio escriba solo sus datos (sección 37). El corte sigue los esquemas de la sección 52: ninguno tiene claves foráneas hacia otro, así que se pueden separar sin romper relaciones.

| Servicio | Módulos | Esquemas | Tablas | Spec |
|---|---|---|---|---|
| `red` | RED, CLI | `red`, `captacion` | 10 | 002, 003 |
| `agenda` | RES | `agenda` | 10 | 004 |
| `cobros` | PAG, LIQ | `finanzas` | 10 | 005, 008 |
| `cuidado` | CUI | `cuidado` | 5 | 006 |
| `soporte` | ATN | `soporte` | 6 | 007 |
| `datos` | DAT | `analitica`, `calidad` | 6 y 1 vista | 009 |
| `gobierno` | TEC | `gobierno` | 4 | 001 |
| `direccion` | DIR | `direccion` | 3 | 010 |
| **Piloto** | 10 | 10 | **54** | |
| `comercial` (después) | MEM, ALI, TIE | `comercial` | 20 | 021 en adelante |
| `expansion` (después) | EXP | `expansion` | 4 | 021 en adelante |
| **Total** | 14 | 12 | **78** | |

RED y CLI quedan juntos porque sus tablas dependen de `red.cuenta`. PAG y LIQ quedan juntos porque la liquidación tiene claves foráneas hacia `pago` y `reembolso`. Separarlos obligaría a rehacer el modelo.

**Una sola base al inicio. [P]** Un PostgreSQL con un esquema y un usuario por servicio. El usuario de `cuidado` no puede leer ni escribir en `agenda`. Si un servicio crece, su esquema se muda a otra base sin cambiar a los demás.

**Inicio de sesión. [P]** Lo atiende `red`, porque las cuentas están en `red.cuenta`. Entrega una sesión firmada; cada servicio comprueba la firma y que el dato pedido pertenezca a esa cuenta.

## 4. Cómo se comunican

- **Consulta que se necesita en el momento:** llamada HTTP con tiempo límite. Ejemplo: `agenda` pregunta a `red` si la sede está habilitada.
- **Algo que ya ocurrió:** evento. El servicio guarda el cambio y el evento en la misma transacción (tabla `evento_salida`) y un proceso lo publica en Redis Streams **[P]**.
- **Un evento no se puede perder.** Hoy Redis funciona sin guardar en disco y borra datos si se llena, lo que sirve para caché pero no para eventos. Se usa otra instancia, con guardado en disco (AOF) y sin borrado automático. El receptor confirma cada evento, y una revisión diaria compara `evento_salida` con lo recibido y reenvía lo que falte. **[P]**
- **Un evento puede llegar dos veces.** Quien lo recibe guarda su identificador y no repite el efecto.

El informe nombra los eventos que publica cada módulo, pero no quién los recibe. Esta es la propuesta **[P]**:

| Evento | Publica | Recibe | Efecto |
|---|---|---|---|
| SedeSuspendida | `red` | `agenda` | Deja de ofrecer cupos y lista las reservas por revisar |
| PagoConfirmado | `cobros` | `agenda` | Intenta confirmar la reserva (ver el caso difícil) |
| RetencionVencida | `agenda` | `cobros` | Marca vencido el intento. Un aviso posterior de la pasarela se registra igual |
| ReservaConfirmada | `agenda` | `cuidado`, `datos` | Prepara la jornada y alimenta indicadores |
| ReservaCancelada | `agenda` | `cobros`, `soporte`, `cuidado`, `datos` | Revisa la devolución y retira la jornada |
| JornadaIniciada | `cuidado` | `agenda` | La reserva pasa a en curso y ya no se cancela por la vía normal |
| JornadaCerrada **[P]** | `cuidado` | `agenda` | Registra la salida y completa la reserva (RF-22) |
| ReservaCompletada **[P]** | `agenda` | `red`, `cobros`, `datos` | Atribuye el canal de la primera reserva y permite liquidar |
| ReportePublicado | `cuidado` | `datos` | Mide la puntualidad del reporte |
| ReembolsoConfirmado | `cobros` | `soporte`, `datos` | Actualiza el caso |

Una reserva entra a liquidación cuando está completada **y** su cobro está conciliado (RF-32). El reporte pendiente se muestra aparte y no bloquea el pago al aliado.

### El caso difícil: pago y cupo

Son dos servicios, así que no hay una sola transacción. `agenda` tiene la última palabra sobre el cupo:

1. **Retener.** En una transacción, `agenda` bloquea las franjas siempre en el mismo orden, vuelve a contar lo asignado y escribe la retención (sección 40.5). Eso protege el último cupo.
2. **Cobrar.** Antes de crear el intento, `cobros` pregunta a `agenda` el importe y si la retención sigue vigente.
3. **Avisar.** `cobros` guarda el aviso de la pasarela y publica PagoConfirmado con la hora de captura.
4. **Decidir.** `agenda` bloquea la fila de la reserva, la misma que bloquea el proceso que vence retenciones, y vuelve a comprobar que la sede esté habilitada:
   - Retenida y pagada a tiempo: confirma y publica ReservaConfirmada.
   - Pagada a tiempo, pero el evento llegó tarde: confirma solo si todavía hay cupo. **[P]**
   - Pagada tarde, cancelada, con sede pausada o sin cupo: no confirma y publica **PagoNoAplicado [P]**.
5. **Resolver.** Con PagoNoAplicado, `cobros` abre una diferencia para que Finanzas la resuelva (RF-28). El pago queda registrado y el cupo no se vende dos veces.

### Lo que falta en el SQL del informe

- `PagoNoAplicado`, `JornadaCerrada` y `ReservaCompletada` no están en la lista de eventos.
- `calidad`, `gobierno`, `direccion` y `expansion` publican eventos pero no tienen tabla `evento_salida`.
- Solo `analitica` tiene `evento_procesado`. La necesitan también los servicios que reciben eventos.
- La especificación 006 propone además `cuidado.jornada`.

## 5. Las 4 máquinas virtuales

Hoy el repositorio documenta 2 máquinas en una guía y 3 en otra, con direcciones que se contradicen. Se unifica así **[P]**, conservando las direcciones de `despliegue-vm/`:

| Máquina | Dirección | Papel en Swarm | Qué corre |
|---|---|---|---|
| `vm-web` | 192.168.56.11 | Administradora | Entrada web y copias de servicios |
| `vm-api` | 192.168.56.12 | Administradora | Copias de servicios |
| `vm-db` | 192.168.56.13 | Trabajadora | PostgreSQL y Redis, fijos aquí |
| `vm-api2` | 192.168.56.14 | Administradora | Copias de servicios |

- `agenda` y `cobros` arrancan con 2 copias; los demás, con 1.
- PostgreSQL no se mueve de máquina: si se moviera, arrancaría con un volumen vacío. Se fija con una etiqueta y se respalda a diario. El objetivo propuesto en RNF-07 es perder como máximo 24 h de datos y recuperarse en 4 h.
- Solo la entrada web se publica hacia afuera. Hoy la API y la base también lo están.
- Las claves van en secretos de Swarm. Hoy `postgres/postgres` está escrito en varios archivos.
- Las imágenes se construyen en GitHub Actions y se guardan en un registro, porque Swarm no construye.

**Qué tolera:** la caída de una administradora. Si cae `vm-web`, se entra por la dirección de otra máquina, porque Swarm publica el puerto en todas; la dirección no cambia sola.

**Qué no tolera:** la caída de `vm-db` o de la PC, porque todo vive en ella.

**Es un laboratorio, no producción.** Para el piloto real, el informe pide PostgreSQL administrado en la nube (secciones 12.1 y 37.8).

**Por qué Swarm y no Kubernetes:** viene incluido en Docker y reutiliza gran parte del Compose actual. k3s pide 2 GB solo para cada nodo servidor, que es todo lo que tiene cada máquina. Si el curso exige Kubernetes, cambian los archivos de despliegue y no los servicios.

Hay que adaptar el Compose: Swarm ignora `build` y `restart`, no admite `container_name` y no espera con `depends_on` a que otro servicio esté listo.

## 6. Fases

| Fase | Qué se construye | Termina cuando |
|---|---|---|
| 0 · Base | Constitución nueva, SQL en migraciones, cuentas e inicio de sesión de `red`, `gobierno`, grupo de 4 máquinas | Un servicio de prueba sigue respondiendo al apagar una administradora |
| 1 · Reserva | El resto de `red` y luego `agenda` | Dos dueños piden el último cupo a la vez y solo uno lo obtiene |
| 2 · Cobro | `cobros` (parte PAG) | Un aviso repetido no cobra dos veces y un pago tardío va a conciliación |
| 3 · Cuidado | `cuidado` y `soporte`, a la vez | El dueño ve su reporte y otra cuenta no puede |
| 4 · Cierre | `cobros` (parte LIQ), `datos` y `direccion`, a la vez | La liquidación cuadra con los pagos de prueba |
| 5 · Pruebas | Carga, caída de máquinas y restauración | Se restaura un respaldo dentro del objetivo de 4 h |

Es el mismo orden del cronograma de la sección 37.2. Los 60 casos tácticos y estratégicos (specs 011 a 020) son tableros: se hacen desde la fase 4, cuando existen los datos que consultan, sin retrasar el piloto.
 En cada fase, las pantallas que ya existen dejan de usar `dominio.js` y pasan a llamar a la API. Las 15 pruebas de la interfaz sirven como lista de reglas que cada servicio debe cumplir.

**Antes de programar**, las reglas de la sección 4 ya se ponen a prueba en el [laboratorio de fallos](../docs/laboratorio-fallos.md), con caídas, mensajes perdidos y repetidos.

## 7. Trabajo con subagentes

| Papel | Qué hace | Definición |
|---|---|---|
| Coordinador | La sesión principal. Reparte, une y ejecuta las pruebas de punta a punta | No se delega |
| Constructor | Un subagente por microservicio. Solo toca la carpeta de su servicio | `.claude/agents/constructor-microservicio.md` |
| Revisor | Otro subagente, sin permiso para editar. Busca fallos antes de la revisión humana | `.claude/agents/revisor-microservicio.md` |

Reglas:

1. **Primero el contrato.** El coordinador escribe `specs/NNN/contracts/` antes de lanzar constructores. Así dos servicios avanzan a la vez sin esperarse.
2. **Una carpeta, un constructor.** Nunca dos subagentes sobre los mismos archivos.
3. **Máximo 3 a la vez**, y solo cuando las dependencias lo permiten: fases 3 y 4.
4. **El revisor no reemplaza a la persona.** La revisión cruzada de la sección 37.2 sigue siendo obligatoria.
5. **Los tokens se gastan donde rinden:** contratos, pruebas de concurrencia y revisión. Repetir la misma lectura en varios subagentes gasta más y no mejora el resultado.

Cada servicio vive en `servicios/<nombre>/` con su `Dockerfile`, código, migraciones y pruebas.

## 8. Decisiones que debe tomar el equipo

1. **Constitución.** La actual describe el prototipo de créditos: solo consultas, sin inicio de sesión y sin más servicios. Construir este plan la incumple. Propuesta de principios nuevos: cada servicio escribe solo su esquema; PostgreSQL decide el cupo y Redis solo acelera; todo efecto se puede reintentar sin duplicarse; el reporte solo lo abre su dueño; ninguna clave en el repositorio; prueba antes del código.
2. **Numeración.** `specs/001` la usa el prototipo y el informe la reserva para fundaciones. Propuesta: renombrar la del prototipo a `specs/prototipo-clientes-creditos`.
3. **SQL base.** El informe lo menciona, pero no está en el repositorio. Sin él no empieza la fase 0.
4. **Tablas nuevas.** Aprobar las de la sección 4.
5. **Swarm o Kubernetes.** Confirmar con el docente si exige uno.

## 9. Qué no está comprobado

- La memoria que usarán 8 servicios en estas máquinas. Se mide en la fase 0 con el servicio de prueba.
- El plan no se ha ejecutado en máquinas virtuales reales.

## Fuentes técnicas

- [Administrar un grupo Swarm](https://docs.docker.com/engine/swarm/admin_guide/) y [nodos](https://docs.docker.com/engine/swarm/how-swarm-mode-works/nodes/)
- [Desplegar con `docker stack`](https://docs.docker.com/engine/swarm/stack-deploy/), [servicios](https://docs.docker.com/engine/swarm/services/) y [secretos](https://docs.docker.com/engine/swarm/secrets/)
- [Requisitos de k3s](https://docs.k3s.io/installation/requirements)
- [Vagrant con varias máquinas](https://developer.hashicorp.com/vagrant/docs/multi-machine) y [módulos de Ansible para Docker](https://docs.ansible.com/ansible/latest/collections/community/docker/index.html)
