// Arma la app de la tablet sin Gradle.   Uso: node tableta/armar.js [--instalar]
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { paises } from '../pruebas/util.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), OBRA = path.join(os.tmpdir(), 'globo-tablet-obra');
const SDK = path.join(process.env.LOCALAPPDATA, 'Android/Sdk'), BT = path.join(SDK, 'build-tools/34.0.0'), JAR = path.join(SDK, 'platforms/android-34/android.jar');
const APK = path.join(AQUI, 'GloboGuia.apk'), LLAVE = path.join(os.homedir(), '.android/debug.keystore');
const correr = (p, a, o = {}) => execFileSync(p, a, { stdio: 'inherit', ...o });
const java = (jar, clase, a) => correr('java', ['-Xmx2g', '-cp', path.join(BT, 'lib', jar), clase, ...a]);
const todos = (d, ext) => readdirSync(d, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => path.join(d, f));

rmSync(OBRA, { recursive: true, force: true });
for (const d of ['clases', 'dex', 'paquete/assets']) mkdirSync(path.join(OBRA, d), { recursive: true });

// ---------- VOZ ----------
// El reconocedor solo admite palabras de su vocabulario; las que faltan se escriben como suenan
const SUENA = {
  CF: ['república centro africana', 'centro africana'], GW: ['guinea visa u', 'guinea sao'], KI: ['quién iba a ti', 'iba a ti'],
  SZ: ['es sua ti ni', 'sua ti ni', 'es sua tini'], PW: ['pala os'], RU: ['lucía'],
};
const vocabulario = new Set(readFileSync(path.join(AQUI, 'externo/vocabulario.txt'), 'utf8').split('\n'));
const formas = {};
for (const p of paises) {
  for (const f of [p.nombre, ...p.alias, ...(SUENA[p.iso] || [])]) {
    const w = f.toLowerCase().match(/[\p{L}\p{N}]+/gu);
    if (w.every((x) => vocabulario.has(x))) formas[w.join(' ')] ??= p.iso;
  }
}
const mudos = paises.filter((p) => !Object.values(formas).includes(p.iso));
if (mudos.length) throw new Error('Sin forma de decirlos: ' + mudos.map((p) => p.nombre));
writeFileSync(path.join(OBRA, 'paquete/assets/voz.json'), JSON.stringify({
  formas, angulos: JSON.parse(readFileSync(path.join(AQUI, '../angulos.json'), 'utf8')),
  relleno: ['llévame a', 'quiero ir a', 'muéstrame', 'vamos a', 'busca', 'ir a', 'dime', 'por favor', 'la', 'el', 'los', 'las'],
}));
cpSync(path.join(AQUI, 'externo/modelo'), path.join(OBRA, 'paquete/assets/voz'), { recursive: true });
cpSync(path.join(AQUI, 'app/letras'), path.join(OBRA, 'paquete/assets/letras'), { recursive: true });
cpSync(path.join(AQUI, 'horneado'), path.join(OBRA, 'paquete/assets/planeta'), { recursive: true, filter: (f) => !f.endsWith('.json') });

