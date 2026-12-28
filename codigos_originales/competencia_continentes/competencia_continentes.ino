// GLOBO COMPETENCIA - UN BOTÓN POR CONTINENTE
// ESP32 + ULN2003 + 28BYJ-48 + switches pulsadores
// Presionas el botón de un continente y el globo gira a su ángulo.
// Recuerda la posición aunque se apague.
//
// Monitor Serial (opcional, 115200, "Nueva linea"):
//   j 5  -> mover 5° para alinear (j -2 para atrás)
//   z    -> donde está ahora es América (0°)

#include <Preferences.h>   // viene con el ESP32

const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const int   RETARDO      = 2500;              // us entre pasos
const int   HOLGURA      = 64;                // juego de engranajes (~5.6°)

// ---------- CONTINENTES ----------
// Cada switch: un pin al GPIO de la tabla, el otro a GND.
// Mide los ángulos con angulo_serial (con América en 0°).
struct Continente { const char* nombre; int pin; float grados; };
Continente CONT[] = {
  {"America", 27,   0},
  {"Europa",  14,  90},   // <-- medir
  {"Africa",  13, 120},   // <-- medir
  {"Asia",    18, 180},   // <-- medir
  {"Oceania", 19, 250},   // <-- medir
};
const int N = sizeof(CONT) / sizeof(CONT[0]);

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

Preferences mem;
long pos  = 0;   // posición en pasos
int  fase = 0;
int  reposo[N];  // cómo lee cada botón sin presionar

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

void irAGrados(float g) {
  long objetivo = lround(g * PASOS_VUELTA / 360.0);
  bobinas(SEC[fase]);
  if (objetivo < pos) while (pos > objetivo - HOLGURA) paso(-1);  // se pasa un poco...
  while (pos < objetivo) paso(1);                                  // ...y siempre llega avanzando
  bobinas(0);                                                      // apaga el motor
  mem.putLong("pos", pos);                                         // guarda
  mem.putInt("fase", fase);
}

float grados() { return pos * 360.0 / PASOS_VUELTA; }

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 4; i++) pinMode(PINES[i], OUTPUT);

  mem.begin("competencia");
  pos  = mem.getLong("pos", 0);
  fase = mem.getInt("fase", 0);
  bobinas(SEC[fase]); delay(100); bobinas(0);   // acomoda el rotor en su fase

  for (int i = 0; i < N; i++) pinMode(CONT[i].pin, INPUT_PULLUP);
  delay(50);
  for (int i = 0; i < N; i++) reposo[i] = digitalRead(CONT[i].pin);   // sirve para NC o NA

  Serial.printf("\nListo. Posicion: %.1f grados\n", grados());
}

void loop() {
  // ---------- BOTONES ----------
  for (int i = 0; i < N; i++) {
    if (digitalRead(CONT[i].pin) != reposo[i]) {             // cambió = presionado
      delay(30);                                             // antirrebote
      if (digitalRead(CONT[i].pin) != reposo[i]) {
        Serial.printf("%s -> %.1f grados\n", CONT[i].nombre, CONT[i].grados);
        irAGrados(CONT[i].grados);
        while (digitalRead(CONT[i].pin) != reposo[i]) delay(10);   // espera a que lo sueltes
      }
    }
  }

  // ---------- SERIAL (para alinear) ----------
  if (Serial.available()) {
    String t = Serial.readStringUntil('\n');
    t.trim();
    if (t == "z") {
      pos = 0;
      mem.putLong("pos", pos);
      Serial.println("Cero definido: aqui es America.");
    } else if (t.startsWith("j ")) {
      irAGrados(grados() + t.substring(2).toFloat());
      Serial.printf("Posicion: %.1f grados\n", grados());
    }
  }
}
