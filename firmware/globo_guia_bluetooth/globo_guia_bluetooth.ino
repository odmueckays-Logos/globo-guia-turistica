// GLOBO GUÍA TURÍSTICA - RECIBE EL ÁNGULO DESDE LA COMPUTADORA
// ESP32 + ULN2003 + 28BYJ-48
// Igual que globo_guia, pero además se conecta SIN CABLE por Bluetooth.
// En Windows se empareja una sola vez con el nombre "Globo". El cable USB sigue sirviendo.
// El LED azul de la placa se prende cuando la computadora está conectada por Bluetooth.
// Recuerda la posición aunque se apague (al conectar el USB el ESP32 se puede reiniciar).
//
// Comandos (115200, "Nueva linea"):
//   120  -> ir a 120°
//   j 5  -> mover 5° para alinear (j -2 para atrás)
//   z    -> donde está ahora es 0°
//   ?    -> decir la posición

#include <Preferences.h>       // vienen con el ESP32
#include <BluetoothSerial.h>

const char* NOMBRE       = "Globo";           // así aparece en el Bluetooth
const int   LED          = 2;
const int   PINES[4]     = {32, 33, 25, 26};  // IN1, IN2, IN3, IN4
const float PASOS_VUELTA = 4096.0;            // <-- tu valor calibrado
const int   RETARDO      = 2500;              // us entre pasos
const int   HOLGURA      = 64;                // juego de engranajes (~5.6°)

const byte SEC[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

Preferences mem;
BluetoothSerial BT;
bool conBT = false;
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
void decir(const String& t) {
  Serial.println(t);
  if (BT.hasClient()) BT.println(t);
}
void avisar() { decir("Posicion: " + String(pos * 360.0 / PASOS_VUELTA, 1) + " grados"); }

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

  pinMode(LED, OUTPUT);

  mem.begin("globo");
  pos  = mem.getLong("pos", 0);
  fase = mem.getInt("fase", 0);
  bobinas(SEC[fase]); delay(100); bobinas(0);   // acomoda el rotor en su fase

  // El globo no tiene pantalla ni teclado: acepta el emparejamiento sin pedir código
  BT.enableSSP(false, false);
  BT.onConfirmRequest([](uint32_t) { BT.confirmReply(true); });
  BT.onAuthComplete([](boolean ok) { Serial.println(ok ? "Bluetooth emparejado." : "Fallo el emparejamiento."); });
  if (!BT.begin(NOMBRE)) Serial.println("No se pudo encender el Bluetooth. El USB si funciona.");
  BT.setTimeout(100);

  Serial.println("\nListo.");
  avisar();
}

void loop() {
  bool ahora = BT.hasClient();
  if (ahora != conBT) {
    conBT = ahora;
    digitalWrite(LED, conBT);
    if (conBT) { delay(300); avisar(); }   // al conectarse, le dice a la página dónde está
  }

  if (Serial.available())  atender(Serial.readStringUntil('\n'));
  else if (BT.available()) atender(BT.readStringUntil('\n'));
  else delay(5);
}

void atender(String t) {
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
    decir("No entendi. Manda un angulo entre -360 y 360, j 5, z o ?");
  }
  avisar();
}
