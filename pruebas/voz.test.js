import test from 'node:test';
import assert from 'node:assert/strict';

const sesiones = [];
globalThis.window = { webkitSpeechRecognition: class {
  start() { sesiones.push(this); }
  abort() { this.onend?.(); }
} };
const { Voz } = await import('../web/voz.js');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const resultado = (textos, isFinal) => ({ resultIndex: 0, results: [Object.assign(textos.map((transcript) => ({ transcript })), { isFinal })] });
function nueva() {
  sesiones.length = 0;
  const oido = [], estados = [];
  const voz = new Voz({ alOir: (v, f) => oido.push([v, f]), alEstado: (...e) => estados.push(e) });
  return { voz, oido, estados };
}

test('entrega todas las versiones y si la frase ya terminó', () => {
  const { voz, oido } = nueva();
  voz.empezar();
  sesiones[0].onresult(resultado([' japón', 'jamón'], true));
  assert.deepEqual(oido, [[['japón', 'jamón'], true]]);
  voz.parar();
});

test('sigue escuchando cuando el navegador corta, y se detiene al apagar', async () => {
  const { voz } = nueva();
  voz.empezar(); sesiones[0].onend(); await pausa(350);
  assert.equal(sesiones.length, 2);
  voz.parar(); await pausa(350);
  assert.equal(sesiones.length, 2);
});

test('explica el problema si no hay permiso o internet', async () => {
  const { voz, estados } = nueva();
  voz.empezar(); sesiones[0].onerror({ error: 'not-allowed' });
  assert.match(estados.at(-1)[1], /bloqueado/);
  voz.empezar();
  for (let i = 0; i < 3; i++) { const s = sesiones.at(-1); s.onerror({ error: 'network' }); s.onend(); await pausa(320); }
  assert.match(estados.at(-1)[1], /internet/);
  assert.equal(voz.activa, false);
});
