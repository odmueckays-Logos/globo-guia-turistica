import { readFileSync } from 'node:fs';
import { leerPaises, CONTINENTES } from '../web/paises.js';
export const paises = Object.keys(CONTINENTES).flatMap((c) =>
  leerPaises(readFileSync(new URL(`../web/datos/${c.toLowerCase()}.txt`, import.meta.url), 'utf8'), c));
