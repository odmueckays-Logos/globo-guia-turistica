// Habla con el ESP32 por el cable USB (Web Serial)
// Manda "120\n" y espera "Posicion: 120.0 grados". Sirve con globo_guia y con angulo_serial.
export class Globo {
  constructor({ alCambiar = () => {}, esperaArranque = 2500, limite = 30000 } = {}) {
    Object.assign(this, { alCambiar, esperaArranque, limite });
    this.estado = 'desconectado';   // desconectado, conectando, quieto, girando
    this.posicion = null;
    this.pendiente = null;          // si llegan varios países seguidos, solo cuenta el último
    this.objetivo = null;
  }

  cambiar(estado, mensaje) {
    this.estado = estado;
    this.alCambiar({ estado, posicion: this.posicion, mensaje });
  }

  // callado: intento automático; si el globo está apagado no muestra ningún error
  async conectar(puerto, callado = false) {
    if (!callado) this.cambiar('conectando');
    try {
      await puerto.open({ baudRate: 115200 });
      await puerto.setSignals?.({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
    } catch {
      if (!callado) this.cambiar('desconectado', 'No se pudo conectar. Revisa que el globo esté encendido y el Monitor Serial cerrado.');
      return false;
    }
    if (callado) this.cambiar('conectando');
    this.puerto = puerto;
    this.reloj = setTimeout(() => this.listo(), this.esperaArranque);
    this.leer(puerto);
    return true;
  }

  async leer(puerto) {
    const dec = new TextDecoder();
    let resto = '';
    try {
      while (puerto.readable) {
        const lector = puerto.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await lector.read();
            if (done) return;
            const lineas = (resto + dec.decode(value, { stream: true })).split('\n');
            resto = lineas.pop().slice(-500);
            for (const l of lineas) this.recibir(l.trim());
          }
        } catch (e) {
          if (e.name === 'NetworkError' || !puerto.readable) return;   // se desconectó el cable
        } finally { lector.releaseLock(); }
      }
    } finally {
      clearTimeout(this.reloj);
      this.puerto = null;
      if (this.objetivo !== null) this.pendiente ??= this.objetivo;
      this.cambiar('desconectado', 'Se perdió la conexión con el globo. Buscándolo…');
      puerto.close().catch(() => {});
    }
  }

  recibir(linea) {
    if (/^(No entendi|Escribe solo)/.test(linea)) {
      this.objetivo = null;
      return this.listo('Para eso carga el programa globo_guia en el ESP32.');
    }
    if (/^Listo/.test(linea) && this.estado === 'girando' && this.objetivo !== null) {
      this.pendiente ??= this.objetivo;   // el ESP32 se reinició a medio camino: repite la orden
      return this.listo();
    }
    const m = linea.match(/^Posicion\s*[:=].*?(-?\d+(?:\.\d+)?) grados/) || linea.match(/^Listo\. Posicion = (\d+) grados/);
    if (!m) return;
    this.posicion = Number(m[1]);
    if (this.estado === 'girando' && this.objetivo !== null && Math.abs(this.posicion - this.objetivo) > 1) return;
    this.listo();
  }

  listo(mensaje) {
    clearTimeout(this.reloj);
    this.cambiar('quieto', mensaje);
    if (this.pendiente !== null) {
      const g = this.pendiente;
      this.pendiente = null;
      this.mandar(String(g), g);
    }
  }

  async mandar(texto, objetivo = null) {
    this.objetivo = objetivo;
    this.cambiar('girando');
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => { this.objetivo = null; this.listo('El globo no respondió. Revisa que esté encendido y el motor.'); }, this.limite);
    const escritor = this.puerto.writable.getWriter();
    try { await escritor.write(new TextEncoder().encode(texto + '\n')); }
    catch { /* leer() avisa de la desconexión */ }
    finally { escritor.releaseLock(); }
  }

  ir(grados) {
    this.pendiente = grados;
    if (this.estado === 'quieto') this.listo();
  }

  orden(texto) { if (this.estado === 'quieto') this.mandar(texto); }
}
