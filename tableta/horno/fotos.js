// Descarga las fotos de los lugares, con su autor y licencia, y las banderas.   Uso: node tableta/horno/fotos.js
// Se puede repetir: solo baja lo que falta. Después: python tableta/horno/fotos.py
import { existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paises } from '../../pruebas/util.js';
import { buscarLugares } from '../../web/fotos.js';

const DIR = fileURLToPath(new URL('../externo/fotos/', import.meta.url)), INDICE = DIR + 'indice.json';
mkdirSync(DIR, { recursive: true });
const indice = existsSync(INDICE) ? JSON.parse(readFileSync(INDICE, 'utf8')) : {};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const original = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {        // con respeto al sitio: se identifica como programa y espera si se lo piden
  for (let i = 0; ; i++) {
    const r = await original(u, { ...o, headers: { 'User-Agent': 'GloboGuia/1.0 (proyecto escolar; descarga unica)' }, signal: AbortSignal.timeout(30000) });
    if (r.status !== 429 && r.status < 500 || i >= 4) return r;
    const s = Number(r.headers.get('retry-after')) || 5 * 2 ** i;
    console.log(`El sitio pide esperar ${s} segundos`);
    await espera((s + 5) * 1000);
  }
};
async function enFila(lista, n, tarea) {
  const cola = [...lista];
  await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = cola.shift());) await tarea(x); }));
}
const problemas = [];

