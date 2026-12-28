// Hilo aparte: dibuja el resaltado del país y arma las imágenes de satélite,
// para que el giro del globo no se trabe. Se pinta en memoria normal (willReadFrequently)
// porque usar la tarjeta gráfica aquí también frenaría al globo. Todo sale volteado, como lo espera la tarjeta gráfica.
const RAD = Math.PI / 180;

function lienzo(w, h) {
  const x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000';
  x.fillRect(0, 0, w, h);
  x.translate(0, h);
  x.scale(1, -1);
  return x;
}

// Rojo: el país. Verde: su resplandor. Azul: la línea del borde.
function mascara({ anillos, focos, w, h, x0, y1, k, ky, grosor, halo }) {
  const x = lienzo(w, h);
  x.globalCompositeOperation = 'lighter';
  // El resplandor es borroso: basta dibujarlo pequeño y ampliarlo
  const R = Math.max(1, Math.min(12, halo / 4)), rw = Math.ceil(w / R), rh = Math.ceil(h / R);
  for (const giro of [-360, 0, 360]) {
    const camino = new Path2D();
    let a0 = Infinity, a1 = -Infinity;
    for (const a of anillos) {
      for (let i = 0; i < a.length; i += 2) {
        const px = (a[i] / 100 + giro - x0) * k;
        a0 = Math.min(a0, px); a1 = Math.max(a1, px);
        camino[i ? 'lineTo' : 'moveTo'](px, (y1 - a[i + 1] / 100) * ky);
      }
      camino.closePath();
    }
    if (a1 < -halo * 3 || a0 > w + halo * 3) continue;
    x.fillStyle = '#f00'; x.fill(camino, 'evenodd');
    const brillo = new OffscreenCanvas(rw, rh).getContext('2d', { willReadFrequently: true });
    brillo.filter = `blur(${halo / R}px)`; brillo.scale(1 / R, 1 / R);
    brillo.fillStyle = '#0f0'; brillo.fill(camino, 'evenodd');
    x.drawImage(brillo.canvas, 0, 0, rw * R, rh * R);
    // Un país de pocos kilómetros no se ve por su forma: se le pone un foco de luz encima
    for (const [lon, lat] of focos) {
      const ry = 0.3 * ky;
      x.save(); x.translate((lon + giro - x0) * k, (y1 - lat) * ky); x.scale((0.3 / Math.cos(lat * RAD)) * k / ry, 1);
      const luz = x.createRadialGradient(0, 0, 0, 0, 0, ry);
      luz.addColorStop(0, 'rgb(245 255 0)'); luz.addColorStop(0.5, 'rgb(170 180 0)'); luz.addColorStop(1, 'rgb(0 0 0)');
      x.fillStyle = luz; x.fillRect(-ry, -ry, ry * 2, ry * 2); x.restore();
    }
    x.strokeStyle = '#00f'; x.lineWidth = grosor; x.lineJoin = 'round'; x.stroke(camino);
  }
  return x.canvas.transferToImageBitmap();
}

async function satelite({ capa, w, h, partes }) {
  const x = lienzo(w, h);
  await Promise.all(partes.map(async (p) => {
    const r = await fetch('/satelite?' + new URLSearchParams({ capa, caja: p.caja, w: p.w, h }));
    if (!r.ok) throw new Error(await r.text());
    x.drawImage(await createImageBitmap(await r.blob()), p.x, 0, p.w, h);
  }));
  return x.canvas.transferToImageBitmap();
}

onmessage = async ({ data: { id, tarea, datos } }) => {
  try {
    const imagen = await { mascara, satelite }[tarea](datos);
    postMessage({ id, imagen }, [imagen]);
  } catch (e) { postMessage({ id, error: e.message }); }
};
