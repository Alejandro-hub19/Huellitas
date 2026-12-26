# Laboratorio de fallos

Una historia de seis pasos que muestra qué pasa con una reserva cuando algo falla. Cada casa es una máquina virtual y cada etiqueta dentro, un contenedor. Al final hay un modo libre para experimentar.

Se abre en `web/huellitas/laboratorio.html`, o en http://localhost:8080/huellitas/laboratorio.html con Docker.

## La idea

En un sistema con varios servicios, los peores errores aparecen una vez cada mil y no se pueden repetir. Aquí todo el azar sale de un número, el **número del experimento**. El mismo número produce los mismos fallos en el mismo orden, así que un error encontrado una vez se puede repetir siempre y compartir con un enlace.

La técnica se llama **simulación determinista**. No la inventamos: la base de datos [FoundationDB la usa para probarse](https://apple.github.io/foundationdb/testing.html). Lo propio de Huellitas es aplicarla al plan **antes** de programar los servicios, y mostrarla de una forma que cualquiera entiende.

## La historia, en cinco minutos

| Paso | Qué se ve | Qué decir |
|---|---|---|
| 1. Una reserva | Toby pide lugar, paga y la guardería se entera | Varios servicios se avisan con mensajes |
| 2. Se apaga una máquina | Tocas una casa y su trabajo pasa a otra | Docker Swarm vuelve a encender los contenedores |
| 3. El último lugar | Entran dos mascotas donde cabe una | Falta bloquear el cupo en una transacción |
| 4. El mensaje repetido | A Toby le cobran dos veces | Falta reconocer el identificador del mensaje |
| 5. El mensaje perdido | Pagan y nadie se entera | Falta guardar el evento junto al cambio e insistir |
| 6. Cien máquinas | Apagas diez de golpe y todo sigue | Nadie decide a mano dónde va cada contenedor |

En los pasos 3, 4 y 5 el fallo aparece porque se quitó una protección. El botón **Activar la protección y repetir** vuelve a vivir lo mismo, con los mismos golpes, y esta vez sale bien.

## Modo libre

**Experimentar** permite quitar protecciones, apagar casas y cambiar los números. Al quitar una protección, el laboratorio busca solo un caso que falle y lo **reduce**: quita mascotas, apagones y mensajes perdidos hasta dejar un ejemplo pequeño. **Copiar enlace** guarda ese experimento exacto.

En cada experimento se comprueba que:

- no haya más mascotas que lugares;
- nada se reserve, cobre, revise ni prepare dos veces;
- todo pago termine en una reserva o en revisión, y toda reserva confirmada llegue a la guardería;
- un pago fuera de plazo no confirme.

## Límites

- Simula el plan, no los servicios reales, que aún no existen. Cuando se programen, estos mismos casos servirán como pruebas.
- Cubre reservar, pagar, confirmar y preparar la jornada. No cubre cancelaciones, devoluciones ni liquidaciones.
- La base de datos y la cola no se caen ni pierden datos. Es el punto débil conocido del plan.
- Cada mensaje se procesa completo o nada, y la consulta entre `cobros` y `agenda` nunca falla. En los servicios reales eso habrá que probarlo.
- Probar miles de experimentos sin fallos da confianza, pero no demuestra que no exista ninguno.

El motor está en `web/huellitas/caos.js` y sus pruebas en `web/pruebas/caos.test.js`.
