import test from 'node:test';
import assert from 'node:assert/strict';
import { Globo } from '../web/globo.js';

// Puerto falso: guarda lo que se manda y deja simular lo que dice el ESP32
function puertoFalso() {
  let control;
  const p = {
    enviado: [], open: async () => {}, close: async () => {}, setSignals: async () => {},
    readable: new ReadableStream({ start(c) { control = c; } }),
    writable: new WritableStream({ write(b) { p.enviado.push(new TextDecoder().decode(b)); } }),
    decir: async (t) => { control.enqueue(new TextEncoder().encode(t)); await pausa(); },
    desenchufar: async () => { control.close(); p.readable = null; await pausa(); },
  };
  return p;
}
const pausa = (ms = 10) => new Promise((r) => setTimeout(r, ms));
async function conectado(op) {
  const g = new Globo(op), p = puertoFalso();
  await g.conectar(p);
  await p.decir('\nListo.\nPosicion: 0.0 grados\n');
  return { g, p };
}

test('manda el ángulo y sabe cuándo llegó, aunque la línea venga en pedazos', async () => {
  const { g, p } = await conectado();
  assert.equal(g.estado, 'quieto');
  g.ir(180); await pausa();
  assert.deepEqual(p.enviado, ['180\n']);
  assert.equal(g.estado, 'girando');
  await p.decir('Posicion: 18'); await p.decir('0.0 grados\r\n');
  assert.equal(g.estado, 'quieto'); assert.equal(g.posicion, 180);
});

test('si dicen varios países mientras gira, solo va al último', async () => {
  const { g, p } = await conectado();
  g.ir(90); await pausa(); g.ir(120); g.ir(250); await pausa();
  assert.deepEqual(p.enviado, ['90\n']);
  await p.decir('Posicion: 90.0 grados\n');
  assert.deepEqual(p.enviado, ['90\n', '250\n']);
});

test('un país dicho sin globo conectado se manda al conectar', async () => {
  const g = new Globo(), p = puertoFalso();
  g.ir(90);
  await g.conectar(p); await p.decir('Listo.\nPosicion: 0.0 grados\n');
  assert.deepEqual(p.enviado, ['90\n']);
});

test('repite la orden si el ESP32 se reinicia a medio camino', async () => {
  const { g, p } = await conectado();
  g.ir(180); await pausa();
  await p.decir('Listo.\nPosicion: 0.0 grados\n');
  assert.deepEqual(p.enviado, ['180\n', '180\n']);
  assert.equal(g.estado, 'girando');
});

test('entiende las respuestas de angulo_serial', async () => {
  const g = new Globo(), p = puertoFalso();
  await g.conectar(p); await p.decir('Listo. Posicion = 0 grados. Escribe un angulo:\n');
  assert.equal(g.estado, 'quieto');
  g.ir(90); await pausa();
  await p.decir('Yendo a 90.0 grados...\nPosicion: 1024 pasos | 90.0 grados\n');
  assert.equal(g.estado, 'quieto'); assert.equal(g.posicion, 90);
});

test('avisa si no responde o si se desconecta el cable', async () => {
  let ultimo;
  const { g, p } = await conectado({ limite: 30, alCambiar: (e) => { ultimo = e; } });
  g.ir(90); await pausa(60);
  assert.match(ultimo.mensaje, /no respondió/);
  await p.desenchufar();
  assert.equal(g.estado, 'desconectado');
});

test('la búsqueda automática no molesta si el globo está apagado, y conecta cuando se enciende', async () => {
  const vistos = [], g = new Globo({ alCambiar: (e) => vistos.push(e.estado) }), p = puertoFalso();
  const abrir = p.open;
  p.open = async () => { throw new Error('apagado'); };
  g.ir(90);
  assert.equal(await g.conectar(p, true), false);
  assert.deepEqual(vistos, []);
  p.open = abrir;
  assert.equal(await g.conectar(p, true), true);
  await p.decir('Posicion: 0.0 grados\n');           // por Bluetooth no se reinicia: solo dice dónde está
  assert.deepEqual(p.enviado, ['90\n']);
});
