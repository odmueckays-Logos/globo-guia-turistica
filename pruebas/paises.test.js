import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paises } from './util.js';

test('hay 193 países sin repetir, con el reparto de la ONU', () => {
  assert.equal(new Set(paises.map((p) => p.iso)).size, 193);
  assert.equal(paises.length, 193);
  const n = {};
  for (const p of paises) n[p.continente] = (n[p.continente] || 0) + 1;
  assert.deepEqual(n, { America: 35, Europa: 43, Africa: 54, Asia: 47, Oceania: 14 });
});

test('todos tienen la información completa', () => {
  for (const p of paises) {
    for (const k of ['nombre', 'capital', 'idioma', 'moneda', 'comida', 'epoca', 'dato']) assert.ok(p[k], `${p.nombre}: falta ${k}`);
    assert.equal(p.lugares.length, 3, `${p.nombre}: lugares`);
    for (const l of p.lugares) assert.ok(l.nombre && l.desc, `${p.nombre}: lugar incompleto`);
  }
});

test('todos están en el mapa y tienen encuadre', () => {
  const mapa = JSON.parse(readFileSync(new URL('../web/datos/mapa.json', import.meta.url), 'utf8'));
  for (const p of paises) {
    const m = mapa.find((x) => x.iso === p.iso);
    assert.ok(m, `${p.nombre} no está en el mapa`);
    const [x0, y0, x1, y1] = m.caja;
    assert.ok(x1 >= x0 && y1 >= y0 && x1 - x0 < 180, `${p.nombre}: encuadre raro ${m.caja}`);
  }
});
