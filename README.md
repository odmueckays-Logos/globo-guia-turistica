# Globo guía turística

Dices un país, un globo terráqueo real gira hacia su continente y en la pantalla un planeta 3D
vuela hasta él, lo ilumina y muestra su guía turística. Reconoce los 193 países miembros de la ONU.

![Vanuatu iluminado de día mientras el resto del planeta está de noche](docs/pantalla.jpg)

## Qué necesita

- **Hardware:** ESP32, driver ULN2003 y motor 28BYJ-48 (IN1-4 en D32, D33, D25 y D26).
- **Computadora:** Windows con [Node.js](https://nodejs.org) y Microsoft Edge. No hay que instalar paquetes.
- **Arduino IDE** con el soporte para ESP32. Se compiló con la versión 4.0.0-alpha1.
- **Internet** para la voz, las fotos y las banderas. El resto funciona sin conexión.

## Cómo se usa

1. Sube al ESP32 uno de los programas de `firmware/`.
2. Ejecuta `npm run preparar` una vez. Descarga unos 124 MB de imágenes satelitales, para ver los países
   de cerca aunque no haya internet.
3. Doble clic en `iniciar.bat`.
4. Pulsa **Conectar globo**, elige el puerto y toca el micrófono.
5. En **Ángulos**, mide dónde queda cada continente en tu globo.

Los detalles están en [LEEME.txt](LEEME.txt), y la lista para exponerlo en [PRESENTACION.txt](PRESENTACION.txt).

## Qué hay en cada carpeta

| Carpeta | Contenido |
|---|---|
| `web/` | La página: planeta 3D, voz, conexión con el globo y datos de los países |
| `servidor.js` | Servidor local; guarda los ángulos y las imágenes satelitales |
| `firmware/globo_guia/` | Programa del ESP32 por cable USB |
| `firmware/globo_guia_bluetooth/` | El mismo programa, también por Bluetooth; es el que usa la tablet |
| `tableta/` | App para la tablet: funciona sin computador ni internet ([cómo se arma](tableta/LEEME.md)) |
| `codigos_originales/` | Los primeros códigos del motor, de donde salió el proyecto |
| `respaldo_web_mapa2d/` | Primera versión de la página, con mapa plano |
| `herramientas/` | Descarga de imágenes y generación del mapa |
| `pruebas/` | Pruebas automáticas: `npm test` |

Las decisiones de diseño están en [DISENO.md](DISENO.md).

## Créditos

- Imágenes de la Tierra: NASA (Blue Marble y luces nocturnas VIIRS, por GIBS).
- Fotos: Wikipedia y Wikimedia Commons; cada una muestra su crédito en la página y en la tablet.
- Voz sin internet en la tablet: [Vosk](https://alphacephei.com/vosk/) (licencia Apache 2.0).
- Banderas: flagcdn.com.
- Contornos de los países: Natural Earth.
- [Three.js](https://threejs.org) (licencia MIT) y letras Alegreya (licencia OFL); sus licencias van incluidas.
