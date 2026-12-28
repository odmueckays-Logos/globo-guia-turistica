// Encuentra qué país se nombró en una frase

export function normalizar(t) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Palabras de relleno al empezar o terminar: "llévame a Japón, por favor"
const RELLENO = new Set(('a al ahora busca conocer cuentame de del dime donde el en ensename esta este favor '
  + 'gira globo gracias hablame hacia ir la las llevame llevanos los me muestra muestrame muestranos '
  + 'mostrar pais por queda quiero queremos sobre un vamos ver viajar visitar y').split(' '));

function quitarRelleno(palabras) {
  let i = 0, f = palabras.length;
  while (i < f && RELLENO.has(palabras[i])) i++;
  while (f > i && RELLENO.has(palabras[f - 1])) f--;
  return palabras.slice(i, f).join(' ');
}

// Letras de diferencia entre dos palabras (Levenshtein)
export function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(nueva[j - 1] + 1, fila[j] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return fila[b.length];
}

export function crearReconocedor(paises) {
  const enFrase = [];          // valen dentro de cualquier frase
  const soloExacto = new Map(); // valen solo si es lo único que se dijo
  for (const p of paises) {
    for (const forma of [p.nombre, ...p.alias]) {
      const texto = normalizar(forma);
      if (forma.startsWith('=')) soloExacto.set(quitarRelleno(texto.split(' ')), p);
      else {
        enFrase.push({ palabras: texto.split(' '), texto, pais: p });
        soloExacto.set(quitarRelleno(texto.split(' ')) || texto, p);
      }
    }
  }
  enFrase.sort((a, b) => b.palabras.length - a.palabras.length);  // "Guinea Ecuatorial" antes que "Guinea"

  function exacto(frase) {
    const palabras = normalizar(frase).split(' ');
    const solo = soloExacto.get(quitarRelleno(palabras));
    if (solo) return solo;
    const usadas = new Array(palabras.length).fill(false);
    let mejor = null, posicion = -1;
    for (const { palabras: buscadas, pais } of enFrase) {
      for (let i = 0; i + buscadas.length <= palabras.length; i++) {
        if (!buscadas.every((w, k) => palabras[i + k] === w && !usadas[i + k])) continue;
        usadas.fill(true, i, i + buscadas.length);
        if (i > posicion) { posicion = i; mejor = pais; }  // si nombra varios, vale el último
      }
    }
    return mejor;
  }

  // Tolera una o dos letras mal oídas, solo en nombres largos y si no hay duda
  function parecido(frase) {
    const dicho = quitarRelleno(normalizar(frase).split(' '));
    if (dicho.length < 6) return null;
    let mejor = null, menor = Infinity, empate = false;
    for (const { texto, pais } of enFrase) {
      if (texto.length < 6) continue;
      const d = distancia(dicho, texto);
      if (d < menor) { menor = d; mejor = pais; empate = false; }
      else if (d === menor && pais !== mejor) empate = true;
    }
    return !empate && menor <= (dicho.length > 8 ? 2 : 1) ? mejor : null;
  }

  // Recibe una frase o varias versiones de la misma frase (el navegador da hasta 5)
  return function reconocer(frases) {
    const todas = [].concat(frases);
    for (const f of todas) { const p = exacto(f); if (p) return p; }
    for (const f of todas) { const p = parecido(f); if (p) return p; }
    return null;
  };
}
