import { cargarPaises, CONTINENTES } from './paises.js';
import { crearReconocedor } from './reconocer.js';
import { Globo3D } from './globo3d.js';
import { Rotulos } from './rotulos.js';
import { Voz } from './voz.js';
import { Globo } from './globo.js';
import { buscarLugares } from './fotos.js';

const $ = (id) => document.getElementById(id);
const el = (etiqueta, props = {}, ...hijos) => {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
};
const CAMBIO_DE_FOTO = 8000;   // cada cuánto pasa sola al siguiente lugar

const [paises, territorios, angulos] = await Promise.all([
  cargarPaises(),
  fetch('datos/mapa.json').then((r) => r.json()),
  fetch('/angulos').then((r) => r.json()),
]);
const reconocer = crearReconocedor(paises);
const porIso = new Map(paises.map((p) => [p.iso, p]));
let actual = null;

// ---------- GLOBO EN PANTALLA ----------
let planeta = null, rotulos = null;
try {
  planeta = new Globo3D($('escena'), territorios, new Map(paises.map((p) => [p.iso, p.nombre])), (iso) => elegir(porIso.get(iso)));
  planeta.zona = (conPais) => {
    const w = innerWidth, h = innerHeight;
    if (w <= 900) return conPais ? { x: 0, y: 60, w, h: h * 0.5 } : { x: 0, y: 0, w, h: h * 0.72 };
    if (!conPais) return { x: w * 0.4, y: h * 0.05, w: w * 0.6, h: h * 0.95, zoom: 1 };
    const x = $('ficha').offsetLeft + $('ficha').offsetWidth;
    return { x, y: 70, w: w - x, h: h - 190 };
  };
  rotulos = new Rotulos($('rotulos'), planeta, (i) => { detenerPaseo(); verLugar(i); });
  planeta.alCuadro = (volando) => rotulos.mover(volando);
  planeta.ajustar();
  await planeta.cargar();
} catch (e) {
  console.error(e);
  $('oido').textContent = 'No se pudo mostrar el globo 3D. La información sí funciona: escribe un país.';
}
document.body.classList.remove('cargando');

// ---------- FICHA DEL PAÍS ----------
let lugares = [], paseo = null, enPais = false;
const detenerPaseo = () => { clearInterval(paseo); paseo = null; };

