// ÁNGULO DESDE EL MONITOR SERIAL
// ESP32 + ULN2003 + 28BYJ-48
// Monitor Serial: 115200, "Nueva linea". Escribe un ángulo (ej: 90) y Enter.
// Al encender, donde esté el motor es 0°.
// Sirve también para medir el ángulo de cada continente.

const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const int   RETARDO      = 2500;              // us entre pasos

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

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
  delay(300);
  Serial.println("Listo. Posicion = 0 grados. Escribe un angulo:");
}

void loop() {
  if (!Serial.available()) return;

  String t = Serial.readStringUntil('\n');
  t.trim();
  if (t.length() == 0) return;

  // Solo números (evita que una letra mande el motor a 0)
  if (!(isDigit(t[0]) || t[0] == '-' || t[0] == '.')) {
    Serial.println("Escribe solo un numero, ej: 90");
    return;
  }

  float g = t.toFloat();
  Serial.printf("Yendo a %.1f grados...\n", g);
  irAGrados(g);
  Serial.printf("Posicion: %ld pasos | %.1f grados\n", pos, pos * 360.0 / PASOS_VUELTA);
}
