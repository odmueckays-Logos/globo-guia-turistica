// Globo terráqueo 3D: gira hasta el país elegido, lo deja en pleno día y al resto en la noche
import * as THREE from 'three';
import { medidas, region } from './region.js';

const RAD = Math.PI / 180, FOV = 34;
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const mezclar = (a, b, t) => a + (b - a) * t;
const suave = (a, b, v) => { const t = limitar((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function cajaDe(a) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
  return [x0 / 100, y0 / 100, x1 / 100, y1 / 100];
}
const centroDe = (a) => { const [x0, y0, x1, y1] = cajaDe(a); return [(x0 + x1) / 2, (y0 + y1) / 2]; };
export const esDiminuto = (p) => p.anillos.every((a) => { const [x0, y0, x1, y1] = cajaDe(a); return Math.max(x1 - x0, y1 - y0) < 0.25; });
const otroCuadro = () => new Promise(requestAnimationFrame);
const giroCorto = (de, a) => ((a - de + 540) % 360 + 360) % 360 - 180;

export function aVector(lon, lat, r = 1) {
  const c = Math.cos(lat * RAD);
  return new THREE.Vector3(r * c * Math.sin(lon * RAD), r * Math.sin(lat * RAD), r * c * Math.cos(lon * RAD));
}

// ---------- SOMBREADORES ----------
const VERTICE = /* glsl */`
  varying vec2 vUv; varying vec3 vNormal2; varying vec3 vMundo;
  void main() {
    vUv = uv;
    vec4 m = modelMatrix * vec4(position, 1.0);
    vMundo = m.xyz; vNormal2 = normalize(mat3(modelMatrix) * position);
    gl_Position = projectionMatrix * viewMatrix * m;
  }`;

const TIERRA = /* glsl */`
  uniform sampler2D dia, noche, regDia, regNoche, mascara, mascaraMundo;
  uniform vec4 regCaja, mascCaja;      // lon0, lat0, ancho, alto (grados)
  uniform float regMezclaDia, regMezclaNoche, anochecer, revelar, radioPais;
  uniform vec3 sol, centro;
  varying vec2 vUv; varying vec3 vNormal2; varying vec3 vMundo;

  // El salto de 360 grados queda en el lado opuesto del planeta, donde no se ve
  vec2 enCaja(vec4 c, vec2 g) { return vec2((mod(g.x - c.x - c.z * 0.5 + 900.0, 360.0) - 180.0) / c.z + 0.5, (g.y - c.y) / c.w); }
  float dentro(vec2 p, float borde) {
    vec2 a = smoothstep(vec2(0.0), vec2(borde), p) * smoothstep(vec2(0.0), vec2(borde), 1.0 - p);
    return a.x * a.y;
  }
  void main() {
    vec2 g = vec2(vUv.x * 360.0 - 180.0, vUv.y * 180.0 - 90.0);
    vec3 N = normalize(vNormal2), V = normalize(cameraPosition - vMundo);

    vec3 cd = texture2D(dia, vUv).rgb, cn = texture2D(noche, vUv).rgb;
    vec2 r = enCaja(regCaja, g);
    float enReg = dentro(r, 0.12);
    cd = mix(cd, texture2D(regDia, r).rgb, enReg * regMezclaDia);
    cn = mix(cn, texture2D(regNoche, r).rgb, enReg * regMezclaNoche);

    // De día
    float mar = smoothstep(0.0, 0.05, cd.b - cd.r);
    vec3 color = mix(pow(cd, vec3(0.80)) * 1.45, cd * vec3(0.72, 1.0, 1.12) + vec3(0.001, 0.005, 0.014), mar);
    float luzSol = dot(N, sol);
    // De noche: relieve apenas azulado y luces de ciudad
    float gris = dot(color, vec3(0.3, 0.55, 0.15));
    vec3 oscuro = mix(vec3(gris), color, 0.30) * vec3(0.105, 0.165, 0.29) * mix(1.0, 0.62, mar);
    // De cerca las luces ocupan mucha pantalla: se atenúan para que el país siga mandando
    float ciudad = pow(smoothstep(0.14, 1.0, cn.r), 1.5) * mix(1.0, mix(0.26, 0.6, smoothstep(11.0, 48.0, regCaja.w)), enReg * regMezclaNoche);
    oscuro += mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.76, 0.40), ciudad) * ciudad * 0.95;

    // En reposo: sol real con atardecer
    float d = smoothstep(-0.08, 0.30, luzSol);
    vec3 brillo = vec3(1.0, 0.93, 0.8) * pow(max(dot(N, normalize(sol + V)), 0.0), 110.0) * 0.10 * mar;
    vec3 reposo = mix(oscuro, color * (0.22 + 0.95 * max(luzSol, 0.0)) + brillo, d);
    reposo *= mix(vec3(1.0), vec3(1.10, 0.92, 0.80), d * (1.0 - d) * 2.4);

    // Con país elegido: anochece y solo el país queda de día
    vec2 m = enCaja(mascCaja, g);
    float enM = step(0.0, m.x) * step(m.x, 1.0) * step(0.0, m.y) * step(m.y, 1.0);
    vec3 k = mix(texture2D(mascaraMundo, vUv).rgb, texture2D(mascara, m).rgb, enM);
    float distancia = acos(clamp(dot(normalize(N), centro), -1.0, 1.0)) / max(radioPais, 0.001);
    float onda = 1.0 - smoothstep(revelar * 1.5 - 0.35, revelar * 1.5, distancia);
    onda = revelar >= 1.0 ? 1.0 : onda * step(0.001, revelar);
    vec3 noctur = oscuro * (1.0 - 0.35 * k.r);
    noctur += vec3(1.0, 0.76, 0.40) * k.g * k.g * (1.0 - k.r) * 0.42 * onda;
    vec3 pais = color * 1.22 + vec3(0.035, 0.028, 0.015);
    pais *= 1.0 - 0.30 * smoothstep(0.35, 1.1, dot(pais, vec3(0.3, 0.6, 0.1)));    // desiertos y nieve sin quemarse
    vec3 elegido = mix(noctur, pais, k.r * onda);
    elegido = mix(elegido, vec3(1.0, 0.80, 0.46) * 1.1, k.b * onda * 0.9);
    float frente = onda * (1.0 - smoothstep(0.0, 0.22, abs(distancia - revelar * 1.5 + 0.17))) * step(revelar, 0.999);
    elegido += vec3(1.0, 0.75, 0.4) * frente * k.r * 0.55;

    vec3 c = mix(reposo, elegido, anochecer);
    float borde = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    float luzBorde = mix(0.05 + 0.80 * smoothstep(-0.2, 0.6, luzSol), 0.62, anochecer);
    c += vec3(0.22, 0.48, 1.0) * borde * 0.75 * luzBorde;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const AIRE = /* glsl */`
  uniform vec3 sol; uniform float anochecer; varying vec3 vMundo;
  void main() {
    vec3 rd = normalize(vMundo - cameraPosition);
    vec3 cerca = cameraPosition - rd * dot(cameraPosition, rd);    // punto del rayo más cercano al planeta
    float h = max(length(cerca) - 1.0, 0.0);
    float luz = mix(0.12 + 0.88 * smoothstep(-0.35, 0.55, dot(normalize(cerca), sol)), 0.6, anochecer);
    vec3 c = vec3(0.16, 0.40, 1.0) * exp(-h * 34.0) * 0.85 + vec3(0.55, 0.80, 1.0) * exp(-h * 160.0) * 0.55;
    gl_FragColor = vec4(c * luz, 1.0);
    #include <colorspace_fragment>
  }`;

// ---------- GEOMETRÍA ----------
function esfera(nx, ny) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    pos.push(...aVector((i / nx) * 360 - 180, (j / ny) * 180 - 90).toArray());
    uv.push(i / nx, j / ny);
    if (i < nx && j < ny) {
      const a = j * (nx + 1) + i, b = a + nx + 1;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function estrellas() {
  const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const z = azar() * 2 - 1, a = azar() * 2 * Math.PI, r = Math.sqrt(1 - z * z), b = 0.12 + 0.88 * azar() ** 7, t = azar();
    pos.set([20 * r * Math.cos(a), 20 * r * Math.sin(a), 20 * z], i * 3);
    col.set([b * (0.82 + 0.18 * t), b * 0.92, b * (1 - 0.15 * t)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
}

export class Globo3D {
  constructor(canvas, territorios, nombres, alElegir) {
    this.canvas = canvas;
    this.alElegir = alElegir;
    this.paises = new Map();
    this.territorios = territorios;
    for (const t of territorios) if (nombres.has(t.iso)) this.paises.set(t.iso, { ...t, nombre: nombres.get(t.iso), diminuto: esDiminuto(t) });
    // zona de la pantalla que la información deja libre, en píxeles
    this.zona = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight });
    this.alCuadro = () => {};

    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.12;
    this.r.setClearColor('#03070f');
    this.densidad = Math.min(devicePixelRatio || 1, 1.5);
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(FOV, 1, 0.01, 60);
    this.grupo = new THREE.Group();

    const negro = this.negro = this.lienzo(2, 2);
    this.u = {
      dia: { value: negro }, noche: { value: negro }, regDia: { value: negro }, regNoche: { value: negro },
      mascara: { value: negro }, mascaraMundo: { value: negro },
      regCaja: { value: new THREE.Vector4(0, 0, 1, 1) }, mascCaja: { value: new THREE.Vector4(0, 0, 1, 1) },
      regMezclaDia: { value: 0 }, regMezclaNoche: { value: 0 }, anochecer: { value: 0 }, revelar: { value: 0 }, radioPais: { value: 1 },
      sol: { value: new THREE.Vector3(-0.80, 0.36, 0.42).normalize() }, centro: { value: new THREE.Vector3(0, 0, 1) },
    };
    this.grupo.add(new THREE.Mesh(esfera(512, 256), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERTICE, fragmentShader: TIERRA })));
    this.fronteras = this.crearFronteras();
    this.grupo.add(this.fronteras);
    this.escena.add(this.grupo, estrellas(), new THREE.Mesh(new THREE.SphereGeometry(1.25, 96, 64), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: VERTICE, fragmentShader: AIRE, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })));

    this.vista = null;        // lon, lat, d (distancia al suelo), cx, cy (centro en pantalla)
    this.elegido = null;
    this.vuelo = null;
    this.lejos = null;        // lugar visitado fuera de la vista del país
    this.porClave = new Map();
    this.pedidos = new Set();
    this.encargos = new Map();
    this.iluminable = false;  // el resaltado del país elegido ya está dibujado
    this.pintor = new Worker('pintor.js');
    this.pintor.onmessage = ({ data: { id, imagen, error } }) => {
      const e = this.encargos.get(id);
      this.encargos.delete(id);
      if (error) e.fallo(new Error(error)); else e.listo(imagen);
    };
    this.arrastre = null;
    this.libre = false;       // el visitante movió el globo a mano
    this.nace = performance.now();
    this.manejarPuntero();
    new ResizeObserver(() => this.ajustar()).observe(canvas);
    this.ajustar();
  }

  async cargar() {
    const cargador = new THREE.TextureLoader();
    const [dia, noche] = await Promise.all(['dia', 'noche'].map((n) => cargador.loadAsync(`recursos/tierra-${n}.jpg`)));
    for (const t of [dia, noche]) this.afinar(t);
    this.u.dia.value = dia;
    this.u.noche.value = noche;
    this.r.initTexture(dia);
    this.r.initTexture(noche);
    // Ensayo: el primer dibujo siempre es el más lento, mejor que ocurra durante la carga
    const cuadro = [100, 100, 900, 100, 900, 900, 100, 900];
    const prueba = await this.encargar('mascara', { anillos: [cuadro], focos: [], w: 2048, h: 1638, x0: 0, y1: 10, k: 200, ky: 160, grosor: 3, halo: 46 });
    this.afinar(prueba);
    this.r.initTexture(prueba);
    this.u.regDia.value = this.u.mascara.value = prueba;
    this.ajustar();
    this.colocar(this.vista);
    this.r.render(this.escena, this.camara);
    this.u.regDia.value = this.u.mascara.value = this.negro;
    prueba.dispose();
    this.previo = performance.now();
    this.r.setAnimationLoop((t) => this.cuadro(t));
  }

  afinar(t) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy());
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }

  lienzo(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  crearFronteras() {
    const p = [];
    for (const t of this.territorios) for (const a of t.anillos) {
      for (let i = 0; i < a.length; i += 2) {
        const j = (i + 2) % a.length;
        if (Math.abs(a[i]) >= 17995 && Math.abs(a[j]) >= 17995) continue;   // corte artificial en la línea de fecha
        p.push(...aVector(a[i] / 100, a[i + 1] / 100, 1.0006).toArray(), ...aVector(a[j] / 100, a[j + 1] / 100, 1.0006).toArray());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#8fb4e6', transparent: true, opacity: 0, depthWrite: false }));
  }

  // ---------- ENCUADRE ----------
  ajustar() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.r.setPixelRatio(this.densidad);
    this.r.setSize(w, h, false);
    this.camara.aspect = w / h;
    if (this.vuelo) this.vuelo.hasta = { ...this.vistaDe(this.elegido), lon: this.vuelo.hasta.lon, lat: this.vuelo.hasta.lat };
    else if (!this.libre) this.vista = { ...this.vistaDe(this.elegido), ...(this.vista && !this.elegido ? { lon: this.vista.lon } : {}), ...(this.lejos ? { lon: this.lejos[0], lat: this.lejos[1] } : {}) };
  }

  vistaDe(p) {
    const z = this.zona(!!p), H = this.canvas.clientHeight;
    const base = Math.tan((FOV / 2) * RAD), ty = (base * z.h) / H, tx = (base * z.w) / H;
    const entero = 1 / Math.sin(Math.atan(Math.min(tx, ty))) - 1;    // distancia para ver el planeta completo
    const v = { cx: z.x + z.w / 2, cy: z.y + z.h / 2 };
    if (!p) return { ...v, lon: -70, lat: 12, d: entero * (z.zoom || 1) };
    const m = medidas(p.caja), tam = Math.max(m.ax, m.ay), minimo = tam < 0.25 ? 0.9 : tam < 0.5 ? 1.8 : 2.4;
    const cabe = (a, t) => Math.sin(Math.min(a, 90) * RAD) / t - (1 - Math.cos(Math.min(a, 90) * RAD));
    const d = Math.max(cabe(Math.max(m.ax * 1.22, minimo), tx), cabe(Math.max(m.ay * 1.22, minimo), ty));
    return { ...v, lon: m.lon, lat: m.lat, d: Math.min(d, entero * 1.02) };
  }

  // Cuanto más cerca, más inclinada: así se ve el horizonte
  colocar(v, desvio = 0) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const inclina = mezclar(43, 0, suave(0.12, 1.7, v.d)) * RAD;
    this.grupo.rotation.set(v.lat * RAD, -v.lon * RAD, 0, 'XYZ');
    const c = this.camara;
    c.position.set(v.d * Math.sin(inclina) * Math.sin(desvio), -v.d * Math.sin(inclina) * Math.cos(desvio), 1 + v.d * Math.cos(inclina));
    c.up.set(0, 1, 0);
    c.lookAt(0, 0, 1);
    c.near = Math.max(0.004, v.d * 0.15);
    c.setViewOffset(w, h, w / 2 - v.cx, h / 2 - v.cy, w, h);
    c.updateMatrixWorld();
    this.grupo.updateMatrixWorld();
  }

  // Dónde cae una coordenada en la pantalla (null si está detrás del horizonte)
  enPantalla(lon, lat) {
    const p = aVector(lon, lat).applyMatrix4(this.grupo.matrixWorld), n = p.clone();
    if (n.dot(this.camara.position.clone().sub(p).normalize()) < 0.12) return null;
    p.project(this.camara);
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  // ---------- PAÍS ELEGIDO ----------
  ir(iso) {
    const p = iso ? this.paises.get(iso) : null, ahora = performance.now();
    this.elegido = p;
    this.libre = false;
    const desde = { ...this.vista }, hasta = this.vistaDe(p);
    if (!p) hasta.lon = desde.lon + 40;
    const dLon = giroCorto(desde.lon, hasta.lon), dLat = hasta.lat - desde.lat;
    const angulo = Math.hypot(dLon * Math.cos(((desde.lat + hasta.lat) / 2) * RAD), dLat);
    const dura = QUIETO ? 1 : 1900 + 1700 * Math.min(1, angulo / 110);
    this.vuelo = { desde, hasta, dLon, dLat, angulo, inicio: ahora, dura, noche0: this.u.anochecer.value, luz0: this.u.revelar.value, cambiada: false };
    this.lejos = null;
    this.pedido = p && this.pedirRegion(p.iso, medidas(p.caja));
    return new Promise((listo) => { this.vuelo.listo = listo; });
  }

  // Lleva la cámara a un lugar que queda fuera de la vista (por ejemplo, Galápagos) o de vuelta al país
  mirar(coord) {
    if (!this.elegido || this.libre || (this.vuelo && !this.vuelo.corto)) return Promise.resolve(false);
    const z = this.zona(true), pais = this.elegido, casa = this.vistaDe(pais);
    let lejos = null;
    if (coord) {
      const actual = this.vista;
      this.colocar(casa);
      const p = this.enPantalla(...coord);
      this.colocar(actual);
      if (!p || p.x < z.x + 50 || p.x > z.x + z.w - 40 || p.y < z.y || p.y > z.y + z.h + 40) { Object.assign(casa, { lon: coord[0], lat: coord[1] }); lejos = coord; }
    }
    const desde = { ...this.vista }, dLon = giroCorto(desde.lon, casa.lon), dLat = casa.lat - desde.lat;
    if (Math.hypot(dLon, dLat) < 0.05) return Promise.resolve(false);
    this.vuelo = { corto: true, desde, hasta: casa, dLon, dLat, angulo: Math.hypot(dLon, dLat), inicio: performance.now(), dura: QUIETO ? 1 : 1900, cambiada: true };
    // El detalle se cambia con el sitio tapado: al llegar si va lejos, al salir si vuelve
    const cambiar = () => {
      const c = lejos && [lejos[0] - 2.5, lejos[1] - 2.5, lejos[0] + 2.5, lejos[1] + 2.5];
      this.pintarMascara(pais, c || pais.caja);
      this.usarRegion(c ? this.pedirRegion(lejos.join(), { ...medidas(c), ax: 0, ay: 0 }) : this.pedido);
    };
    const antes = this.lejos;
    this.lejos = lejos;
    if (lejos) this.pedirRegion(lejos.join(), { lon: lejos[0], lat: lejos[1], ax: 0, ay: 0 });
    if (antes && !lejos) cambiar();
    return new Promise((listo) => { this.vuelo.listo = () => { if (lejos) cambiar(); listo(true); }; });
  }

  // Encarga un dibujo al hilo aparte y lo devuelve listo para la tarjeta gráfica
  encargar(tarea, datos) {
    return new Promise((listo, fallo) => {
      const id = this.turno = (this.turno || 0) + 1;
      this.encargos.set(id, { listo, fallo });
      this.pintor.postMessage({ id, tarea, datos });
    }).then((imagen) => {
      const t = new THREE.Texture(imagen);
      t.flipY = false;
      t.needsUpdate = true;
      return t;
    });
  }

  // Dibuja el resaltado del país: uno detallado de su zona y otro de todo el mundo
  async pintarMascara(p, zona = p.caja) {
    const pedido = this.pedidoMascara = {};
    const focos = p.diminuto ? p.anillos.map(centroDe) : [], { anillos } = p;
    const [x0, y0, x1, y1] = zona, cos = Math.cos(((y0 + y1) / 2) * RAD);
    const lado = Math.max((x1 - x0) * cos, y1 - y0), aire = Math.max(lado * 0.22, 0.4);
    const caja = [x0 - aire / cos, Math.max(-90, y0 - aire), x1 + aire / cos, Math.min(90, y1 + aire)];
    const an = caja[2] - caja[0], al = caja[3] - caja[1], esc = 2048 / Math.max(an * cos, al);
    const w = Math.max(16, Math.round(an * cos * esc)), h = Math.max(16, Math.round(al * esc));
    const texturas = await Promise.all([
      this.encargar('mascara', { anillos, focos, w, h, x0: caja[0], y1: caja[3], k: w / an, ky: h / al, grosor: 3.2, halo: 46 }),
      this.encargar('mascara', { anillos, focos, w: 2048, h: 1024, x0: -180, y1: 90, k: 2048 / 360, ky: 1024 / 180, grosor: 0.8, halo: 3 }),
    ]);
    for (const t of texturas) {     // una carga por cuadro, para que no se note
      t.anisotropy = 4;
      await otroCuadro();
      if (this.pedidoMascara === pedido) this.r.initTexture(t);
    }
    if (this.pedidoMascara !== pedido) { for (const t of texturas) t.dispose(); return; }
    this.soltar('mascara', 'mascaraMundo');
    [this.u.mascara.value, this.u.mascaraMundo.value] = texturas;
    this.u.mascCaja.value.set(caja[0], caja[1], an, al);
    const m = medidas(p.caja);
    this.u.radioPais.value = Math.max(0.8, Math.hypot(m.ax, m.ay)) * RAD;
    this.centroPais = aVector(m.lon, m.lat);
    this.iluminable = true;
  }

  // Imagen de satélite detallada, guardada por el servidor local
  async traerRegion(m) {
    const reg = region(m);
    if (!reg) return null;
    const { w, h, partes, caja } = reg;
    const [dia, noche] = await Promise.all(['dia', 'noche'].map((capa) => this.encargar('satelite', { capa, w, h, partes }).then((t) => {
      this.afinar(t).wrapS = THREE.ClampToEdgeWrapping;
      return t;
    }).catch(() => null)));
    return { dia, noche, caja };
  }

  // Muestra una región cuando esté lista, si el visitante sigue en el mismo sitio
  async usarRegion(pedido) {
    this.pedidoVisible = pedido;
    const reg = await pedido;
    if (!reg) return;
    if (!this.pedidos.has(pedido)) { reg.dia?.dispose(); reg.noche?.dispose(); return; }
    if (this.pedidoVisible !== pedido) return;
    for (const t of [reg.dia, reg.noche]) if (t) {
      await otroCuadro();
      if (this.pedidoVisible !== pedido) return;
      this.r.initTexture(t);
    }
    this.u.regCaja.value.set(...reg.caja);
    this.u.regDia.value = reg.dia || this.negro;
    this.u.regNoche.value = reg.noche || this.negro;
    this.u.regMezclaDia.value = this.u.regMezclaNoche.value = 0;
    this.region = { desde: performance.now(), dia: !!reg.dia, noche: !!reg.noche };
  }

  pedirRegion(clave, m) {
    if (!this.porClave.has(clave)) {
      const pedido = this.traerRegion(m);
      this.porClave.set(clave, pedido);
      this.pedidos.add(pedido);
    }
    return this.porClave.get(clave);
  }

  soltar(...nombres) {
    for (const n of nombres) if (this.u[n].value !== this.negro) { this.u[n].value.dispose(); this.u[n].value = this.negro; }
  }

  // Al cambiar de país se libera la memoria de las regiones anteriores, menos la que ya viene en camino
  soltarRegiones(menos) {
    this.region = this.pedidoVisible = null;
    this.u.regDia.value = this.u.regNoche.value = this.negro;
    for (const [clave, pedido] of this.porClave) {
      if (pedido === menos) continue;
      this.porClave.delete(clave);
      this.pedidos.delete(pedido);
      pedido.then((r) => { r?.dia?.dispose(); r?.noche?.dispose(); });
    }
  }

  // ---------- ANIMACIÓN ----------
  cuadro(ahora) {
    const paso = Math.min(0.05, (ahora - this.previo) / 1000);
    this.vigilarRitmo(ahora - this.previo);
    this.previo = ahora;
    const u = this.u, v = this.vuelo;
    let desvio = 0;
    if (v) {
      const t = limitar((ahora - v.inicio) / v.dura, 0, 1), e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      const alto = 2.3 * suave(8, 75, v.angulo), sube = Math.sin(Math.PI * e) ** 1.4;
      const d = Math.exp(mezclar(Math.log(v.desde.d), Math.log(v.hasta.d), e));
      this.vista = {
        lon: v.desde.lon + v.dLon * e, lat: v.desde.lat + v.dLat * e, d: d + Math.max(0, alto - d) * sube,
        cx: mezclar(v.desde.cx, v.hasta.cx, e), cy: mezclar(v.desde.cy, v.hasta.cy, e),
      };
      // El país anterior se apaga, cambia la máscara y el nuevo se enciende al llegar
      const apaga = QUIETO ? 1 : limitar((ahora - v.inicio) / 420, 0, 1);
      if (!v.cambiada) {
        u.revelar.value = v.luz0 * (1 - apaga);
        u.regMezclaDia.value *= 1 - apaga; u.regMezclaNoche.value *= 1 - apaga;
        if (apaga >= 1) { v.cambiada = true; this.soltarRegiones(this.pedido); this.iluminable = false; if (this.elegido) this.pintarMascara(this.elegido); }
      }
      if (!v.corto) u.anochecer.value = mezclar(v.noche0, this.elegido ? 1 : 0, suave(0.1, 0.75, t));
      if (t >= 1 && v.cambiada) {
        this.vuelo = null;
        this.llegada = ahora;
        if (this.elegido && !v.corto) this.usarRegion(this.pedido);
        v.listo();
      } else if (v.cambiada && !v.corto && this.iluminable && t > 0.72) u.revelar.value = suave(0, 1, (t - 0.72) / 0.28) * 0.35;
    }
    if (this.elegido && (!v || v.corto)) {
      if (u.revelar.value < 1 && this.iluminable) u.revelar.value = QUIETO ? 1 : Math.min(1, u.revelar.value + paso * 0.62);
      if (this.region) {
        const t = QUIETO ? 1 : suave(0, 900, ahora - this.region.desde);
        if (this.region.dia) u.regMezclaDia.value = t;
        if (this.region.noche) u.regMezclaNoche.value = t;
      }
      if (!QUIETO && !this.libre && !v) desvio = Math.sin((ahora - this.llegada) / 5200) * 0.11 * suave(0, 2500, ahora - this.llegada);
    } else if (!v && !this.elegido && !QUIETO && !this.arrastre && !this.libre) this.vista.lon += paso * 3.4;

    this.fronteras.material.opacity = 0.05 + 0.27 * u.anochecer.value;
    this.colocar(this.vista, desvio);
    if (this.centroPais) u.centro.value.copy(this.centroPais).applyMatrix4(this.grupo.matrixWorld).normalize();
    this.r.render(this.escena, this.camara);
    this.alCuadro(!!v && !v.corto);
  }

  // En computadoras lentas baja la nitidez para que siga fluido
  vigilarRitmo(ms) {
    if (document.hidden || ms > 500 || performance.now() - this.nace < 3000) return;
    this.media = this.media ? this.media * 0.97 + ms * 0.03 : ms;
    // Si bajar la nitidez no sirvió, el límite no es el dibujo: se devuelve y no se insiste
    if (this.antes && performance.now() - this.bajo > 3500) {
      if (this.media > this.antes.media * 0.85) { this.densidad = this.antes.densidad; this.media = 0; this.sinRemedio = true; this.ajustar(); }
      this.antes = null;
      return;
    }
    if (!this.sinRemedio && !this.antes && this.media > 30 && this.densidad > 0.8 && performance.now() - (this.bajo || 0) > 4000) {
      this.bajo = performance.now();
      this.antes = { media: this.media, densidad: this.densidad };
      this.densidad = Math.max(0.75, this.densidad - 0.25);
      this.media = 0;
      this.ajustar();
    }
  }

  // ---------- RATÓN Y DEDOS ----------
  manejarPuntero() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (this.vuelo) return;
      this.arrastre = { x: e.clientX, y: e.clientY, total: 0 };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      const a = this.arrastre;
      if (!a || this.vuelo) return;
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      a.total += Math.abs(dx) + Math.abs(dy);
      if (a.total < 5) return;
      this.libre = true;
      const g = (2 * Math.tan((FOV / 2) * RAD) * Math.min(this.vista.d, 2.4)) / c.clientHeight / RAD;
      this.vista.lon -= (dx * g) / Math.max(0.3, Math.cos(this.vista.lat * RAD));
      this.vista.lat = limitar(this.vista.lat + dy * g, -85, 85);
      Object.assign(a, { x: e.clientX, y: e.clientY });
    });
    const soltar = (e) => {
      const a = this.arrastre;
      this.arrastre = null;
      if (a && a.total < 5 && e.type === 'pointerup') { const iso = this.paisEn(e.clientX, e.clientY); if (iso) this.alElegir(iso); }
      else if (!this.elegido) this.libre = false;
    };
    c.addEventListener('pointerup', soltar);
    c.addEventListener('pointercancel', soltar);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.vuelo) return;
      this.vista.d = limitar(this.vista.d * Math.exp(e.deltaY * 0.0012), 0.08, 4.5);
      if (this.elegido) this.libre = true;
    }, { passive: false });
  }

  paisEn(x, y) {
    const c = this.canvas.getBoundingClientRect(), rayo = new THREE.Raycaster();
    rayo.setFromCamera(new THREE.Vector2(((x - c.left) / c.width) * 2 - 1, 1 - ((y - c.top) / c.height) * 2), this.camara);
    const p = rayo.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3());
    if (!p) return null;
    p.applyMatrix4(this.grupo.matrixWorld.clone().invert());
    const lon = Math.atan2(p.x, p.z) / RAD * 100, lat = Math.asin(limitar(p.y, -1, 1)) / RAD * 100;
    for (const t of this.paises.values()) {
      let dentro = false;
      for (const a of t.anillos) for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
        if ((a[i + 1] > lat) !== (a[j + 1] > lat) && lon < ((a[j] - a[i]) * (lat - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) dentro = !dentro;
      }
      if (dentro) return t.iso;
    }
    return null;
  }
}
