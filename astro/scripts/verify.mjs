// Vérifications du site construit (astro/dist), servi comme sur Netlify (adresses sans .html, _redirects).
// 1. Sans script : chaque page contient son texte, son titre, sa description, son adresse canonique, ses données structurées.
// 2. Avec script : aucune erreur, la page reconstruite a le même texte, pas de doublon dans l'en-tête, navigation interne.
// 3. Captures 390 px et 1280 px de quelques pages (astro/.verify/).
// Usage : node scripts/verify.mjs [--shots] [adresse…]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASTRO = path.dirname(HERE);
const OUT = path.join(ASTRO, 'dist');
const SHOTS = path.join(ASTRO, '.verify');
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const args = process.argv.slice(2);
const shots = args.includes('--shots');
const only = args.filter(a => a.startsWith('/'));

const red = new Map(fs.readFileSync(path.join(OUT, '_redirects'), 'utf8').trim().split('\n').map(l => l.split(' ')));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
function fileFor(u) {
  const c = [path.join(OUT, u), path.join(OUT, u + '.html'), path.join(OUT, u, 'index.html')];
  return c.find(f => f.startsWith(OUT) && fs.existsSync(f) && fs.statSync(f).isFile());
}
const posts = [];
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.method === 'POST') { let b = ''; req.on('data', d => b += d); req.on('end', () => { posts.push([u, b]); res.writeHead(200); res.end('ok'); }); return; }
  if (red.has(u)) { res.writeHead(301, { Location: red.get(u) }); return res.end(); }
  const f = fileFor(u === '/' ? '/index.html' : u);
  if (!f) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(fs.readFileSync(path.join(OUT, '404.html'))); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const sitemap = fs.readFileSync(path.join(OUT, 'sitemap.xml'), 'utf8');
let paths = [...sitemap.matchAll(/<loc>https:\/\/www\.eloy-assurances-patrimoine\.fr([^<]*)<\/loc>/g)].map(m => m[1] || '/');
paths.push('/espace-client');
if (only.length) paths = only;

const problems = [];
const ok = (cond, p, msg) => { if (!cond) problems.push(`${p} : ${msg}`); };
const strip = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();

// 1. HTML brut (ce que lisent les robots des IA)
const titles = new Map();
for (const p of paths) {
  const f = fileFor(p === '/' ? '/index.html' : p);
  ok(f, p, 'fichier absent');
  if (!f) continue;
  const h = fs.readFileSync(f, 'utf8');
  const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  ok(t && t !== 'Eloy', p, 'titre manquant');
  titles.set(t, [...(titles.get(t) || []), p]);
  ok(/<meta name="description" content="[^"]{50,}"/.test(h), p, 'description manquante ou courte');
  const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  ok(canon === 'https://www.eloy-assurances-patrimoine.fr' + (p === '/' ? '/' : p), p, 'canonical ' + canon);
  ok((h.match(/<link rel="canonical"/g) || []).length === 1, p, 'canonical en double');
  for (const m of h.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { problems.push(`${p} : JSON-LD invalide`); }
  }
  ok(/id="ld-site"/.test(h), p, 'JSON-LD du cabinet absent');
  const words = strip(h.slice(h.indexOf('<body'))).split(' ').length;
  ok(words > 400, p, `peu de texte dans le HTML (${words} mots)`);
  ok(!/127\.0\.0\.1|localhost/.test(h), p, 'adresse locale dans le HTML');
  ok(!/cdn\.jsdelivr\.net\/gh\/Badi972\/eloy-site/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), p, 'lien jsDelivr dans le contenu');
}
for (const [t, ps] of titles) if (ps.length > 1 && !(ps.length === 2 && (ps.includes('/contact') || ps.includes('/assurances')))) problems.push(`titre en double « ${t} » : ${ps.join(', ')}`);

