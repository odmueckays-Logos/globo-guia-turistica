// Mapa político dibujado en un canvas, con vuelo hacia el país elegido
const FUERTES = ['#f2b632', '#ee8e8b', '#8cc56b', '#b59adb', '#f29a5b', '#5fc3b5', '#e08bbd'];
const MAR = '#cbe6ee', TINTA = '#14304a';

const palido = (hex) => '#' + [1, 3, 5].map((i) =>
  Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.3 + 250 * 0.7).toString(16).padStart(2, '0')).join('');
const PALIDOS = FUERTES.map(palido);

const proyectarY = (lat) => -Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);

// Vuelo suave entre dos vistas (van Wijk y Nuij): se aleja, se desplaza y se acerca
export function vuelo(a, b) {
  const rho = 1.3, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d1 = Math.sqrt(d2);
  if (d1 < 1e-6) {
    const S = Math.log(b.w / a.w) / rho;
    return { largo: Math.abs(S), en: (t) => ({ x: b.x, y: b.y, w: a.w * Math.exp(rho * t * S) }) };
  }
  const b0 = (b.w * b.w - a.w * a.w + rho ** 4 * d2) / (2 * a.w * rho * rho * d1);
  const b1 = (b.w * b.w - a.w * a.w - rho ** 4 * d2) / (2 * b.w * rho * rho * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  return {
    largo: S,
    en: (t) => {
      const s = t * S, u = (a.w / (rho * rho * d1)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, w: (a.w * Math.cosh(r0)) / Math.cosh(rho * s + r0) };
    },
  };
}

export class Mapa {
  constructor(canvas, territorios, nombres) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.elegido = null;
    this.libre = () => ({ x: 0, y: 0, w: canvas.clientWidth, h: canvas.clientHeight });
    this.territorios = territorios.map((t) => {
      const camino = new Path2D();
      for (const a of t.anillos) {
        for (let i = 0; i < a.length; i += 2) {
          const x = a[i] / 100, y = proyectarY(a[i + 1] / 100);
          if (i) camino.lineTo(x, y); else camino.moveTo(x, y);
        }
        camino.closePath();
      }
      const [x0, y0, x1, y1] = t.caja;
      return {
        iso: t.iso, camino, color: (t.color - 1) % 7, nombre: nombres.get(t.iso),
        caja: { x0, x1, y0: proyectarY(Math.min(y1, 84)), y1: proyectarY(y0) },
        ex: t.etiqueta[0], ey: proyectarY(t.etiqueta[1]),
      };
    });
    this.vista = null;
    new ResizeObserver(() => this.ajustar()).observe(canvas);
  }

  colorDe(iso) { return FUERTES[this.territorios.find((t) => t.iso === iso)?.color ?? 0]; }

  // Vista = centro del área libre (x, y) y grados que caben a lo ancho de ella (w)
  vistaDe(t) {
    const l = this.libre();
    if (!t) return { x: 10, y: -18, w: Math.max(300, 175 * (l.w / l.h)) };
    const { x0, x1, y0, y1 } = t.caja;
    let w = Math.max((x1 - x0) * 1.35, (y1 - y0) * 1.35 * (l.w / l.h), 11), x = (x0 + x1) / 2;
    // Islas muy aisladas: se aleja hasta que se vea algún vecino con nombre
    const cy = (y0 + y1) / 2, alto = l.h / l.w;
    const hayVecino = () => this.territorios.some((o) => o !== t && o.nombre && [-360, 0, 360].some((g) =>
      Math.abs(o.ex + g - x) < w * 0.45 && Math.abs(o.ey - cy) < w * alto * 0.45));
    while (w < 60 && !hayVecino()) w *= 1.25;
    if (this.vista) while (x - this.vista.x > 180) x -= 360;
    if (this.vista) while (x - this.vista.x < -180) x += 360;
    return { x, y: (y0 + y1) / 2, w };
  }

  ajustar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.canvas.clientWidth * dpr;
    this.canvas.height = this.canvas.clientHeight * dpr;
    cancelAnimationFrame(this.cuadro);
    this.vista = this.vistaDe(this.elegido);
    this.dibujar();
  }

  ir(iso) {
    const desde = this.vista;
    this.elegido = this.territorios.find((t) => t.iso === iso) || null;
    const hasta = this.vistaDe(this.elegido);
    cancelAnimationFrame(this.cuadro);
    if (!desde || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.vista = hasta;
      return this.dibujar();
    }
    const v = vuelo(desde, hasta), dura = Math.min(3200, Math.max(900, v.largo * 850)), inicio = performance.now();
    const paso = (ahora) => {
      const t = Math.min(1, Math.max(0, (ahora - inicio) / dura));
      this.vista = t < 1 ? v.en(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) : hasta;
      this.dibujar();
      if (t < 1) this.cuadro = requestAnimationFrame(paso);
    };
    this.cuadro = requestAnimationFrame(paso);
  }

  dibujar() {
    const { ctx, canvas, vista } = this, dpr = canvas.width / canvas.clientWidth, l = this.libre();
    const k = l.w / vista.w, ox = l.x + l.w / 2 - vista.x * k, oy = l.y + l.h / 2 - vista.y * k;
    const izq = -ox / k, der = (canvas.clientWidth - ox) / k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = MAR;
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.lineJoin = 'round';
    for (const giro of [-360, 0, 360]) {
      if (giro + 180 < izq || giro - 180 > der) continue;
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (ox + giro * k), dpr * oy);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1 / k;
      for (const t of this.territorios) {
        if (t === this.elegido) continue;
        ctx.fillStyle = (this.elegido ? PALIDOS : FUERTES)[t.color];
        ctx.fill(t.camino, 'evenodd');
        ctx.stroke(t.camino);
      }
      if (this.elegido) {
        ctx.fillStyle = FUERTES[this.elegido.color];
        ctx.fill(this.elegido.camino, 'evenodd');
        ctx.strokeStyle = TINTA;
        ctx.lineWidth = 2.2 / k;
        ctx.stroke(this.elegido.camino);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.elegido) this.rotular(k, ox, oy);
  }

  rotular(k, ox, oy) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.territorios) {
      if (!t.nombre || t === this.elegido) continue;
      const ancho = (t.caja.x1 - t.caja.x0) * k;
      if (ancho < 46) continue;
      ctx.font = `400 ${Math.min(22, Math.max(15, ancho / 11))}px Bahnschrift, "Segoe UI", sans-serif`;
      if (ctx.measureText(t.nombre).width > ancho * 0.95) continue;
      for (const giro of [-360, 0, 360]) {
        const x = ox + (t.ex + giro) * k, y = oy + t.ey * k;
        ctx.fillStyle = '#4c6479';
        ctx.fillText(t.nombre, x, y);
      }
    }
    // Un país diminuto no se ve: lo rodea un círculo
    const c = this.elegido.caja, lado = Math.max((c.x1 - c.x0) * k, (c.y1 - c.y0) * k);
    if (lado < 40) {
      ctx.beginPath();
      ctx.arc(ox + ((c.x0 + c.x1) / 2 + Math.round((this.vista.x - (c.x0 + c.x1) / 2) / 360) * 360) * k, oy + ((c.y0 + c.y1) / 2) * k, 34, 0, 7);
      ctx.strokeStyle = TINTA;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
}
