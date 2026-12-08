// Pages préparées par scripts/prerender.mjs (une par adresse du site)
import fs from 'node:fs';
import path from 'node:path';

const PRE = path.join(process.cwd(), '.pre');
export const DOMAIN = 'https://www.eloy-assurances-patrimoine.fr';
// Indexation seulement sur le vrai domaine : variable ELOY_PROD=1 dans Netlify, à mettre au moment de la bascule
export const INDEX = process.env.ELOY_PROD === '1';

export function allPages() {
  if (!fs.existsSync(PRE)) throw new Error('Lancer d\'abord scripts/prerender.mjs');
  return fs.readdirSync(PRE).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs.readFileSync(path.join(PRE, f), 'utf8')));
}
export function page(p) {
  return JSON.parse(fs.readFileSync(path.join(PRE, encodeURIComponent(p) + '.json'), 'utf8'));
}