// Muchos lugares por consulta: así bastan unas quince para los 193 países
const faltan = paises.filter((p) => !indice[p.iso]).flatMap((p) => p.lugares.map((l) => ({ p, l })));
faltan.sort((a, b) => /^[a-z]{2}:/.test(a.l.wiki) - /^[a-z]{2}:/.test(b.l.wiki));
for (let i = 0; i < faltan.length; i += 45) {
  const lote = faltan.slice(i, i + 45), iso = `lote${i}`;
  const l = await buscarLugares({ iso, lugares: lote.map((x) => x.l) });
  lote.forEach(({ p, l: lugar }, k) => { (indice[p.iso] ??= [])[p.lugares.indexOf(lugar)] = { coord: l[k].coord, url: l[k].foto?.url, credito: l[k].foto?.credito }; });
  console.log(`consultados ${i + lote.length} de ${faltan.length}, con foto ${l.filter((x) => x.foto).length}`);
  await espera(1500);
}
if (Object.values(indice).flat().filter((l) => l.url).length < 400) throw new Error('Wikipedia no respondió bien: espera unos minutos y repite');
writeFileSync(INDICE, JSON.stringify(indice, null, 1));
const texto = (h) => (h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const sin = Object.values(indice).flat().filter((l) => l.credito && !l.licencia), porWiki = {};
for (const l of sin) { const [, idioma, archivo] = l.credito.match(/^https:\/\/(\w+)\.wikipedia\.org\/wiki\/File:(.*)$/); (porWiki[idioma] ??= []).push([l, decodeURIComponent(archivo).replace(/_/g, ' ')]); }
for (const [idioma, mios] of Object.entries(porWiki)) for (let i = 0; i < mios.length; i += 40) {
  const grupo = mios.slice(i, i + 40);
  const r = await (await fetch(`https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName', titles: grupo.map(([, a]) => 'File:' + a).join('|') }))).json();
  const cambio = new Map((r.query.normalized || []).map((n) => [n.from, n.to]));
  for (const [l, a] of grupo) {
    const m = r.query.pages.find((p) => p.title === (cambio.get('File:' + a) || 'File:' + a))?.imageinfo?.[0]?.extmetadata;
    l.autor = texto(m?.Artist?.value); l.licencia = texto(m?.LicenseShortName?.value);
  }
}
writeFileSync(INDICE, JSON.stringify(indice, null, 1));

// Donde Wikipedia no tiene foto o pone un mapa, se usa una elegida a mano de Wikimedia Commons (null: mejor sin foto)
const elegidas = JSON.parse(readFileSync(new URL('fotos_elegidas.json', import.meta.url), 'utf8'));
const nuevas = Object.entries(elegidas).filter(([k, t]) => { const [iso, i] = k.split('_'); return (indice[iso][i].elegida ?? '') !== (t ?? 'ninguna'); });
if (nuevas.length) {
  const r = await (await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName', titles: nuevas.filter(([, t]) => t).map(([, t]) => 'File:' + t).join('|') }))).json();
  for (const [k, t] of nuevas) {
    const [iso, i] = k.split('_'), l = indice[iso][i], x = t && r.query.pages.find((p) => p.title === 'File:' + t)?.imageinfo?.[0];
    if (t && !x) { problemas.push(`No existe en Commons: ${t}`); continue; }
    rmSync(`${DIR}${k}.jpg`, { force: true });
    indice[iso][i] = { coord: l.coord, elegida: t ?? 'ninguna', ...(x && { url: x.url, ancho: x.width, credito: x.descriptionurl, autor: texto(x.extmetadata?.Artist?.value), licencia: texto(x.extmetadata?.LicenseShortName?.value) }) };
  }
}

// Wikimedia pide usar solo sus tamaños estándar (https://w.wiki/GHai): para elegir hay que saber cuánto mide cada foto
const sinMedida = Object.values(indice).flat().filter((l) => l.credito && !l.ancho && !l.elegida), grupos = {};
for (const l of sinMedida) { const [, idioma, archivo] = l.credito.match(/^https:\/\/(\w+)\.wikipedia\.org\/wiki\/File:(.*)$/); (grupos[idioma] ??= []).push([l, decodeURIComponent(archivo).replace(/_/g, ' ')]); }
for (const [idioma, mios] of Object.entries(grupos)) for (let i = 0; i < mios.length; i += 40) {
  const grupo = mios.slice(i, i + 40);
  const r = await (await fetch(`https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, prop: 'imageinfo', iiprop: 'size', titles: grupo.map(([, a]) => 'File:' + a).join('|') }))).json();
  const cambio = new Map((r.query.normalized || []).map((n) => [n.from, n.to]));
  for (const [l, a] of grupo) l.ancho = r.query.pages.find((p) => p.title === (cambio.get('File:' + a) || 'File:' + a))?.imageinfo?.[0]?.width;
  await espera(1500);
}
writeFileSync(INDICE, JSON.stringify(indice, null, 1));
function miniatura({ url, ancho }) {
  const u = new URL(url), px = ancho > 960 ? 960 : ancho > 500 ? 500 : ancho > 330 ? 330 : 0;
  const ruta = u.pathname.replace('/thumb/', '/').match(/^(.*\/)(\w\/\w\w)\/([^/]+)/);
  if (!px || !ruta) return u.origin + u.pathname;
  return `https://upload.wikimedia.org${ruta[1]}thumb/${ruta[2]}/${ruta[3]}/${px}px-${ruta[3]}${/\.tiff?$/i.test(ruta[3]) ? '.jpg' : ''}`;
}

const fotos = paises.flatMap((p) => indice[p.iso].map((l, i) => ({ url: l.url && miniatura(l), a: `${p.iso}_${i}.jpg`, n: `${p.nombre}: ${p.lugares[i].nombre}` })));
const banderas = paises.map((p) => ({ url: `https://flagcdn.com/w160/${p.iso.toLowerCase()}.png`, a: `${p.iso}.png`, n: p.nombre }));
let hechas = 0;
for (const { url, a, n } of [...banderas, ...fotos.filter((f) => f.url)]) {      // de una en una y con pausa
  if (existsSync(DIR + a)) continue;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(DIR + a, Buffer.from(await r.arrayBuffer()));
    if (++hechas % 50 === 0) console.log(hechas);
  } catch (e) { problemas.push(`${n}: ${e.message}`); }
  await espera(1000);
}
console.log(`Nuevas: ${hechas}. Lugares sin foto: ${fotos.filter((f) => !f.url).length}`, fotos.filter((f) => !f.url).map((f) => f.n).join(' | '));
if (problemas.length) console.log('Con problemas (vuelve a ejecutar):', problemas.join(' | '));