// ---------- GUÍA ----------
const leer = (f) => JSON.parse(readFileSync(path.join(AQUI, f), 'utf8'));
const encuadres = new Map(leer('horneado/planeta.json').map((f) => [f.iso, f])), indice = leer('externo/fotos/indice.json'), mapa = leer('../web/datos/mapa.json');
const redondo = (a) => a.map((n) => +n.toFixed(4)), corto = (e) => ({ caja: redondo(e.caja), justa: redondo(e.justa), ...(e.amplia && { amplia: redondo(e.amplia) }) });
let sinFoto = 0;
writeFileSync(path.join(OBRA, 'paquete/assets/guia.json'), JSON.stringify(paises.map((p) => {
  const e = encuadres.get(p.iso);
  if (!e) throw new Error(`Falta hornear ${p.nombre}`);
  const { alias, lugares, ...resto } = p;
  return { ...resto, ...corto(e), etiqueta: e.etiqueta, diminuto: e.diminuto, lugares: lugares.map((l, i) => {
    const d = indice[p.iso][i], foto = existsSync(path.join(AQUI, `horneado/fotos/${p.iso}_${i}.jpg`));
    if (!foto) sinFoto++;
    const autor = (d.autor || '').replace(/(https?:\/\/|www\.)\S+/g, '').replace(/[\s,;(]+$/, '').replace(/^(photo|foto|author)( by| de)?:? /i, ''), coord = l.coord || d.coord;
    return { nombre: l.nombre, desc: l.desc, foto, credito: foto ? 'Foto: ' + [autor.length > 42 ? autor.slice(0, 40).trim() + '…' : autor, d.licencia || 'Wikipedia'].filter(Boolean).join(', ') : '',
      ...(coord && { coord }), ...(e.lejos[i] && { lejos: corto(e.lejos[i]) }) };
  }) };
})));
console.log(`Lugares sin foto: ${sinFoto}`);
const trozos = [], entero = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); trozos.push(b); };
entero(paises.length);
for (const p of paises) {
  const { anillos } = mapa.find((m) => m.iso === p.iso);
  trozos.push(Buffer.from(p.iso, 'ascii')); entero(anillos.length);
  for (const a of anillos) { entero(a.length); const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => b.writeInt16BE(v, i * 2)); trozos.push(b); }
}
writeFileSync(path.join(OBRA, 'paquete/assets/mapa.bin'), Buffer.concat(trozos));

// ---------- CÓDIGO ----------
const libs = todos(path.join(AQUI, 'externo/jar'), '.jar');
correr('javac', ['-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options', '-nowarn', '-cp', [JAR, ...libs].join(path.delimiter), '-d', path.join(OBRA, 'clases'), ...todos(path.join(AQUI, 'app/java'), '.java')]);
java('d8.jar', 'com.android.tools.r8.D8', ['--release', '--min-api', '24', '--lib', JAR, '--output', path.join(OBRA, 'dex'), ...todos(path.join(OBRA, 'clases'), '.class'), ...libs]);

// ---------- PAQUETE ----------
const crudo = path.join(OBRA, 'crudo.apk'), recursos = path.join(OBRA, 'res.zip');
correr(path.join(BT, 'aapt2.exe'), ['compile', '--dir', path.join(AQUI, 'app/res'), '-o', recursos]);
correr(path.join(BT, 'aapt2.exe'), ['link', '-o', crudo, '-I', JAR, '--manifest', path.join(AQUI, 'app/AndroidManifest.xml'), recursos]);
cpSync(path.join(OBRA, 'dex/classes.dex'), path.join(OBRA, 'paquete/classes.dex'));
cpSync(path.join(AQUI, 'externo/lib'), path.join(OBRA, 'paquete/lib'), { recursive: true });
// Los archivos entran con jar: en Windows, aapt2 escribe mal las carpetas (\ en vez de /)
correr('jar', ['uf', crudo, '-C', path.join(OBRA, 'paquete'), '.']);
correr(path.join(BT, 'zipalign.exe'), ['-f', '4', crudo, path.join(OBRA, 'alineado.apk')]);
if (!existsSync(LLAVE)) {
  mkdirSync(path.dirname(LLAVE), { recursive: true });
  correr('keytool', ['-genkeypair', '-keystore', LLAVE, '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey', '-keyalg', 'RSA', '-validity', '10000', '-dname', 'CN=Android Debug']);
}
java('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['sign', '--ks', LLAVE, '--ks-pass', 'pass:android', '--v1-signing-enabled', 'true', '--v4-signing-enabled', 'false', '--out', APK, path.join(OBRA, 'alineado.apk')]);
console.log('Lista:', APK);
if (process.argv.includes('--instalar')) correr('adb', ['install', '-r', '-g', APK]);
