# Globo guía en la tablet, sin computador

Aprobado por el usuario el 28 de diciembre de 2026.

## Intención
Que el proyecto sea una sola máquina: tablet + ESP32 + globo. Nada depende del computador ni de internet.
El efecto 3D es lo que más valora el usuario: se optimiza sin perderlo.

## Aparato (leído por ADB)
Samsung Galaxy Tab A 7.0 SM-T280, LineageOS con Android 7.1.2 (API 25), armeabi-v7a, 1,45 GB de memoria,
Mali-400 MP con OpenGL ES 2.0 (texturas ETC1), pantalla 1280x800, 2,1 GB libres, WebView 88 y ningún
reconocedor de voz. La web actual usa Three.js r186, que exige WebGL 2.

## Enfoques
1. Adaptar la página en un WebView: reutiliza código, pero gasta memoria y potencia que faltan.
2. Vídeos grabados: fluido, sin interacción.
3. **Elegido:** app Android propia con OpenGL ES 2.0 y las imágenes calculadas antes en el computador.

## Qué hace
- Planeta 3D que gira con el dedo, vuela al país, anochece y deja el país iluminado.
- Voz sin internet (Vosk, vocabulario limitado a los países) y lista para elegir a mano.
- Guía de los 193 países con fotos y banderas guardadas, adaptada a 7 pulgadas.
- Bluetooth automático con el ESP32 (alternativa: USB con adaptador OTG). Ángulos editables en la tablet.
- Pantalla completa, siempre encendida.

## Límites
- Meta: 30 cuadros por segundo en movimiento. Si no llega, baja la resolución solo al moverse.
- La versión del computador no se modifica.
- El ESP32 necesita su propia alimentación de 5 V.
- El encoder queda fuera.

## Orden
Primero una app de prueba con lo dudoso: fluidez, micrófono y Bluetooth. El plan se escribe con esos resultados.

## Resultados de la app de prueba (28 de diciembre de 2026)
Medido en la tablet a resolución completa (1280x800):
- **Planeta:** 50 a 57 cuadros por segundo en los vuelos, peor cuadro 25 a 43 ms; memoria de la app 121 MB.
- **Voz (Vosk):** 1156 de 1158 audios sintéticos bien en el computador; 59 de 59 en la tablet, a 0,61 del tiempo real.
  El micrófono graba. Con una persona hablando reconoció «Ecuador»; falta probar con ruido.
- **Bluetooth:** encuentra «Globo», se conecta sin código y el globo confirmó 0,0 (Ecuador) y -185,0 (Fiyi).
- Arranque: planeta en 1,5 s y voz en 5 s; la primera vez copia el modelo (2,4 s más).

Por pulir: línea oscura punteada entre el planeta y la atmósfera; contornos de islas borrosos fuera de la zona del país.
Estado al 29-12-2026: app completa y probada en la tablet con los 193 países, la voz y el globo real. No se hizo el cierre como quiosco: el botón de inicio de Android sigue saliendo de la app.

Armar e instalar: `node tableta/horno/hornear.js` y después `node tableta/armar.js --instalar`.
`tableta/externo/` (Vosk 0.3.47, JNA 5.13.0, modelo vosk-model-small-es-0.42) y `tableta/horneado/` no van en git.
