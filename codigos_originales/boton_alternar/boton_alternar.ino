// BOTÓN -> MOVER EL MOTOR
// ESP32 + ULN2003 + 28BYJ-48 + switch pulsador
// Cada vez que presionas: va a ANGULO, la siguiente vuelve a 0, y así.

const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const int   BOTON        = 27;                // switch entre GPIO 27 y GND
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const float ANGULO       = 180;               // a dónde va al presionar
const int   RETARDO      = 2500;              // us entre pasos

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

long pos  = 0;          // posición en pasos (al encender = 0)
int  fase = 0;
int  reposo;            // cómo lee el botón cuando NO está presionado
bool enAngulo = false;  // true = está en ANGULO, false = está en 0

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
  pinMode(BOTON, INPUT_PULLUP);

  delay(50);
  reposo = digitalRead(BOTON);   // sirve para switch cerrado (NC) o abierto (NA)
  Serial.println(reposo == LOW ? "Boton en reposo: LOW (switch cerrado)"
                               : "Boton en reposo: HIGH (switch abierto)");
}

void loop() {
  if (digitalRead(BOTON) != reposo) {             // cambió = presionado
    delay(30);                                    // antirrebote
    if (digitalRead(BOTON) != reposo) {
      enAngulo = !enAngulo;
      Serial.println(enAngulo ? "Presionado -> ANGULO" : "Presionado -> 0");
      irAGrados(enAngulo ? ANGULO : 0);
      while (digitalRead(BOTON) != reposo) delay(10);   // espera a que lo sueltes
    }
  }
}
