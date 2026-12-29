// Prepara las imágenes de la tablet.   Uso: node tableta/horno/hornear.js [EC,JP,...]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearServidor } from '../../servidor.js';
import { paises } from '../../pruebas/util.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), SALIDA = path.join(AQUI, '..', 'horneado');
mkdirSync(SALIDA, { recursive: true });
// Lugares que no se ven en el encuadre de su país, como Galápagos: necesitan uno propio
const mapa = JSON.parse(readFileSync(path.join(AQUI, '../../web/datos/mapa.json'), 'utf8')), indice = JSON.parse(readFileSync(path.join(AQUI, '../externo/fotos/indice.json'), 'utf8'));
const lejanos = paises.flatMap((p) => {
  const [x0, y0, x1, y1] = mapa.find((m) => m.iso === p.iso).caja, cos = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const aire = Math.max(1, Math.max((x1 - x0) * cos, y1 - y0) * 0.12);
  return indice[p.iso].flatMap((l, i) => {
    if (!l.coord) return [];
    let [lon, lat] = l.coord;
    if (lon < x0 - 180) lon += 360; else if (lon > x1 + 180) lon -= 360;
    return lon < x0 - aire / cos || lon > x1 + aire / cos || lat < y0 - aire || lat > y1 + aire ? [{ iso: p.iso, i, lon, lat, nombre: p.lugares[i].nombre }] : [];
  });
});
console.log(`Lugares lejanos: ${lejanos.map((l) => `${l.iso} ${l.nombre}`).join(', ')}`);
const web = crearServidor(), perfil = mkdtempSync(path.join(os.tmpdir(), 'horno-'));
const cuerpo = async (req) => { const p = []; for await (const c of req) p.push(c); return Buffer.concat(p); };
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let edge, n = 0;

const s = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/horno/')) {
    const f = path.basename(url.pathname);
    res.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8');
    return res.end(readFileSync(path.join(AQUI, f)));
  }
  if (url.pathname === '/codigos') return res.end(JSON.stringify(paises.map((p) => p.iso)));
  if (url.pathname === '/lejanos') return res.end(JSON.stringify(lejanos));
  if (url.pathname === '/guardar') {
    const nombre = url.searchParams.get('nombre');
    if (!/^[A-Za-z]+(_\d)?(_[nd])?\.jpg$/.test(nombre)) { res.statusCode = 400; return res.end('Nombre inválido'); }
    writeFileSync(path.join(SALIDA, nombre), await cuerpo(req));
    if (++n % 50 === 0) console.log(`${n} imágenes`);
    return res.end('ok');
  }
  if (url.pathname === '/fin') {
    const { fichas, errores } = JSON.parse(await cuerpo(req));
    res.end('ok');
    writeFileSync(path.join(SALIDA, 'planeta.json'), JSON.stringify(fichas));
    console.log(`Listos ${fichas.length} países.`, errores.join('\n'));
    edge.kill();
    s.close(); s.closeAllConnections();
    setTimeout(() => { try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Edge tarda en soltarlo */ } process.exit(errores.length ? 1 : 0); }, 1500);
    return;
  }
  web.emit('request', req, res);
}).listen(0, '127.0.0.1', () => {
  const iso = process.argv[2] ? `?iso=${process.argv[2]}` : '';
  edge = spawn(EDGE, ['--headless=new', `--user-data-dir=${perfil}`, '--no-first-run', '--remote-debugging-port=0', '--enable-logging=stderr', `http://127.0.0.1:${s.address().port}/horno/horno.html${iso}`]);
  edge.stderr.on('data', (d) => { for (const l of String(d).split('\n')) if (/CONSOLE/.test(l)) console.log(l.trim()); });
});
setTimeout(() => { console.log('Se acabó el tiempo.'); edge?.kill(); process.exit(1); }, 15 * 60000).unref();
