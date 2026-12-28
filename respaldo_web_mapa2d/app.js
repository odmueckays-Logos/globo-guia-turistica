import { cargarPaises, CONTINENTES } from './paises.js';
import { crearReconocedor } from './reconocer.js';
import { Mapa } from './mapa.js';
import { Voz } from './voz.js';
import { Globo } from './globo.js';
import { buscarFotos } from './fotos.js';

const $ = (id) => document.getElementById(id);
const el = (etiqueta, props = {}, ...hijos) => {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
};

const [paises, territorios, angulos] = await Promise.all([
  cargarPaises(),
  fetch('datos/mapa.json').then((r) => r.json()),
  fetch('/angulos').then((r) => r.json()),
]);
const reconocer = crearReconocedor(paises);
let actual = null;

// ---------- MAPA ----------
const mapa = new Mapa($('mapa'), territorios, new Map(paises.map((p) => [p.iso, p.nombre])));
mapa.libre = () => {
  const w = $('mapa').clientWidth, h = $('mapa').clientHeight;
  if (innerWidth <= 900) return { x: 0, y: 50, w, h: h - 170 };
  return actual ? { x: 0, y: 70, w: w - $('ficha').offsetWidth, h: h - 230 } : { x: 0, y: 0, w, h };
};

// ---------- FICHA DEL PAÍS ----------
function verLugar(pais, i, fotos) {
  [...$('lugares').querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  const f = fotos[i];
  $('pie').textContent = f ? pais.lugares[i].nombre : `${pais.lugares[i].nombre}: sin foto disponible`;
  $('credito').hidden = !f;
  $('foto').classList.add('vacia');
  if (!f) return $('foto').removeAttribute('src');
  $('credito').href = f.credito;
  $('foto').alt = pais.lugares[i].nombre;
  $('foto').src = f.url;
}
$('foto').onload = () => $('foto').classList.remove('vacia');

async function mostrar(pais) {
  const primera = !actual;
  actual = pais;
  document.documentElement.style.setProperty('--pais', mapa.colorDe(pais.iso));
  document.body.classList.add('con-ficha');
  $('nombre').textContent = pais.nombre;
  $('nombre').classList.toggle('largo', pais.nombre.length > 14);
  $('continente').textContent = CONTINENTES[pais.continente];
  $('bandera').hidden = false;
  $('bandera').src = `https://flagcdn.com/${pais.iso.toLowerCase()}.svg`;
  $('datos').replaceChildren(...[
    ['Capital', pais.capital], ['Idioma', pais.idioma], ['Moneda', pais.moneda], ['Mejor época para ir', pais.epoca],
  ].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  $('comida').textContent = pais.comida;
  $('dato').textContent = pais.dato;
  $('aviso').hidden = !pais.aviso;
  let fotos = pais.lugares.map(() => null);
  $('lugares').replaceChildren(...pais.lugares.map((l, i) => el('li', {}, el('button', {
    type: 'button', onclick: () => verLugar(pais, i, fotos),
  }, el('strong', { textContent: l.nombre }), `: ${l.desc}`))));
  $('foto').classList.add('vacia');
  $('foto').removeAttribute('src');
  $('pie').textContent = 'Buscando foto…';
  $('credito').hidden = true;
  $('ficha').hidden = false;
  $('ficha').scrollTop = 0;
  if (primera) $('ficha').offsetWidth;   // el mapa ya cuenta con el espacio de la ficha
  mapa.ir(pais.iso);

  fotos = await buscarFotos(pais);
  if (actual === pais) verLugar(pais, Math.max(0, fotos.findIndex(Boolean)), fotos);
}
$('bandera').onerror = () => { $('bandera').hidden = true; };

function elegir(pais) {
  $('oido').textContent = pais.nombre;
  mostrar(pais);
  globo.ir(angulos[pais.continente]);
}

// ---------- VOZ Y TEXTO ----------
const voz = new Voz({
  alOir(versiones, esFinal) {
    $('oido').textContent = `«${versiones[0]}»`;
    if (!esFinal) return;
    const pais = reconocer(versiones);
    if (pais) elegir(pais);
    else if (versiones[0].split(' ').length <= 4) $('oido').textContent = `Oí «${versiones[0]}». Di el nombre de un país.`;
  },
  alEstado(escuchando, error) {
    $('btn-voz').setAttribute('aria-pressed', escuchando);
    $('btn-voz').setAttribute('aria-label', escuchando ? 'Apagar micrófono' : 'Activar micrófono');
    $('oido').textContent = error || (escuchando ? 'Te escucho. Di un país' : 'Toca el micrófono y habla');
  },
});
$('btn-voz').onclick = () => voz.alternar();
$('nombres').append(...paises.map((p) => p.nombre).sort((a, b) => a.localeCompare(b, 'es')).map((value) => el('option', { value })));
$('buscar').onsubmit = (e) => {
  e.preventDefault();
  const dicho = $('texto').value.trim();
  if (!dicho) return;
  const pais = reconocer(dicho);
  if (pais) { elegir(pais); $('texto').value = ''; $('texto').blur(); }
  else $('oido').textContent = `No encuentro «${dicho}» entre los 193 países de la ONU.`;
};

// ---------- GLOBO ----------
const grados = (g) => `${Number(g).toLocaleString('es-EC', { maximumFractionDigits: 1 })}°`;
const globo = new Globo({
  alCambiar({ estado, posicion, mensaje }) {
    $('btn-globo').dataset.estado = estado;
    const destino = actual ? CONTINENTES[actual.continente] : '';
    $('txt-globo').textContent = mensaje && estado === 'desconectado' ? mensaje : {
      desconectado: 'Conectar globo', conectando: 'Conectando…',
      girando: destino ? `Girando hacia ${destino}…` : 'Girando…',
      quieto: mensaje || (posicion === null ? 'Globo conectado' : `Globo en ${grados(posicion)}`),
    }[estado];
    $('posicion').textContent = estado === 'desconectado' ? 'sin conectar' : estado === 'girando' ? 'girando…' : posicion === null ? 'sin datos' : grados(posicion);
    if (mensaje) $('msg-angulos').textContent = mensaje;
    actualizarBotones();
  },
});
$('btn-globo').onclick = async () => {
  if (globo.estado !== 'desconectado') return;
  if (!navigator.serial) { $('txt-globo').textContent = 'Abre la página en Edge o Chrome para usar el USB'; return; }
  let puerto;
  try { puerto = await navigator.serial.requestPort(); } catch { return; }   // se cerró la ventana sin elegir
  globo.conectar(puerto);
};
// Si ya se eligió el puerto antes, se conecta solo
const conocidos = await navigator.serial?.getPorts() ?? [];
if (conocidos.length === 1) globo.conectar(conocidos[0]);

// ---------- ÁNGULOS ----------
const entradas = {};
for (const [clave, nombre] of Object.entries(CONTINENTES)) {
  const input = el('input', { type: 'number', min: -360, max: 360, step: 'any', required: true, value: angulos[clave] });
  input.setAttribute('aria-label', `Ángulo de ${nombre}`);
  entradas[clave] = input;
  $('filas').append(el('div', { className: 'fila' }, el('span', { textContent: nombre }), input,
    el('button', { type: 'button', textContent: 'Probar', className: 'usa-globo', onclick: () => { if (input.reportValidity()) globo.ir(input.valueAsNumber); } }),
    el('button', { type: 'button', textContent: 'Usar posición actual', className: 'usa-globo', onclick: () => { if (globo.posicion !== null) input.value = globo.posicion; } })));
}
function actualizarBotones() {
  for (const b of document.querySelectorAll('.usa-globo, [data-orden]')) b.disabled = globo.estado !== 'quieto';
}
for (const b of document.querySelectorAll('[data-orden]')) b.onclick = () => globo.orden(b.dataset.orden);
actualizarBotones();
$('btn-angulos').onclick = () => { $('msg-angulos').textContent = ''; $('dlg-angulos').showModal(); };
$('guardar').onclick = async () => {
  if (!$('form-angulos').reportValidity()) return;
  const nuevos = Object.fromEntries(Object.entries(entradas).map(([k, i]) => [k, i.valueAsNumber]));
  try {
    const r = await fetch('/angulos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nuevos) });
    if (!r.ok) throw new Error(await r.text());
    Object.assign(angulos, nuevos);
    $('msg-angulos').textContent = 'Ángulos guardados.';
  } catch (e) {
    $('msg-angulos').textContent = `No se guardaron: ${e.message}. Revisa que la ventana del servidor siga abierta.`;
  }
};
