// Site Eloy en Astro : écrit le HTML de chaque adresse du site, tel que le visiteur le voit.
// Le site Eloy (src/eloy.html → assets/eloy.js) est ouvert dans un vrai navigateur (Chromium), adresse par adresse ;
// la page affichée est enregistrée dans astro/.pre/<adresse>.json, puis Astro en fait une page HTML statique.
// Ainsi Google et les IA lisent tout le texte sans exécuter de script, et le visiteur voit exactement le même site.
//
// Usage : node astro/scripts/prerender.mjs   (après python3 astro/scripts/prepare.py)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASTRO = path.dirname(HERE);
const PUB = path.join(ASTRO, 'public');
const OUT = path.join(ASTRO, '.pre');
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }

// Annuaire (code du pied de page Webflow, lisible sans script) : replacé dans le pied de page Eloy par assets/eloy.js
const DIR = '<p id="eloy-dir">Retrouvez Eloy sur l\'annuaire <a href="https://hoodspot.fr/courtier-assurances/eloy-assurances-credits-patrimoine-91993407500012/" title="Eloy Assurances Crédits Patrimoine" target="_blank">Hoodspot</a>.</p>';
const SHELL = `<!DOCTYPE html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1"><title>Eloy</title><meta name="description" content=""><link rel="stylesheet" href="/assets/eloy.css"></head><body>${DIR}<script src="/assets/eloy.js"></script></body></html>`;

// Adresses : celles du site (routes.json + articles publiés), lues dans la configuration de assets/eloy.js
const js = fs.readFileSync(path.join(PUB, 'assets', 'eloy.js'), 'utf8');
const ci = js.indexOf('var CFG = ') + 'var CFG = '.length;
const CFG = JSON.parse(js.slice(ci, js.indexOf(';\n  var me = document.currentScript;', ci)));
const PATHS = [...new Set([...Object.values(CFG.routes.tok), '/contact'])].sort();
const only = process.argv.slice(2);
const todo = only.length ? PATHS.filter(p => only.includes(p)) : PATHS;

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain', '.gif': 'image/gif', '.xlsx': 'application/octet-stream', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(PUB, u);
  if (u.startsWith('/assets/') && f.startsWith(PUB) && fs.existsSync(f) && fs.statSync(f).isFile()) {
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    return fs.createReadStream(f).pipe(res);
  }
  if (u.startsWith('/assets/')) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(SHELL);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR', timezoneId: 'America/Martinique', serviceWorkers: 'block' });
// Pas de mesure d'audience ni de requête externe pendant la préparation
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const pageErr = {};

async function render(page, p) {
  pageErr[p] = [];
  await page.goto(ORIGIN + p, { waitUntil: 'networkidle' });
  // Guides : texte complet chargé à la demande (assets/g/<guide>.json)
  await page.waitForFunction(() => {
    const E = window.__ELOY; if (!E) return false;
    if (document.getElementById('eloy-boot')) return false;
    try { if (typeof GUIDES !== 'undefined' && GUIDES[E.tok] && !GUIDES[E.tok].__full) return false; } catch (e) {}
    return true;
  }, null, { timeout: 20000 });
  await page.waitForTimeout(150);
  // Éléments non affichés (display:none) à la fois sur ordinateur et sur mobile : retirés du HTML (le script les remet).
  // Les éléments seulement masqués sur une des deux largeurs (barre mobile, menus) restent.
  const mark = (w) => page.evaluate((w) => {
    document.querySelectorAll('body *').forEach(e => {
      if (e.closest('#mega, #mega-fin, #mega-pat, nav, header, head, svg')) return;
      if (getComputedStyle(e).display === 'none') e.setAttribute('data-pre-none', (e.getAttribute('data-pre-none') || '') + w);
    });
  }, w);
  await mark('d');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(80);
  await mark('m');
  await page.setViewportSize({ width: 1280, height: 900 });
  return page.evaluate(({ origin, p }) => {
    const abs = s => s.split(origin).join('');
    const lds = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => ({ id: s.id || '', text: s.textContent }));
    const b = document.body.cloneNode(true);
    // Scripts (le site les remet au chargement), bandeau cookies (dépend du choix du visiteur), diagnostic
    b.querySelectorAll('script, #ckb, #eloy-diag, #eloy-wf').forEach(e => e.remove());
    // Vues masquées : retirées du HTML (le script les remet) ; les menus restent (liens internes)
    b.querySelectorAll('[hidden]').forEach(e => { if (!e.closest('#mega, #mega-fin, #mega-pat, nav, header')) e.remove(); });
    b.querySelectorAll('[data-pre-none="dm"]').forEach(e => e.remove());
    b.querySelectorAll('[data-pre-none]').forEach(e => e.removeAttribute('data-pre-none'));
    document.querySelectorAll('[data-pre-none]').forEach(e => e.removeAttribute('data-pre-none'));
    const md = document.querySelector('meta[name="description"]');
    return {
      path: p,
      url: location.pathname,
      tok: window.__ELOY.tok,
      title: document.title,
      desc: md ? md.getAttribute('content') : '',
      robots: (document.querySelector('meta[name="robots"]') || { content: '' }).content || '',
      lds: lds.map(x => ({ id: x.id, text: abs(x.text) })),
      htmlClass: document.documentElement.className,
      bodyAttrs: [...document.body.attributes].map(a => [a.name, abs(a.value)]),
      body: abs(b.innerHTML),
      text: b.innerText.replace(/\s+/g, ' ').trim().length,
    };
  }, { origin: ORIGIN, p });
}

const N = Number(process.env.PRERENDER_CONCURRENCY || 6);
let i = 0;
async function worker() {
  const page = await ctx.newPage();
  let cur = '';
  page.on('pageerror', e => { (pageErr[cur] = pageErr[cur] || []).push(String(e)); });
  while (i < todo.length) {
    const p = todo[i++]; cur = p;
    try {
      const r = await render(page, p);
      r.errors = pageErr[p] || [];
      if (r.errors.length) errors.push([p, r.errors]);
      fs.writeFileSync(path.join(OUT, encodeURIComponent(p) + '.json'), JSON.stringify(r));
      if (r.url !== p) console.log('adresse changée par le script :', p, '→', r.url);
    } catch (e) {
      errors.push([p, [String(e)]]);
      console.error('ÉCHEC', p, String(e).slice(0, 300));
    }
  }
  await page.close();
}
await Promise.all(Array.from({ length: Math.min(N, todo.length) }, worker));
await browser.close();
server.close();
console.log(`pages écrites : ${fs.readdirSync(OUT).length} / ${todo.length}`);
if (errors.length) {
  console.error('erreurs :', JSON.stringify(errors, null, 1).slice(0, 4000));
  if (errors.some(([, es]) => es.some(x => /ÉCHEC|Timeout|net::/.test(x))) || fs.readdirSync(OUT).length < todo.length) process.exit(1);
}