// 2. Dans le navigateur
const browser = await chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' });
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
const N = 6; let i = 0;
const broken = new Set();
async function worker() {
  const page = await ctx.newPage();
  let cur = ''; const errs = [];
  page.on('pageerror', e => errs.push([cur, String(e)]));
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(ORIGIN)) broken.add(r.url().replace(ORIGIN, '') + ' (' + r.status() + ') sur ' + cur); });
  while (i < paths.length) {
    const p = paths[i++]; cur = p;
    const f = fileFor(p === '/' ? '/index.html' : p); if (!f) continue;
    const staticText = strip(fs.readFileSync(f, 'utf8').split('<body>')[1] || '');
    await page.goto(ORIGIN + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      text: [...document.body.querySelectorAll('*')].filter(e => !e.closest('[hidden],script,style,#ckb')).length,
      inner: (() => { const w = document.createTreeWalker(document.body, 4); let x, t = ''; const vis = new Map();
        const ok = e => { if (!e || e === document.body) return true; if (vis.has(e)) return vis.get(e);
          const v = !e.hidden && !/^(SCRIPT|STYLE)$/.test(e.tagName) && ok(e.parentElement); vis.set(e, v); return v; };
        while ((x = w.nextNode())) if (ok(x.parentElement)) t += x.nodeValue + ' '; return t; })(),
      title: document.title,
      lds: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.id),
      canon: document.querySelectorAll('link[rel=canonical]').length,
      descs: document.querySelectorAll('meta[name=description]').length,
      mains: [...document.querySelectorAll('main#accueil, main#page, main#guides, main#top')].length,
      dir: !!document.querySelector('footer #eloy-dir'),
      url: location.pathname,
    }));
    ok(r.canon === 1 && r.descs === 1, p, `en-tête : ${r.canon} canonical, ${r.descs} descriptions`);
    ok(new Set(r.lds).size === r.lds.length, p, 'données structurées en double ' + r.lds.join(','));
    ok(r.mains === 4, p, `vues en double ou absentes (${r.mains})`);
    ok(r.dir, p, 'lien annuaire absent du pied de page');
    // Le texte écrit dans le HTML doit se retrouver dans la page affichée (échantillon de phrases)
    const sample = staticText.split(/(?<=[.!?])\s/).filter(s => s.length > 60 && s.length < 200);
    const step = Math.max(1, Math.floor(sample.length / 12));
    const norm = s => s.replace(/[\s\u00a0\u202f]+/g, '').toLowerCase();
    const inner = norm(r.inner);
    const miss = sample.filter((s, k) => k % step === 0).filter(s => !inner.includes(norm(s)));
    ok(miss.length === 0, p, 'phrases du HTML absentes après chargement : ' + miss.slice(0, 2).join(' | '));
    if (p !== '/contact') ok(r.url === p, p, 'adresse changée en ' + r.url);
  }
  for (const [p, e] of errs) problems.push(`${p} : erreur JS ${e}`);
  await page.close();
}
await Promise.all(Array.from({ length: N }, worker));
for (const b of broken) problems.push('ressource introuvable : ' + b);

// Redirections et navigation interne
{
  const page = await ctx.newPage();
  const r = await page.goto(ORIGIN + '/qui-sommes-nous');
  ok(page.url().endsWith('/a-propos'), '/qui-sommes-nous', 'redirection');
  await page.goto(ORIGIN + '/', { waitUntil: 'networkidle' });
  const link = await page.$('a[href="#decennale"], a[href="/solutions/rc-decennale"]');
  if (link) {
    await page.evaluate(() => document.querySelector('a[href="#decennale"], a[href="/solutions/rc-decennale"]').click());
    await page.waitForTimeout(400);
    ok(page.url().endsWith('/solutions/rc-decennale'), 'navigation', 'clic vers RC décennale → ' + page.url());
    ok(/décennale/i.test(await page.title()), 'navigation', 'titre après clic : ' + await page.title());
  } else problems.push('navigation : lien RC décennale introuvable sur l\'accueil');
  await page.close();
}

// 3. Captures
if (shots) {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'fr-FR' });
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const page = await c.newPage();
    for (const p of ['/', '/credits/rachat', '/solutions/rc-decennale', '/nos-guides', '/guides/courtier-assurance-credit-martinique', '/assurances/particuliers', '/financement-pro']) {
      await page.goto(ORIGIN + p, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, `${w}${p.replace(/\//g, '_') || '_'}.png`), fullPage: false });
    }
    await c.close();
  }
}
await browser.close();
server.close();
console.log(`pages vérifiées : ${paths.length} ; demandes envoyées pendant le test : ${posts.length}`);
if (problems.length) { console.log('PROBLÈMES (' + problems.length + ') :\n- ' + problems.slice(0, 80).join('\n- ')); process.exit(1); }
console.log('OK : aucun problème');
