// Fichiers de service ajoutés après « astro build » : redirections 301, sitemap.xml, robots.txt, en-têtes, formulaire Netlify.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASTRO = path.dirname(HERE);
const ROOT = path.dirname(ASTRO);
const OUT = path.join(ASTRO, 'dist');
const PRE = path.join(ASTRO, '.pre');
const DOMAIN = 'https://www.eloy-assurances-patrimoine.fr';
const PROD = process.env.ELOY_PROD === '1';

// 1. Redirections 301 : tools/redirections/redirections-301.csv + anciennes adresses (alias de tools/routes.json)
const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'routes.json'), 'utf8'));
const pages = new Set(fs.readdirSync(PRE).map(f => decodeURIComponent(f.replace(/\.json$/, ''))));
const lines = fs.readFileSync(path.join(ROOT, 'tools', 'redirections', 'redirections-301.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
const red = new Map();
for (const l of lines) {
  const [src, dst] = l.split(',').map(s => s.trim());
  if (src && dst && !pages.has(src)) red.set(src, dst);
}
for (const [src, tok] of Object.entries(routes.alias)) {
  if (pages.has(src) || red.has(src)) continue;
  const dst = routes.tok[tok];
  if (dst) red.set(src, dst);
}
for (const [src, dst] of red) if (!pages.has(dst) && dst !== '/') throw new Error(`redirection vers une page absente : ${src} → ${dst}`);
fs.writeFileSync(path.join(OUT, '_redirects'), [...red].map(([s, d]) => `${s} ${d} 301`).join('\n') + '\n');

// 2. sitemap.xml (toutes les pages, sauf la page d'erreur)
//    sans les doublons (src/lib/doublons.json) ; date de mise à jour (lastmod) pour les articles publiés (tools/articles)
const DOUBLONS = JSON.parse(fs.readFileSync(path.join(ASTRO, 'src', 'lib', 'doublons.json'), 'utf8'));
const lastmod = {};
for (const f of fs.readdirSync(path.join(ROOT, 'tools', 'articles'))) {
  if (!/^\d{4}-\d{2}-\d{2}-.+\.json$/.test(f)) continue;
  const a = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'articles', f), 'utf8'));
  if (a.statut === 'publie' && a.slug) lastmod['/guides/' + a.slug] = a.maj || a.date;
}
const urls = [...pages].filter(p => p !== '/espace-client' && !DOUBLONS[p]).sort()
  .map(p => `  <url><loc>${DOMAIN}${p === '/' ? '/' : p}</loc>${pages.has(p) && lastmod[p] && fs.existsSync(path.join(PRE, encodeURIComponent(p) + '.json')) ? `<lastmod>${lastmod[p]}</lastmod>` : ''}</url>`);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);

// 3. robots.txt : le vrai site s'ouvre à tous ; l'adresse de test Netlify reste hors des moteurs
fs.writeFileSync(path.join(OUT, 'robots.txt'), PROD
  ? `User-agent: *\nAllow: /\n\nSitemap: ${DOMAIN}/sitemap.xml\n`
  : `User-agent: *\nDisallow: /\n`);

// 4. En-têtes : pas d'indexation hors du vrai site ; fichiers du site
fs.writeFileSync(path.join(OUT, '_headers'), (PROD ? '' : '/*\n  X-Robots-Tag: noindex, nofollow\n\n') +
  '/assets/*\n  Cache-Control: public, max-age=0, must-revalidate\n\n/llms.txt\n  Content-Type: text/plain; charset=utf-8\n');

// 5. Formulaire « demandes » déclaré pour Netlify Forms (copie de secours des demandes envoyées par le site)
fs.writeFileSync(path.join(OUT, '__forms.html'), `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Formulaires</title></head><body>
<form name="demandes" data-netlify="true" netlify-honeypot="bot-field" hidden>
<input name="bot-field"><input name="type"><input name="Nom"><input name="Telephone"><input name="Email"><textarea name="Message"></textarea><input name="Consentement"><input name="Page">
</form></body></html>\n`);

// 6. Clé IndexNow (Bing, Yandex…) : prévient les moteurs des pages nouvelles ou modifiées (astro/scripts/indexnow.py)
const INDEXNOW = JSON.parse(fs.readFileSync(path.join(HERE, 'indexnow.json'), 'utf8')).key;
fs.writeFileSync(path.join(OUT, `${INDEXNOW}.txt`), INDEXNOW);

const html = fs.readdirSync(OUT, { recursive: true }).filter(f => String(f).endsWith('.html'));
console.log(`postbuild : ${html.length} fichiers HTML, ${red.size} redirections, ${urls.length} adresses dans le sitemap, ${PROD ? 'INDEXATION OUVERTE' : 'noindex (adresse de test)'}`);
