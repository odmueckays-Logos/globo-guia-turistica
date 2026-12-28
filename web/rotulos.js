// Textos y marcas que flotan sobre el globo: países vecinos y lugares para visitar
const MAX_VECINOS = 12;
const medio = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];

export class Rotulos {
  constructor(capa, globo, alTocarLugar) {
    Object.assign(this, { capa, globo, alTocarLugar, vecinos: [], lugares: [], activo: 0 });
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    capa.append(this.svg);
  }

  limpiar() {
    for (const n of [...this.vecinos, ...this.lugares]) { n.el.remove(); n.linea?.remove(); }
    this.vecinos = [];
    this.lugares = [];
  }

  // Elige los vecinos más grandes que se ven y no se pisan
  ponerVecinos() {
    for (const v of this.vecinos) v.el.remove();
    this.vecinos = [];
    const g = this.globo, zona = g.zona(true);
    const cajas = this.lugares.flatMap((l) => {     // no tapar las marcas ni el nombre de la activa
      const q = g.enPantalla(...l.coord);
      return q ? [{ x: q.x + l.dx - 20, y: q.y + l.dy - 20, w: l.i === this.activo ? 60 + l.el.lastChild.textContent.length * 9 : 40, h: 40 }] : [];
    });
    const candidatos = [];
    for (const p of g.paises.values()) {
      if (p === g.elegido) continue;
      const pos = g.enPantalla(...p.etiqueta);
      if (!pos || pos.x < zona.x + 30 || pos.x > innerWidth - 30 || pos.y < 90 || pos.y > Math.min(innerHeight - 130, zona.y + zona.h + 40)) continue;
      const [x0, y0, x1, y1] = p.caja;
      candidatos.push({ p, pos, area: (x1 - x0) * (y1 - y0) * Math.cos((y0 + y1) / 2 * Math.PI / 180) });
    }
    candidatos.sort((a, b) => b.area - a.area);
    for (const { p, pos } of candidatos) {
      if (this.vecinos.length >= MAX_VECINOS) break;
      const ancho = p.nombre.length * 9 + 24, c = { x: pos.x - ancho / 2, y: pos.y - 16, w: ancho, h: 32 };
      if (cajas.some((o) => c.x < o.x + o.w && o.x < c.x + c.w && c.y < o.y + o.h && o.y < c.y + c.h)) continue;
      if (c.x < zona.x || c.x + ancho > innerWidth - 8 || (c.x + ancho > innerWidth * 0.68 && pos.y > innerHeight - 190)) continue;
      cajas.push(c);
      const el = document.createElement('span');
      el.className = 'vecino';
      el.textContent = p.nombre;
      this.capa.append(el);
      this.vecinos.push({ el, coord: p.etiqueta });
    }
  }

  ponerLugares(lista) {   // [{ i, nombre, coord }]
    for (const l of this.lugares) { l.el.remove(); l.linea.remove(); }
    this.lugares = lista.map(({ i, nombre, coord }) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'marca';
      el.innerHTML = '<b></b><span></span>';
      el.firstChild.textContent = i + 1;
      el.lastChild.textContent = nombre;
      el.onclick = () => this.alTocarLugar(i);
      const linea = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      this.svg.append(linea);
      this.capa.append(el);
      return { i, el, linea, coord, dx: 0, dy: 0 };
    });
    // En un país diminuto las marcas lo taparían: se ponen alrededor, unidas por una línea
    const pais = this.globo.elegido, c = pais?.diminuto && this.globo.enPantalla(...medio(pais.caja));
    if (c) this.lugares.forEach((l, n) => {
      const q = this.globo.enPantalla(...l.coord);
      if (!q || Math.hypot(q.x - c.x, q.y - c.y) > 95) return;
      const a = [-0.75, 1.2, 3.3][n % 3];
      l.dx = c.x + 105 * Math.cos(a) - q.x; l.dy = c.y + 105 * Math.sin(a) - q.y;
    });
    // Separa las marcas que caen casi en el mismo punto
    const pos = this.lugares.map((l) => this.globo.enPantalla(...l.coord));
    for (let v = 0; v < 40; v++) for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) {
      if (!pos[a] || !pos[b]) continue;
      const A = this.lugares[a], B = this.lugares[b];
      let x = pos[b].x + B.dx - pos[a].x - A.dx, y = pos[b].y + B.dy - pos[a].y - A.dy;
      const d = Math.hypot(x, y);
      if (d >= 46) continue;
      if (d < 0.5) { x = b - a; y = a ? 1 : -1; }
      const f = (46 - d) / 2 / (Math.hypot(x, y) || 1);
      A.dx -= x * f; A.dy -= y * f; B.dx += x * f; B.dy += y * f;
    }
    this.marcar(this.activo);
  }

  marcar(i) {
    this.activo = i;
    const pos = new Map(this.lugares.map((l) => [l, this.globo.enPantalla(...l.coord)]));
    const activa = this.lugares.find((l) => l.i === i), a = pos.get(activa);
    for (const l of this.lugares) {
      l.el.setAttribute('aria-pressed', l.i === i);
      l.el.classList.remove('izquierda');
    }
    // Si a la derecha hay otra marca, el nombre se escribe a la izquierda
    if (a) activa.el.classList.toggle('izquierda', this.lugares.some((l) => {
      const b = pos.get(l);
      if (l === activa || !b) return false;
      const dx = b.x + l.dx - a.x - activa.dx, dy = b.y + l.dy - a.y - activa.dy;
      return dx > 0 && dx < 60 + activa.el.lastChild.textContent.length * 9 && Math.abs(dy) < 36;
    }));
  }

  mover(volando) {
    this.capa.classList.toggle('volando', volando);
    const z = this.globo.zona(true), zona = z.x, fondo = innerWidth <= 900 ? z.y + z.h : innerHeight;
    for (const n of [...this.vecinos, ...this.lugares]) {
      const p = this.globo.enPantalla(...n.coord), x = p && p.x + (n.dx || 0), y = p && p.y + (n.dy || 0);
      const ver = !!p && x > zona + (innerWidth <= 900 ? 10 : 45) && y < fondo;
      n.el.style.visibility = ver ? '' : 'hidden';
      if (ver) n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (n.linea) {
        n.linea.style.visibility = ver ? '' : 'hidden';
        if (ver) for (const [k, v] of [['x1', p.x], ['y1', p.y], ['x2', x], ['y2', y]]) n.linea.setAttribute(k, v.toFixed(1));
      }
    }
  }
}
