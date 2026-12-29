# Globo guía en la tablet

App para la Samsung Galaxy Tab A 7.0 (SM-T280). Funciona sin computador y sin internet: la tablet
muestra el planeta, escucha el país y mueve el globo por Bluetooth.

## Instalar
Descarga `GloboGuia.apk` desde la [última versión](https://github.com/odmueckays-Logos/globo-guia-turistica/releases/latest),
ábrela en la tablet y permite instalar apps de origen desconocido. Está hecha para tablets con procesador
ARM y Android 7; solo se ha probado en la SM-T280.

## Uso
1. Enchufa el globo (ESP32 con `firmware/globo_guia_bluetooth`) y abre **Globo guía** en la tablet.
2. Espera a que arriba a la derecha aparezca el punto verde. Se conecta sola, y si se corta vuelve a buscarlo.
3. Toca el micrófono y di un país. También puedes elegirlo en la lista o tocarlo en el planeta.
4. **Ver el mundo** vuelve al inicio. **Ángulos** cambia dónde queda cada continente; se guarda en la tablet.

El globo atiende a un aparato a la vez: cierra la página del computador antes de usar la tablet.

## Armar la app
Hace falta Node.js, Java 17, Python con Pillow y el SDK de Android 34 (plataforma y build-tools).

    npm run preparar                     imágenes de satélite (una vez)
    node tableta/horno/fotos.js          fotos con su licencia y banderas; Wikipedia limita la velocidad, tarda
    python tableta/horno/fotos.py        las ajusta al tamaño de la tablet
    node tableta/horno/hornear.js        ilumina los 193 países con el sombreador de la página
    node tableta/armar.js --instalar     arma GloboGuia.apk y la instala por USB

En `externo/` van, sin subirse a git: `jar/vosk.jar` y `lib/armeabi-v7a/libvosk.so` (vosk-android 0.3.47),
`jar/jna.jar` y `libjnidispatch.so` (JNA 5.13.0), `modelo/` (vosk-model-small-es-0.42, de alphacephei.com)
y `vocabulario.txt` (las palabras que conoce ese modelo, una por línea).

## Por qué va fluida
La Mali-400 no puede calcular la luz de cada punto. El computador la deja calculada en `horneado/`
y la tablet lee una o dos imágenes por punto: 50 cuadros por segundo a resolución completa.

## Pruebas desde el computador
    adb shell am start -n org.globo.guia/.Pantalla --es ir EC          va a un país (también mueve el globo)
    adb shell am start -n org.globo.guia/.Pantalla --ez volar true     vuela por los 193 y revisa imágenes y nombres
    adb shell am start -n org.globo.guia/.Pantalla --ez recorrer true  revisa que cada ficha entre completa
Los resultados salen en `adb logcat -s Globo`.
