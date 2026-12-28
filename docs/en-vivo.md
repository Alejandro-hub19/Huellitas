# Huellitas en vivo

El cuidador toca una actividad en su teléfono y el dueño la ve al momento en el suyo.

## Cómo encenderlo

1. Instala Node.js 20 o superior, si no lo tienes.
2. Abre `web/Iniciar Huellitas.cmd` con doble clic. En Linux o Mac: `node web/servidor.js`.
3. La primera vez, Windows pregunta si Node puede usar la red. Permite solo **redes privadas**.
4. Se abre la página con las dos pantallas y un código QR. Escanéalo con un teléfono del mismo wifi.

Los datos viven en la memoria del programa: al cerrar la ventana se borran.

**Si el teléfono no entra**: muchas redes de universidad no dejan que los equipos se hablen entre sí. Comparte internet desde un teléfono, conecta ahí la computadora y los demás teléfonos, y vuelve a abrir el archivo.

## Para exponerlo, en tres minutos

| Qué haces | Qué se ve |
|---|---|
| Muestras las dos pantallas | El cuidador a la izquierda y la dueña en el centro |
| Tocas **Alimentación** y **Registrar** | Canela empieza a comer en la otra pantalla |
| Pides que alguien escanee el QR | Su teléfono se suma y el contador de pantallas sube |
| Escribes el resumen y tocas **Publicar reporte** | A la dueña le aparece **Ver la historia de Canela** |
| Abres la historia | El día completo en unos 20 segundos |

## Cómo funciona

- `web/servidor.js` guarda un solo estado con un número de versión y avisa a las pantallas cuando cambia (*Server-Sent Events*).
- Cada cambio dice de qué versión partió. Si otra pantalla se adelantó, el servidor lo rechaza, la página toma lo nuevo y vuelve a aplicar la misma regla. Por eso, si dos personas piden el último cupo, solo una lo consigue. Se llama *control de concurrencia optimista*.
- Cada cambio lleva un identificador. Si la respuesta se pierde y se reenvía, no se aplica dos veces.
- El QR se dibuja en la propia página, sin librerías ni servicios externos.

## Límites

- Es una demostración con datos ficticios, no uno de los microservicios del plan.
- El código del QR decide quién entra, pero los permisos de cada perfil se revisan en el navegador. En los servicios reales debe revisarlos el servidor.
- Va por `http`, sin cifrar. No uses datos ni fotos personales.
