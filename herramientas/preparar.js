// Descarga y guarda en cache/ las imágenes satelitales de todos los países,
// para que el globo se vea nítido aunque no haya internet.   Uso: npm run preparar
import { readFileSync } from 'node:fs';
import { leerPedido, satelite, CACHE } from '../servidor.js';
import { medidas, region } from '../web/region.js';
import { paises } from '../pruebas/util.js';

const mapa = JSON.parse(readFileSync(new URL('../web/datos/mapa.json', import.meta.url), 'utf8'));
const cola = paises.flatMap((p) => {
  const r = region(medidas(mapa.find((m) => m.iso === p.iso).caja));
  return r ? r.partes.flatMap((t) => ['dia', 'noche'].map((capa) => ({ capa, caja: t.caja, w: t.w, h: r.h, nombre: p.nombre }))) : [];
});
const total = cola.length;
let hechas = 0, fallos = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let t; (t = cola.shift());) {
    const { nombre, ...pedido } = t;
    try { await satelite(leerPedido(new URLSearchParams(pedido)), CACHE); }
    catch (e) { fallos++; console.log(`${nombre} (${t.capa}): ${e.message}`); }
    if (++hechas % 50 === 0) console.log(`${hechas} de ${total}`);
  }
}));
console.log(fallos ? `Faltaron ${fallos}. Vuelve a ejecutar el comando para completarlas.` : `Listas las ${total} imágenes.`);
