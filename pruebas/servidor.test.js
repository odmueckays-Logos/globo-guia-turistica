import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearServidor } from '../servidor.js';

test('sirve la página, guarda ángulos válidos y rechaza los demás', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'globo-')), archivo = path.join(dir, 'angulos.json');
  await copyFile(new URL('../angulos.json', import.meta.url), archivo);
  const s = crearServidor(archivo);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(async () => { s.closeAllConnections(); s.close(); await rm(dir, { recursive: true }); });
  const url = `http://127.0.0.1:${s.address().port}`;
  const poner = (body) => fetch(`${url}/angulos`, { method: 'PUT', body }).then((r) => r.status);

  assert.match(await (await fetch(url)).text(), /Di el nombre de un país/);
  assert.equal((await fetch(`${url}/no-existe`)).status, 404);
  assert.notEqual((await fetch(`${url}/..%2fpackage.json`)).status, 200);
  const buenos = { America: 10, Europa: 95.5, Africa: 120, Asia: 180, Oceania: 250 };
  assert.equal(await poner(JSON.stringify(buenos)), 200);
  assert.deepEqual(JSON.parse(await readFile(archivo, 'utf8')), buenos);
  assert.equal(await poner(JSON.stringify({ ...buenos, Asia: 999 })), 400);
  assert.equal(await poner('no es json'), 400);
  assert.deepEqual(JSON.parse(await readFile(archivo, 'utf8')), buenos);
});
