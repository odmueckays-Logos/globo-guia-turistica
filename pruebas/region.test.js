import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medidas, region } from '../web/region.js';
import { leerPedido } from '../servidor.js';
import { paises } from './util.js';

const mapa = JSON.parse(readFileSync(new URL('../web/datos/mapa.json', import.meta.url), 'utf8'));
const de = (iso) => region(medidas(mapa.find((m) => m.iso === iso).caja));

test('el servidor acepta la región de todos los países', () => {
  for (const p of paises) for (const t of de(p.iso)?.partes ?? []) {
    assert.ok(leerPedido(new URLSearchParams({ capa: 'dia', caja: t.caja, w: t.w, h: de(p.iso).h })), `${p.nombre}: ${t.caja}`);
  }
});
test('Fiyi cruza la línea de fecha en dos pedazos y Rusia no necesita detalle', () => {
  assert.equal(de('FJ').partes.length, 2);
  assert.equal(de('EC').partes.length, 1);
  assert.equal(de('RU'), null);
});
test('el servidor rechaza pedidos raros de imágenes', () => {
  for (const [capa, caja, w] of [['otra', '0,0,1,1', 10], ['dia', '0,0,1', 10], ['dia', '5,0,1,1', 10], ['dia', '0,0,999,1', 10], ['dia', '0,0,1,1', 9999], ['constructor', '0,0,1,1', 10]]) {
    assert.equal(leerPedido(new URLSearchParams({ capa, caja, w, h: 10 })), null);
  }
});
test('las coordenadas escritas a mano son válidas', () => {
  const con = paises.flatMap((p) => p.lugares.filter((l) => l.coord));
  assert.equal(con.length, 39);
  for (const l of con) assert.ok(Math.abs(l.coord[0]) <= 180 && Math.abs(l.coord[1]) <= 90, l.nombre);
  assert.deepEqual(paises.find((p) => p.iso === 'EC').lugares[0].coord, [-90.36, -0.63]);
});
