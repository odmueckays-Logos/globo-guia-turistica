import test from 'node:test';
import assert from 'node:assert/strict';
import { crearReconocedor } from '../web/reconocer.js';
import { paises } from './util.js';

const reconocer = crearReconocedor(paises);
const iso = (f) => reconocer(f)?.iso ?? null;

test('reconoce los 193 nombres solos y dentro de una frase', () => {
  for (const p of paises) {
    assert.equal(iso(p.nombre), p.iso, p.nombre);
    assert.equal(iso(`quiero viajar a ${p.nombre} este año`), p.iso, `frase con ${p.nombre}`);
  }
});

test('todas las otras formas de decirlo llevan al país correcto', () => {
  for (const p of paises) for (const a of p.alias) assert.equal(iso(a.replace('=', '')), p.iso, a);
});

for (const [frase, esperado] of [
  ['llévame a Japón por favor', 'JP'], ['PERU', 'PE'], ['muéstrame los Países Bajos', 'NL'],
  ['Guinea Ecuatorial', 'GQ'], ['Guinea-Bisáu', 'GW'], ['Papúa Nueva Guinea', 'PG'], ['Guinea', 'GN'],
  ['Níger', 'NE'], ['Nigeria', 'NG'], ['Sudán del Sur', 'SS'], ['Sudán', 'SD'],
  ['República Dominicana', 'DO'], ['Dominica', 'DM'], ['República del Congo', 'CG'],
  ['República Democrática del Congo', 'CD'], ['Corea', 'KR'], ['Corea del Norte', 'KP'],
  ['Austria', 'AT'], ['Australia', 'AU'], ['Irán', 'IR'], ['Irak', 'IQ'], ['EE.UU.', 'US'],
  ['Inglaterra', 'GB'], ['de Perú a Japón', 'JP'], ['Kazakistán', 'KZ'], ['Liechtenstain', 'LI'],
  ['la India', 'IN'], ['chat', 'TD'],
]) test(`"${frase}" -> ${esperado}`, () => assert.equal(iso(frase), esperado));

for (const frase of ['', 'hola cómo estás', 'la ciudad antigua es bonita', 'me da gana de comer',
  'abre el chat', 'perdón', 'buenos días a todos', 'qué bonito el globo']) {
  test(`"${frase}" no es ningún país`, () => assert.equal(iso(frase), null));
}

test('usa las otras versiones que da el navegador', () => {
  assert.equal(iso(['jamón', 'japón']), 'JP');
});
