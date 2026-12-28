// Reconocimiento de voz continuo del navegador (Edge o Chrome)
const MENSAJES = {
  'not-allowed': 'El micrófono está bloqueado. Permítelo en el candado junto a la dirección.',
  'service-not-allowed': 'El navegador no permite usar la voz. Abre la página en Edge o Chrome.',
  'audio-capture': 'No encuentro un micrófono. Conecta uno y vuelve a tocar el botón.',
  network: 'La voz necesita internet. Revisa la conexión o escribe el país.',
};

export class Voz {
  constructor({ alOir, alEstado }) {
    this.alOir = alOir;         // (versiones, esFinal)
    this.alEstado = alEstado;   // (escuchando, mensajeDeError)
    this.activa = false;
    this.fallosRed = 0;
    this.idiomas = ['es-EC', 'es-MX', 'es-ES'];
    this.Clase = window.SpeechRecognition || window.webkitSpeechRecognition;
  }

  alternar() { if (this.activa) this.parar(); else this.empezar(); }

  empezar() {
    if (!this.Clase) return this.alEstado(false, 'Este navegador no reconoce voz. Abre la página en Edge o Chrome.');
    this.activa = true;
    this.fallosRed = 0;
    this.alEstado(true);
    this.escuchar();
  }

  parar(mensaje) {
    this.activa = false;
    this.sesion?.abort();
    this.alEstado(false, mensaje);
  }

  escuchar() {
    const r = new this.Clase();
    this.sesion = r;
    r.lang = this.idiomas[0];
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 5;
    r.onresult = (e) => {
      this.fallosRed = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        this.alOir(Array.from(e.results[i], (a) => a.transcript.trim()), e.results[i].isFinal);
      }
    };
    r.onerror = (e) => {
      if (!this.activa || this.sesion !== r) return;
      if (e.error === 'language-not-supported' && this.idiomas.length > 1) { this.idiomas.shift(); return; }
      if (e.error === 'network' && ++this.fallosRed < 3) return;   // reintenta un par de veces
      if (MENSAJES[e.error]) this.parar(MENSAJES[e.error]);
    };
    // El navegador corta la escucha cada cierto tiempo: se vuelve a abrir sola
    r.onend = () => { if (this.activa && this.sesion === r) setTimeout(() => this.activa && this.sesion === r && this.escuchar(), 300); };
    r.start();
  }
}
