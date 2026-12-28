// GLOBO GUÍA TURÍSTICA - RECIBE EL ÁNGULO DESDE LA COMPUTADORA
// ESP32 + ULN2003 + 28BYJ-48
// La página web manda el ángulo del continente por USB y el globo gira ahí.
// Recuerda la posición aunque se apague (al conectar el USB el ESP32 se puede reiniciar).
//
// Comandos (115200, "Nueva linea"):
//   120  -> ir a 120°
//   j 5  -> mover 5° para alinear (j -2 para atrás)
//   z    -> donde está ahora es 0°
//   ?    -> decir la posición

#include <Preferences.h>   // viene con el ESP32

const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const int   RETARDO      = 2500;              // us entre pasos
const int   HOLGURA      = 64;                // juego de engranajes (~5.6°)

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

Preferences mem;
long pos  = 0;   // posición en pasos
int  fase = 0;

void bobinas(byte b) {
  for (int i = 0; i < 4; i++) digitalWrite(PINES[i], bitRead(b, 3 - i));
}

void paso(int dir) {
  fase = (fase + dir + 8) % 8;
  pos += dir;
  bobinas(SEC[fase]);
  delayMicroseconds(RETARDO);
  if (pos % 256 == 0) delay(1);   // evita que el ESP32 se reinicie
}

void guardar() {
  mem.putLong("pos", pos);
  mem.putInt("fase", fase);
}

void irAPasos(long objetivo) {
  if (objetivo == pos) return;
  bobinas(SEC[fase]);
  if (objetivo < pos) while (pos > objetivo - HOLGURA) paso(-1);  // se pasa un poco...
  while (pos < objetivo) paso(1);                                  // ...y siempre llega avanzando
  bobinas(0);                                                      // apaga el motor
  guardar();
}

long aPasos(float g) { return lround(g * PASOS_VUELTA / 360.0); }

// La página espera esta línea para saber que el globo ya llegó. No cambies el texto.
void avisar() { Serial.printf("Posicion: %.1f grados\n", pos * 360.0 / PASOS_VUELTA); }

// Convierte texto a número solo si TODO el texto es un número
bool leerNumero(const String& t, float& g) {
  if (t.length() == 0) return false;
  char* fin;
  g = strtof(t.c_str(), &fin);
  return *fin == '\0' && isfinite(g) && fabsf(g) <= 360;
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(100);
  for (int i = 0; i < 4; i++) pinMode(PINES[i], OUTPUT);

  mem.begin("globo");
  pos  = mem.getLong("pos", 0);
  fase = mem.getInt("fase", 0);
  bobinas(SEC[fase]); delay(100); bobinas(0);   // acomoda el rotor en su fase

  Serial.println("\nListo.");
  avisar();
}

void loop() {
  if (!Serial.available()) return;
  String t = Serial.readStringUntil('\n');
  t.trim();
  if (t.length() == 0) return;

  float g;
  if (t == "z") {
    pos = 0;
    guardar();
  } else if (t.startsWith("j ") && leerNumero(t.substring(2), g)) {
    irAPasos(pos + aPasos(g));
  } else if (leerNumero(t, g)) {
    irAPasos(aPasos(g));
  } else if (t != "?") {
    Serial.println("No entendi. Manda un angulo entre -360 y 360, j 5, z o ?");
  }
  avisar();
}
