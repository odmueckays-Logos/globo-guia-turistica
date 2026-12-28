// Foto y coordenadas de los lugares desde Wikipedia, con una sola consulta por idioma y país
const memoria = new Map();
// Mapas, banderas y logos no sirven como foto del lugar
const NO_ES_FOTO = /\.svg$|(^|[^a-z])(map|mapa|carte|flag|bandera|escudo|logo|coat|landsat|nasa|sentinel|iss0\d*)([^a-z]|$)|satelit|satellit/i;

async function consultar(idioma, titulos) {
  const r = await fetch(`https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({
    action: 'query', format: 'json', formatversion: 2, redirects: 1, origin: '*',
    prop: 'pageimages|coordinates', piprop: 'thumbnail|name', pithumbsize: 1280, colimit: 50, titles: titulos.join('|'),
  }), { signal: AbortSignal.timeout(8000) });   // con mala conexión, las marcas no esperan a las fotos
  if (!r.ok) throw new Error(`Wikipedia respondió ${r.status}`);
  const { query } = await r.json(), salto = new Map();
  for (const x of [...(query.normalized || []), ...(query.redirects || [])]) salto.set(x.from, x.to);
  return titulos.map((t) => {
    let f = t;
    for (let i = 0; i < 4 && salto.has(f); i++) f = salto.get(f);
    const p = query.pages.find((x) => x.title === f);
    const hay = p?.thumbnail && !NO_ES_FOTO.test(p.pageimage), c = p?.coordinates?.[0];
    return {
      foto: hay ? { url: p.thumbnail.source, credito: `https://${idioma}.wikipedia.org/wiki/File:${encodeURIComponent(p.pageimage)}` } : null,
      coord: c ? [c.lon, c.lat] : null,
    };
  });
}

// Devuelve { foto, coord } por cada lugar; null en lo que no se encontró
export async function buscarLugares(pais) {
  if (memoria.has(pais.iso)) return memoria.get(pais.iso);
  const datos = pais.lugares.map(() => ({ foto: null, coord: null }));
  let fallo = false;
  const grupos = {};   // "en:Stonehenge" usa la Wikipedia en inglés; sin prefijo, la de español
  pais.lugares.forEach((l, i) => {
    const [, idioma = 'es', titulo] = l.wiki.match(/^(?:([a-z]{2}):)?(.*)$/);
    (grupos[idioma] ??= []).push({ i, titulo });
  });
  await Promise.all(Object.entries(grupos).map(async ([idioma, mios]) => {
    try { (await consultar(idioma, mios.map((l) => l.titulo))).forEach((f, k) => { datos[mios[k].i] = f; }); }
    catch { fallo = true; }
  }));
  pais.lugares.forEach((l, i) => { if (l.coord) datos[i].coord = l.coord; });   // las escritas a mano mandan
  if (!fallo) memoria.set(pais.iso, datos);
  return datos;
}