function verLugar(i) {
  [...$('lugares').querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  rotulos?.marcar(i);
  if (enPais) irAlLugar(i);
  const { foto } = lugares[i], pais = actual, nombre = pais.lugares[i].nombre;
  $('pie').textContent = foto ? nombre : `${nombre}: sin foto disponible`;
  $('credito').hidden = !foto;
  const quitar = [...$('fotos').children];
  const salir = () => { for (const f of quitar) { f.classList.remove('ver'); setTimeout(() => f.remove(), 1200); } };
  if (!foto) return salir();
  $('credito').href = foto.credito;
  const img = el('img', { alt: nombre });
  img.src = foto.url;
  // Se prepara antes de mostrarla, así no interrumpe el giro
  img.decode().catch(() => {}).then(() => {
    if (actual !== pais || !img.naturalWidth) return;
    $('fotos').append(img);
    img.offsetWidth;
    img.classList.add('ver');
    salir();
  });
}

async function irAlLugar(i) {
  const pais = actual, c = lugares[i].coord;
  const movio = await planeta?.mirar(c);
  if (movio && actual === pais) rotulos.ponerVecinos();
}

function pasear(pais) {
  detenerPaseo();
  const con = lugares.map((l, i) => (l.foto ? i : -1)).filter((i) => i >= 0);
  if (con.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let k = 0;
  paseo = setInterval(() => { if (actual === pais && !document.hidden) verLugar(con[++k % con.length]); }, CAMBIO_DE_FOTO);
}

async function mostrar(pais) {
  actual = pais;
  enPais = false;
  detenerPaseo();
  document.body.classList.add('con-ficha');
  $('ficha').classList.remove('lista');
  $('btn-mundo').hidden = false;
  $('nombre').textContent = pais.nombre;
  const palabra = Math.max(...pais.nombre.split(' ').map((p) => p.length));
  $('nombre').className = pais.nombre.length > 19 ? 'largo' : pais.nombre.length > 11 || palabra > 9 ? 'medio' : '';
  $('continente').textContent = CONTINENTES[pais.continente];
  $('bandera').hidden = false;
  $('bandera').src = `https://flagcdn.com/${pais.iso.toLowerCase()}.svg`;
  $('datos').replaceChildren(...[
    ['Capital', pais.capital], ['Idioma', pais.idioma], ['Moneda', pais.moneda], ['Mejor época para ir', pais.epoca],
  ].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  $('comida').textContent = pais.comida;
  $('dato').textContent = pais.dato;
  $('aviso').hidden = !pais.aviso;
  lugares = pais.lugares.map(() => ({ foto: null, coord: null }));
  $('lugares').replaceChildren(...pais.lugares.map((l, i) => el('li', {}, el('button', {
    type: 'button', onclick: () => { detenerPaseo(); verLugar(i); },
  }, el('b', { textContent: i + 1 }), el('span', {}, el('strong', { textContent: l.nombre }), `: ${l.desc}`)))));
  $('fotos').replaceChildren();
  document.querySelector('.foto').hidden = false;
  $('pie').textContent = '';
  $('credito').hidden = true;
  $('ficha').hidden = false;
  $('ficha').scrollTop = 0;
  if (innerWidth <= 900) scrollTo(0, 0);

  rotulos?.limpiar();
  const llegada = planeta?.ir(pais.iso) ?? Promise.resolve();
  requestAnimationFrame(() => requestAnimationFrame(() => $('ficha').classList.add('lista')));
  const datos = await buscarLugares(pais);
  if (actual !== pais) return;
  lugares = datos;
  document.querySelector('.foto').hidden = !lugares.some((l) => l.foto);   // sin internet no queda un cuadro vacío
  verLugar(Math.max(0, lugares.findIndex((l) => l.foto)));
  await llegada;
  if (actual !== pais) return;
  if (rotulos) {
    rotulos.ponerLugares(lugares.map((l, i) => ({ i, nombre: pais.lugares[i].nombre, coord: l.coord })).filter((l) => l.coord));
    rotulos.ponerVecinos();
  }
  enPais = true;
  pasear(pais);
}
$('bandera').onerror = () => { $('bandera').hidden = true; };

function verMundo() {
  if (!actual) return;
  actual = null;
  enPais = false;
  detenerPaseo();
  rotulos?.limpiar();
  document.body.classList.remove('con-ficha');
  $('ficha').hidden = true;
  $('btn-mundo').hidden = true;
  $('oido').textContent = voz.activa ? 'Te escucho. Di un país' : 'Toca el micrófono y habla';
  planeta?.ir(null);
}
$('btn-mundo').onclick = verMundo;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dlg-angulos').open) verMundo(); });

function elegir(pais) {
  $('oido').textContent = voz.activa ? 'Te escucho. Di otro país' : 'Toca el micrófono y di otro país';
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
$('btn-voz').onclick = () => { voz.alternar(); $('btn-voz').blur(); };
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
  while (buscando) await new Promise((r) => setTimeout(r, 200));
  if (globo.estado === 'desconectado') globo.conectar(puerto);
};
// Si ya se eligió el puerto antes, se conecta solo
// Busca el globo hasta encontrarlo: primero por cable y luego por Bluetooth
let buscando = false;
const reconectar = async () => {
  if (buscando || globo.estado !== 'desconectado') return;
  buscando = true;
  try {
    const puertos = await navigator.serial?.getPorts() ?? [];
    const esUsb = (p) => p.getInfo?.().usbVendorId !== undefined;
    puertos.sort((p, q) => esUsb(q) - esUsb(p));
    if (puertos.length && $('txt-globo').textContent === 'Conectar globo') $('txt-globo').textContent = 'Buscando el globo…';
    for (const p of puertos) if (await globo.conectar(p, true)) break;
  } finally { buscando = false; }
};
const vigilar = async () => { await reconectar().catch(() => {}); setTimeout(vigilar, 5000); };
// El puerto USB solo admite una ventana: la nueva pide a las anteriores que lo suelten
const ventanas = new BroadcastChannel('globo-guia');
ventanas.onmessage = () => location.replace('abierto.html');
ventanas.postMessage('nueva');
setTimeout(vigilar, 900);
navigator.serial?.addEventListener('connect', () => setTimeout(reconectar, 900));   // si se suelta el cable y se vuelve a enchufar

// ---------- PRESENTACIÓN (iniciar.bat abre la página con ?presentar) ----------
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || $('dlg-angulos').open || e.target.closest?.('input, button, a')) return;
  e.preventDefault();
  voz.alternar();
});
if (new URLSearchParams(location.search).has('presentar')) {
  // Si Edge ya estaba abierto no entra en pantalla completa: al menos ocupa toda la pantalla (F11 hace el resto)
  if (outerWidth < screen.availWidth) { moveTo(0, 0); resizeTo(screen.availWidth, screen.availHeight); }
  const despierta = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
  document.addEventListener('visibilitychange', despierta);   // que la pantalla no se apague
  despierta();
  // Solo si ya se dio el permiso antes; si no, hay que tocar el micrófono una vez
  navigator.permissions?.query({ name: 'microphone' }).then((p) => { if (p.state === 'granted' && !voz.activa) voz.empezar(); }).catch(() => {});
}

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
