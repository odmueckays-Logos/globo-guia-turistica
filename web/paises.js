// Lee los archivos de datos/*.txt y los convierte en objetos
export const CONTINENTES = {
  America: 'América', Europa: 'Europa', Africa: 'África', Asia: 'Asia', Oceania: 'Oceanía',
};

const lista = (t) => t.split(';').map((x) => x.trim()).filter(Boolean);

export function leerPaises(texto, continente) {
  return texto.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((linea) => {
    const c = linea.split('|').map((x) => x.trim());
    if (c.length < 10) throw new Error(`Faltan datos en la línea: ${linea.slice(0, 60)}`);
    return {
      iso: c[0], nombre: c[1], alias: lista(c[2]), continente,
      capital: c[3], idioma: c[4], moneda: c[5],
      lugares: lista(c[6]).map((l) => {
        const [antes, ...desc] = l.split('=');
        const [titulo, donde] = antes.split('#');
        const [nombre, wiki] = titulo.split('@').map((x) => x.trim());
        const coord = donde ? donde.split(',').map(Number).reverse() : null;   // se escribe lat,lon y se usa lon,lat
        return { nombre, wiki: wiki || nombre, coord, desc: desc.join('=').trim() };
      }),
      comida: c[7], epoca: c[8], dato: c[9], aviso: c[10] === '!',
    };
  });
}

export async function cargarPaises() {
  const grupos = await Promise.all(Object.keys(CONTINENTES).map(async (c) => {
    const r = await fetch(`datos/${c.toLowerCase()}.txt`);
    if (!r.ok) throw new Error(`No se pudo leer datos/${c.toLowerCase()}.txt`);
    return leerPaises(await r.text(), c);
  }));
  return grupos.flat();
}
