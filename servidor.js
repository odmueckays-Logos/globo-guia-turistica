// Servidor local del globo. No necesita instalar nada: node servidor.js
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(RAIZ, 'web');
const PUERTO = Number(process.env.PORT) || 5190;
export const CONTINENTES = ['America', 'Europa', 'Africa', 'Asia', 'Oceania'];

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
};

export function validarAngulos(datos) {
  if (!datos || typeof datos !== 'object') return null;
  const limpio = {};
  for (const c of CONTINENTES) {
    const g = datos[c];
    if (typeof g !== 'number' || !Number.isFinite(g) || g < -360 || g > 360) return null;
    limpio[c] = g;
  }
  return limpio;
}

// ---------- IMÁGENES DE LA NASA ----------
// Se piden una sola vez y quedan guardadas en cache/, así después funcionan sin internet
const CAPAS = { dia: 'BlueMarble_ShadedRelief_Bathymetry', noche: 'VIIRS_CityLights_2012' };
const enCamino = new Map();
export const CACHE = path.join(RAIZ, 'cache');

export function leerPedido(params) {
  const capa = params.get('capa'), caja = (params.get('caja') || '').split(',').map(Number);
  const w = Number(params.get('w')), h = Number(params.get('h'));
  const [x0, y0, x1, y1] = caja;
  const bien = Object.hasOwn(CAPAS, capa) && caja.length === 4 && caja.every(Number.isFinite)
    && x0 >= -180 && x1 <= 180 && y0 >= -90 && y1 <= 90 && x1 > x0 && y1 > y0
    && [w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 2048);
  return bien ? { capa, caja: caja.map((n) => n.toFixed(2)), w, h } : null;
}

export async function satelite({ capa, caja, w, h }, carpeta) {
  const archivo = path.join(carpeta, `${capa}_${caja.join('_')}_${w}x${h}.jpg`);
  try { return await readFile(archivo); } catch { /* todavía no está guardada */ }
  if (!enCamino.has(archivo)) {
    enCamino.set(archivo, (async () => {
      const r = await fetch('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?' + new URLSearchParams({
        SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', SRS: 'EPSG:4326', STYLES: '', FORMAT: 'image/jpeg',
        LAYERS: CAPAS[capa], BBOX: caja.join(','), WIDTH: w, HEIGHT: h,
      }), { signal: AbortSignal.timeout(20000) });
      if (!r.ok || !r.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error(`NASA respondió ${r.status}`);
      const datos = Buffer.from(await r.arrayBuffer());
      await mkdir(carpeta, { recursive: true });
      await writeFile(archivo + '.tmp', datos);
      await rename(archivo + '.tmp', archivo);
      return datos;
    })().finally(() => enCamino.delete(archivo)));
  }
  return enCamino.get(archivo);
}

export function crearServidor(archivoAngulos = path.join(RAIZ, 'angulos.json'), carpetaCache = CACHE) {
  return http.createServer(async (req, res) => {
    const responder = (codigo, cuerpo, tipo = 'text/plain; charset=utf-8') => {
      res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
      res.end(cuerpo);
    };
    try {
      const url = new URL(req.url, 'http://localhost'), ruta = decodeURIComponent(url.pathname);
      if (ruta === '/satelite') {
        const pedido = leerPedido(url.searchParams);
        if (!pedido) return responder(400, 'Pedido de imagen inválido');
        try { return responder(200, await satelite(pedido, carpetaCache), TIPOS['.jpg']); }
        catch (e) { return responder(502, `Sin imagen: ${e.message}`); }
      }
      if (ruta === '/angulos') {
        if (req.method === 'GET') return responder(200, await readFile(archivoAngulos), TIPOS['.json']);
        if (req.method !== 'PUT') return responder(405, 'Método no permitido');
        let texto = '';
        for await (const parte of req) {
          texto += parte;
          if (texto.length > 2000) return responder(413, 'Demasiado grande');
        }
        let limpio = null;
        try { limpio = validarAngulos(JSON.parse(texto)); } catch { /* queda en null */ }
        if (!limpio) return responder(400, 'Cada ángulo debe ser un número entre -360 y 360');
        await writeFile(archivoAngulos, JSON.stringify(limpio, null, 2) + '\n');
        return responder(200, JSON.stringify(limpio), TIPOS['.json']);
      }
      const archivo = path.join(WEB, ruta === '/' ? 'index.html' : ruta);
      if (!archivo.startsWith(WEB + path.sep)) return responder(403, 'Prohibido');
      responder(200, await readFile(archivo), TIPOS[path.extname(archivo)] || 'application/octet-stream');
    } catch (e) {
      if (['ENOENT', 'EISDIR'].includes(e.code)) return responder(404, 'No existe');
      console.error(e);
      responder(500, 'Error del servidor');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const direccion = `http://localhost:${PUERTO}/?presentar`;
  const abrir = () => {
    if (process.argv.includes('--abrir')) spawn('cmd', ['/c', 'start', '', 'msedge', `--app=${direccion}`, '--start-fullscreen'], { stdio: 'ignore', detached: true }).unref();
  };
  const servidor = crearServidor();
  servidor.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && process.argv.includes('--abrir')) { abrir(); return; }   // ya estaba encendido: solo abre la ventana
    console.error(e.code === 'EADDRINUSE'
      ? `El puerto ${PUERTO} ya está en uso. Seguramente el globo ya está abierto: http://localhost:${PUERTO}`
      : e.message);
    process.exit(1);
  });
  servidor.listen(PUERTO, '127.0.0.1', () => {
    abrir();
    console.log(`Globo listo en http://localhost:${PUERTO}\nDeja esta ventana abierta mientras lo usas.`);
  });
}
