// Fotos de los lugares desde Wikipedia, con una sola consulta por idioma y país
const memoria = new Map();
// Mapas, banderas y logos no sirven como foto del lugar
const NO_ES_FOTO = /\.svg$|(^|[^a-z])(map|mapa|carte|flag|bandera|escudo|logo|coat|landsat|nasa|sentinel|iss0\d*)([^a-z]|$)|satelit|satellit/i;

async function consultar(idioma, titulos) {
  const r = await fetch(`https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({
    action: 'query', format: 'json', formatversion: 2, redirects: 1, origin: '*',
    prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: 1280, titles: titulos.join('|'),
  }));
  if (!r.ok) throw new Error(`Wikipedia respondió ${r.status}`);
  const { query } = await r.json(), salto = new Map();
  for (const x of [...(query.normalized || []), ...(query.redirects || [])]) salto.set(x.from, x.to);
  return titulos.map((t) => {
    let f = t;
    for (let i = 0; i < 4 && salto.has(f); i++) f = salto.get(f);
    const p = query.pages.find((x) => x.title === f);
    if (!p?.thumbnail || NO_ES_FOTO.test(p.pageimage)) return null;
    return { url: p.thumbnail.source, credito: `https://${idioma}.wikipedia.org/wiki/File:${encodeURIComponent(p.pageimage)}` };
  });
}

// Devuelve una lista del mismo largo que los lugares; null donde no hay foto
export async function buscarFotos(pais) {
  if (memoria.has(pais.iso)) return memoria.get(pais.iso);
  const fotos = pais.lugares.map(() => null);
  let fallo = false;
  const grupos = {};   // "en:Stonehenge" usa la Wikipedia en inglés; sin prefijo, la de español
  pais.lugares.forEach((l, i) => {
    const [, idioma = 'es', titulo] = l.wiki.match(/^(?:([a-z]{2}):)?(.*)$/);
    (grupos[idioma] ??= []).push({ i, titulo });
  });
  await Promise.all(Object.entries(grupos).map(async ([idioma, mios]) => {
    try { (await consultar(idioma, mios.map((l) => l.titulo))).forEach((f, k) => { fotos[mios[k].i] = f; }); }
    catch { fallo = true; }
  }));
  if (!fallo) memoria.set(pais.iso, fotos);
  return fotos;
}
