# Globo guía turística: diseño

**Para qué:** dices un país frente a la computadora, el globo gira al continente de ese país
y la pantalla muestra su guía turística.

## Decidido con Omar
- El globo apunta al **continente** (5 ángulos). Omar mide los ángulos.
- Se reconocen los **193 países miembros de la ONU**.
- La información va en la pantalla; el globo solo señala.
- Hardware: ESP32 + ULN2003 + 28BYJ-48 (IN1-4 = D32, D33, D25, D26), por cable USB.

## Decisiones técnicas (mías, se pueden cambiar)
- Página web local en Edge o Chrome: trae reconocimiento de voz y acceso al puerto USB sin instalar nada.
- El micrófono se enciende una vez y sigue escuchando. También se puede escribir el país.
- La computadora guarda los ángulos (`angulos.json`) y manda solo el número, por ejemplo `120`.
  Es el mismo formato que ya usa `angulo_serial`.
- La pantalla muestra un planeta 3D (Three.js) que vuela al país exacto, porque el globo solo llega al continente.
- Idea visual: el país elegido queda **de día** y el resto del planeta **de noche**, con sus luces reales.
  Un solo color de acento (dorado), letra Alegreya y Alegreya Sans, todo guardado en la carpeta.
- Imágenes: NASA (Blue Marble y luces nocturnas VIIRS). Las de cerca las pide `servidor.js` y las guarda en `cache/`.
- `web/pintor.js` dibuja en un hilo aparte: hacerlo en la página trababa el vuelo más de 2 segundos.
- Los países diminutos llevan un foco de luz, porque su forma no se distingue.
- Continentes según la clasificación de la ONU (Rusia = Europa; Turquía y Chipre = Asia).

## Caminos considerados
1. **Página web local** (elegido): menos piezas y nada que instalar. La voz necesita internet.
2. Programa en Python con voz sin internet: pesa más y reconoce peor los nombres de países.
3. Página servida por el ESP32: el navegador bloquea el micrófono en páginas sin HTTPS.

## Qué necesita internet
La voz, las fotos (Wikipedia) y las banderas. El planeta 3D, los textos y el globo funcionan sin él.

## Comprobado
- Los 193 países en Edge a 1366×768: sin errores ni textos cortados. Unos 140 cuadros por segundo en la computadora de Omar.
- La conexión, con un ESP32 simulado. Falta probar con el motor y el micrófono reales.
- Títulos de las fotos revisados con Wikipedia, y capitales y monedas con Wikidata (diciembre de 2026).
- Los textos turísticos (comida, época, datos curiosos) no tienen una revisión externa.

## Fuera de esta versión
Encoder: falta saber qué modelo es. Pines libres para uno I2C: D21 (SDA) y D22 (SCL).
