// Calcula en el computador lo que la tablet no puede calcular en vivo.
// Usa el mismo sombreador de la página (web/globo3d.js) y guarda el resultado ya iluminado.
import * as THREE from 'three';
import { medidas, region } from '/region.js';

const RAD = Math.PI / 180, LADO = 1024;
const pedir = new URLSearchParams(location.search).get('iso');
const fuente = await (await fetch('/globo3d.js')).text();
const TIERRA = fuente.match(/const TIERRA = \/\* glsl \*\/`([\s\S]*?)`;/)[1];
// Se mira cada punto de frente: el brillo del borde depende de la cámara y lo pone la tablet
const PLANO = TIERRA
  .replace('vec3 N = normalize(vNormal2), V = normalize(cameraPosition - vMundo);', 'vec3 N = vec3(0.0, 0.0, 1.0), V = N;')
  .replace('smoothstep(revelar * 1.5 - 0.35, revelar * 1.5, distancia)', '0.0');
if (PLANO === TIERRA) throw new Error('El sombreador cambió: revisa horno.js');

const mapa = await (await fetch('/datos/mapa.json')).json();
const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.12;
const cargador = new THREE.TextureLoader();
const afinar = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t; };
const [dia, noche] = (await Promise.all(['dia', 'noche'].map((n) => cargador.loadAsync(`/recursos/tierra-${n}.jpg`)))).map(afinar);
const negro = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); negro.needsUpdate = true;
const u = Object.fromEntries(Object.entries({
  dia, noche, regDia: negro, regNoche: negro, mascara: negro, mascaraMundo: negro,
  regCaja: new THREE.Vector4(0, 0, 1, 1), mascCaja: new THREE.Vector4(0, 0, 1, 1), regMezclaDia: 0, regMezclaNoche: 0,
  anochecer: 0, revelar: 0, radioPais: 1, sol: new THREE.Vector3(), centro: new THREE.Vector3(0, 0, 1), ventana: new THREE.Vector4(),
}).map(([k, value]) => [k, { value }]));
const escena = new THREE.Scene(), camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: u, fragmentShader: PLANO, depthTest: false,
  vertexShader: `uniform vec4 ventana; varying vec2 vUv; varying vec3 vNormal2; varying vec3 vMundo;
    void main() { vUv = (ventana.xy + uv * ventana.zw + vec2(180.0, 90.0)) / vec2(360.0, 180.0); vNormal2 = vMundo = vec3(0.0); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
}));
plano.frustumCulled = false;
escena.add(plano);

const pintor = new Worker('/pintor.js'), esperas = new Map();
let turno = 0;
pintor.onmessage = ({ data: { id, imagen, error } }) => { const e = esperas.get(id); esperas.delete(id); if (error) e.no(new Error(error)); else e.si(imagen); };
async function encargar(tarea, datos, color) {
  const imagen = await new Promise((si, no) => { esperas.set(++turno, { si, no }); pintor.postMessage({ id: turno, tarea, datos }); });
  const t = new THREE.Texture(imagen);
  t.flipY = false; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const hoja = document.createElement('canvas'), x = hoja.getContext('2d');
// Dibuja la caja [lon, lat, ancho, alto] y le traza encima las fronteras
function dibujar(caja, w, h, fronteras, grosor) {
  u.ventana.value.set(...caja);
  r.setSize(w, h, false);
  r.render(escena, camara);
  hoja.width = w; hoja.height = h;
  x.drawImage(r.domElement, 0, 0);
  if (!fronteras) return;
  x.beginPath();
  const kx = w / caja[2], ky = h / caja[3], X = (g) => (g - caja[0]) * kx, Y = (g) => (caja[1] + caja[3] - g) * ky;
  for (const giro of [-360, 0, 360]) for (const t of mapa) {
    if (t.caja[2] + giro < caja[0] || t.caja[0] + giro > caja[0] + caja[2]) continue;
    for (const a of t.anillos) for (let i = 0; i < a.length; i += 2) {
      const j = (i + 2) % a.length;
      if (Math.abs(a[i]) >= 17995 && Math.abs(a[j]) >= 17995) continue;
      x.moveTo(X(a[i] / 100 + giro), Y(a[i + 1] / 100)); x.lineTo(X(a[j] / 100 + giro), Y(a[j + 1] / 100));
    }
  }
  x.strokeStyle = '#8fb4e6'; x.globalAlpha = fronteras; x.lineWidth = grosor; x.stroke(); x.globalAlpha = 1;
}
async function guardar(nombre, calidad) {
  const b = await new Promise((si) => hoja.toBlob(si, 'image/jpeg', calidad));
  const q = await fetch('/guardar?' + new URLSearchParams({ nombre }), { method: 'POST', body: b });
  if (!q.ok) throw new Error(await q.text());
}
const lados = (an, al, cos) => { const e = LADO / Math.max(an * cos, al); return [Math.max(64, Math.round(an * cos * e)), Math.max(64, Math.round(al * e))]; };
const centro = (a) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } return { c: [(x0 + x1) / 200, (y0 + y1) / 200], lado: Math.max(x1 - x0, y1 - y0) / 100 }; };

const MUNDO = [-180, -90, 360, 180];
u.sol.value.set(0, Math.sqrt(1 - 0.78 ** 2), 0.78);
dibujar(MUNDO, 4096, 2048); await guardar('dia.jpg', 0.9);
u.anochecer.value = 1;
dibujar(MUNDO, 4096, 2048, 0.28, 0.9); await guardar('noche.jpg', 0.92);

const fichas = [], errores = [];
const codigos = pedir ? pedir.split(',') : (await (await fetch('/codigos')).json());
const lejanos = await (await fetch('/lejanos')).json();

// Hornea un encuadre: la zona de noche y el país encendido. m dice qué zona de satélite usar.
async function encuadre(p, zona, m, nombre) {
  const reg = region(m), usadas = [], ficha = { caja: zona };
  u.revelar.value = 0; u.regMezclaDia.value = u.regMezclaNoche.value = 0; u.mascara.value = u.mascaraMundo.value = u.regDia.value = u.regNoche.value = negro;
  if (reg) {
    const { w, h, partes } = reg;
    const [d, n] = await Promise.all(['dia', 'noche'].map((capa) => encargar('satelite', { capa, w, h, partes }, true)));
    usadas.push(d, n);
    u.regDia.value = d; u.regNoche.value = n; u.regCaja.value.set(...reg.caja);
    u.regMezclaDia.value = u.regMezclaNoche.value = 1;
    const cos = Math.cos((reg.caja[1] + reg.caja[3] / 2) * RAD), [aw, ah] = lados(reg.caja[2], reg.caja[3], cos);
    dibujar(reg.caja, aw, ah, 0.30, 1.1); await guardar(`${nombre}_n.jpg`, 0.88);
    ficha.amplia = reg.caja;
  }
  // El país encendido, recortado con el aire justo para su resplandor
  const cosP = Math.cos(m.lat * RAD), [x0, y0, x1, y1] = zona, lado = Math.max((x1 - x0) * cosP, y1 - y0), aire = Math.max(lado * 0.22, 0.4);
  const b = Math.max(-90, y0 - aire), a = Math.min(90, y1 + aire), caja = [x0 - aire / cosP, b, x1 - x0 + (2 * aire) / cosP, a - b];
  const e = 2048 / Math.max(caja[2] * cosP, caja[3]), mw = Math.max(16, Math.round(caja[2] * cosP * e)), mh = Math.max(16, Math.round(caja[3] * e));
  const cs = p.anillos.map(centro), focos = cs.every((q) => q.lado < 0.25) ? cs.map((q) => q.c) : [];
  const masc = await encargar('mascara', { anillos: p.anillos, focos, w: mw, h: mh, x0: caja[0], y1: a, k: mw / caja[2], ky: mh / caja[3], grosor: 3.2 * 1.5, halo: 46 });
  usadas.push(masc);
  u.mascara.value = masc; u.mascCaja.value.set(...caja); u.revelar.value = 1;
  const [tw, th] = lados(caja[2], caja[3], cosP);
  dibujar(caja, tw, th, 0.30, 1.4); await guardar(`${nombre}_d.jpg`, 0.9);
  ficha.justa = caja;
  for (const t of usadas) { t.dispose(); t.image.close?.(); }
  return { ...ficha, diminuto: focos.length > 0 };
}
for (const iso of codigos) {
  try {
    const p = mapa.find((m) => m.iso === iso), ficha = { iso, etiqueta: p.etiqueta, ...await encuadre(p, p.caja, medidas(p.caja), iso), lejos: {} };
    for (const l of lejanos.filter((x) => x.iso === iso)) {
      const zona = [l.lon - 2.5, l.lat - 2.5, l.lon + 2.5, l.lat + 2.5];
      ficha.lejos[l.i] = await encuadre(p, zona, { lon: l.lon, lat: l.lat, ax: 0, ay: 0 }, `${iso}_${l.i}`);
    }
    fichas.push(ficha);
  } catch (e) { errores.push(`${iso}: ${e.message}`); }
}
await fetch('/fin', { method: 'POST', body: JSON.stringify({ fichas, errores }) });
