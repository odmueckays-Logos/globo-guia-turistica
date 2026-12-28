// Convierte countries.geojson (Natural Earth, dominio público) en web/datos/mapa.json
// Uso: node herramientas/generar_mapa.js ../globo-3d/countries.geojson
import { readFileSync, writeFileSync } from 'node:fs';

const geo = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const LAT_MAX = 84;

function simplificar(anillo, minimo) {
  const r = [anillo[0]];
  for (const p of anillo.slice(1, -1)) {
    const u = r[r.length - 1];
    if (Math.hypot(p[0] - u[0], p[1] - u[1]) >= minimo) r.push(p);
  }
  return r.length >= 3 ? r : anillo.slice(0, -1);
}

function medir(anillo) {
  let a = 0, x0 = 999, y0 = 999, x1 = -999, y1 = -999;
  anillo.forEach(([x, y], i) => {
    const [x2, yb] = anillo[(i + 1) % anillo.length];
    a += x * yb - x2 * y;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  return { area: Math.abs(a / 2) * Math.cos((y0 + y1) / 2 * Math.PI / 180), x0, y0, x1, y1 };
}

// Encuadre: el territorio principal y lo que esté cerca (sin Guayana Francesa, Alaska lejana, etc.)
function encuadre(poligonos) {
  const m = poligonos.map((p) => medir(p[0])).sort((a, b) => b.area - a.area);
  const c = { ...m[0] };
  const radio = Math.max(3, 0.35 * Math.hypot(c.x1 - c.x0, c.y1 - c.y0));
  for (let cambio = true; cambio;) {
    cambio = false;
    for (const q of m) {
      if (q.usado) continue;
      for (const giro of [0, 360, -360]) {   // países que cruzan la línea de fecha
        const dx = Math.max(c.x0 - (q.x1 + giro), (q.x0 + giro) - c.x1, 0);
        const dy = Math.max(c.y0 - q.y1, q.y0 - c.y1, 0);
        if (Math.hypot(dx, dy) > radio && q.area < m[0].area * 0.2) continue;   // lejos y pequeño
        const n = { x0: Math.min(c.x0, q.x0 + giro), x1: Math.max(c.x1, q.x1 + giro), y0: Math.min(c.y0, q.y0), y1: Math.max(c.y1, q.y1) };
        if (n.x1 - n.x0 >= 180) continue;
        Object.assign(c, n); q.usado = cambio = true; break;
      }
    }
  }
  return [c.x0, c.y0, c.x1, c.y1].map((v) => Math.round(v * 100) / 100);
}

const salida = geo.features.filter((f) => f.properties.ISO_A2_EH !== 'AQ').map((f) => {
  const g = f.geometry, poligonos = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return {
    iso: f.properties.ISO_A2_EH, color: f.properties.MAPCOLOR7, etiqueta: [f.properties.LABEL_X, f.properties.LABEL_Y], caja: encuadre(poligonos),
    // cada anillo: [lon, lat, lon, lat, ...] en centésimas de grado
    anillos: poligonos.flatMap((p) => p.map((a) => {
      const t = medir(a), minimo = Math.min(0.04, Math.hypot(t.x1 - t.x0, t.y1 - t.y0) / 40);
      return simplificar(a, minimo).flatMap(([x, y]) => [Math.round(x * 100), Math.round(Math.max(-LAT_MAX, Math.min(LAT_MAX, y)) * 100)]);
    })),
  };
});
const texto = JSON.stringify(salida);
writeFileSync(new URL('../web/datos/mapa.json', import.meta.url), texto);
console.log(`${salida.length} territorios, ${(texto.length / 1024).toFixed(0)} KB`);
for (const i of ['US', 'FR', 'RU', 'FJ', 'KI', 'EC', 'NZ', 'CL', 'NL', 'TV', 'NO', 'ID']) console.log(i, salida.find((s) => s.iso === i)?.caja.join(' '));
