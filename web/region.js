// Qué pedazo de imagen satelital hace falta para ver de cerca un país o un lugar.
// Lo usan la página y herramientas/preparar.js, así piden exactamente lo mismo.
const RAD = Math.PI / 180, MAXIMO = 2048;

export function medidas([x0, y0, x1, y1]) {
  const lat = (y0 + y1) / 2;
  return { lon: (x0 + x1) / 2, lat, ax: ((x1 - x0) / 2) * Math.cos(lat * RAD), ay: (y1 - y0) / 2 };
}

export function region({ lon, lat, ax, ay }) {
  const alto = Math.max(6, Math.max(ax, ay) * 2.3);
  if (alto > 34) return null;                       // tan grande que basta la imagen del mundo
  const cos = Math.cos(lat * RAD), ancho = Math.min((alto * 1.25) / cos, 85);
  const y0 = Math.max(-90, lat - alto * 0.8), y1 = Math.min(90, lat + alto * 1.2), x0 = lon - ancho, x1 = lon + ancho;
  const esc = MAXIMO / Math.max((x1 - x0) * cos, y1 - y0);
  const w = Math.min(MAXIMO, Math.round((x1 - x0) * cos * esc)), h = Math.min(MAXIMO, Math.round((y1 - y0) * esc));
  const partes = [];                                // junto a la línea de fecha son dos pedazos
  for (const g of [-360, 0, 360]) {
    const a = Math.max(x0, -180 + g), b = Math.min(x1, 180 + g);
    if (b - a <= 0.05) continue;
    const pw = Math.max(1, Math.round(((b - a) / (x1 - x0)) * w));
    partes.push({ x: Math.round(((a - x0) / (x1 - x0)) * w), w: pw, caja: [a - g, y0, b - g, y1].map((n) => n.toFixed(2)).join() });
  }
  return { caja: [x0, y0, x1 - x0, y1 - y0], w, h, partes };
}
