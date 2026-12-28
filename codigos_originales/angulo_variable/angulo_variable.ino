// ÁNGULO DESDE UNA VARIABLE
// ESP32 + ULN2003 + 28BYJ-48
// Cambia ANGULO, sube el código y el motor va a ese ángulo.
// Recuerda dónde quedó, así que el siguiente ángulo es absoluto:
//   ANGULO = 90  -> sube -> va de 0 a 90
//   ANGULO = 180 -> sube -> va de 90 a 180

#include <Preferences.h>   // viene con el ESP32

const float ANGULO       = 90;      // <-- CAMBIA ESTO Y VUELVE A SUBIR
const bool  DEFINIR_CERO = false;   // true = donde está ahora es 0° (no se mueve). Luego vuelve a false

const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const int   RETARDO      = 2500;              // us entre pasos

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

Preferences mem;
long pos  = 0;   // posición en pasos
int  fase = 0;

void bobinas(byte b) {
  for (int i = 0; i < 4; i++) digitalWrite(PINES[i], bitRead(b, 3 - i));
}

void irAGrados(float g) {
  long objetivo = lround(g * PASOS_VUELTA / 360.0);
  while (pos != objetivo) {
    int dir = (objetivo > pos) ? 1 : -1;
    fase = (fase + dir + 8) % 8;
    pos += dir;
    bobinas(SEC[fase]);
    delayMicroseconds(RETARDO);
  }
  bobinas(0);   // apaga el motor
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 4; i++) pinMode(PINES[i], OUTPUT);

  mem.begin("variable");
  pos  = mem.getLong("pos", 0);
  fase = mem.getInt("fase", 0);
  delay(500);

  if (DEFINIR_CERO) {
    pos = 0;
    Serial.println("Cero definido aqui. Cambia DEFINIR_CERO a false y vuelve a subir.");
  } else {
    Serial.printf("Estaba en %.1f grados, voy a %.1f\n", pos * 360.0 / PASOS_VUELTA, ANGULO);
    irAGrados(ANGULO);
    Serial.printf("Llegue: %ld pasos | %.1f grados\n", pos, pos * 360.0 / PASOS_VUELTA);
  }

  mem.putLong("pos", pos);     // guarda para la próxima vez que subas el código
  mem.putInt("fase", fase);
}

void loop() {
  // no hace nada: el movimiento ocurre una sola vez al encender
}
