import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarLugares } from '../web/fotos.js';

test('consulta cada idioma una vez, sigue redirecciones y descarta mapas y logos', async () => {
  const pedidos = [];
  globalThis.fetch = async (u) => {
    const url = new URL(u); pedidos.push(url.hostname);
    const es = url.hostname.startsWith('es.');
    return { ok: true, json: async () => ({ query: es
      ? { redirects: [{ from: 'Maputo', to: 'Ciudad de Maputo' }], pages: [
        { title: 'Ciudad de Maputo', pageimage: 'Maputo_city.jpg', coordinates: [{ lat: -25.9, lon: 32.6 }], thumbnail: { source: 'https://x/m.jpg' } },
        { title: 'Lago', pageimage: 'Lago_location_map.svg', thumbnail: { source: 'https://x/l.png' } }] }
      : { pages: [{ title: 'Petronas Towers', pageimage: 'Twins.jpg', thumbnail: { source: 'https://x/p.jpg' } }] } }) };
  };
  const pais = { iso: 'XX', lugares: [{ wiki: 'Maputo' }, { wiki: 'Lago' }, { wiki: 'de:Petronas Towers' }] };
  const f = await buscarLugares(pais);
  assert.equal(f[0].foto.url, 'https://x/m.jpg');
  assert.deepEqual(f[0].coord, [32.6, -25.9]);
  assert.equal(f[1].foto, null);
  assert.equal(f[1].coord, null);
  assert.equal(f[2].foto.url, 'https://x/p.jpg');
  assert.match(f[2].foto.credito, /^https:\/\/de\./);
  await buscarLugares(pais);
  assert.deepEqual(pedidos.sort(), ['de.wikipedia.org', 'es.wikipedia.org']);
});
