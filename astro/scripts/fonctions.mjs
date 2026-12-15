// Étape 3 : vérification des fonctions du site construit (astro/dist), sans rien envoyer pour de vrai.
// Mesure d'audience (GA4, pixel Meta) après « Tout accepter », événements (file_download / TelechargementPresentation,
// generate_lead / Lead), envoi d'une demande (intercepté), simulateur de rachat, questionnaire en ligne, ?pdf=, recherche des guides.
// Usage : node scripts/fonctions.mjs   (captures dans .verify/fonctions-*.png)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASTRO = path.dirname(HERE);
const OUT = path.join(ASTRO, 'dist');
const SHOTS = path.join(ASTRO, '.verify');
fs.mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain' };
const fileFor = u => [path.join(OUT, u), path.join(OUT, u + '.html'), path.join(OUT, u, 'index.html')].find(f => f.startsWith(OUT) && fs.existsSync(f) && fs.statSync(f).isFile());
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.method === 'POST') { let b = ''; req.on('data', d => b += d); req.on('end', () => { sent.push(['netlify', u, b]); res.writeHead(200); res.end('ok'); }); return; }
  const f = fileFor(u === '/' ? '/index.html' : u);
  if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const sent = [], ext = [];
let scriptKo = false;
await new Promise(r => server.listen(0, '127.0.0.1', r));
const O = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' });
// Requêtes externes : notées, jamais envoyées
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async r => {
  const u = r.request().url();
  ext.push(u);
  if (/script\.google\.com\/macros\//.test(u)) {
    if (r.request().method() === 'POST') { sent.push(['script', u, r.request().postData()]);
      return scriptKo ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }); }
    sent.push(['ping', u, '']); return r.fulfill({ status: 200, body: 'ok' });
  }
  if (/webflow\.com\/api\/v1\/form/.test(u)) { sent.push(['webflow', u, r.request().postData()]); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"msg":"ok","code":200}' }); }
  if (/googletagmanager\.com\/gtag\/js|connect\.facebook\.net/.test(u)) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  return r.abort();
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
const R = [];
const ok = (cond, label, detail = '') => R.push([cond ? 'OK ' : 'NON', label, detail]);
const dl = () => page.evaluate(() => (window.dataLayer || []).map(a => [...a].map(x => typeof x === 'object' && !(x instanceof Date) ? JSON.stringify(x) : String(x)).join(' ')));
const fbq = () => page.evaluate(() => window.fbq && window.fbq.queue ? window.fbq.queue.map(a => [...a].join(' ')) : []);

// A. Mesure d'audience après « Tout accepter »
await page.goto(O + '/', { waitUntil: 'networkidle' });
ok(!ext.some(u => /googletagmanager|facebook/.test(u)), 'Aucune mesure avant le choix du visiteur');
await page.click('[data-ck="accept"]');
await page.waitForTimeout(500);
ok(ext.some(u => u.includes('googletagmanager.com/gtag/js?id=G-W0Z7Q0N8T5')), 'GA4 G-W0Z7Q0N8T5 chargé');
ok(ext.some(u => u.includes('connect.facebook.net') && u.includes('fbevents.js')), 'Pixel Meta chargé');
let q = await fbq();
ok(q.some(x => x.includes('init 1714463425942329')) && q.some(x => x.includes('track PageView')), 'Pixel Meta : init 1714463425942329 + PageView', q.slice(0, 3).join(' | '));
ok((await dl()).some(x => x.includes('config G-W0Z7Q0N8T5')), 'GA4 : config envoyée');

// B. Téléchargement de la présentation
const hasDl = await page.$('a[data-dl="presentation"]');
if (hasDl) {
  await page.evaluate(() => { const a = [...document.querySelectorAll('a[data-dl="presentation"]')][0]; a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); });
  await page.waitForTimeout(200);
  ok((await dl()).some(x => x.startsWith('event file_download')), 'GA4 : file_download au téléchargement de la présentation');
  ok((await fbq()).some(x => x.startsWith('trackCustom TelechargementPresentation')), 'Meta : TelechargementPresentation');
  const href = await page.evaluate(() => document.querySelector('a[data-dl="presentation"]').getAttribute('href'));
  const r = await page.request.get(new URL(href, O).href);
  ok(r.status() === 200, 'Présentation PDF servie par le site', href);
} else ok(false, 'Lien de téléchargement de la présentation introuvable sur l\'accueil');

// C. Demande de devis (interceptée) + événements
await page.goto(O + '/solutions/rc-decennale', { waitUntil: 'networkidle' });
await page.fill('#p-form [name=prenom]', 'Essai');
await page.fill('#p-form [name=nom]', 'AUTOMATIQUE');
await page.fill('#p-form [name=telephone]', '0696 00 00 00');
await page.fill('#p-form [name=profession]', 'Maçon');
await page.selectOption('#p-form [name=territoire]', { label: 'Martinique' });
await page.fill('#p-form [name=email]', 'essai@exemple.fr');
await page.check('#p-form [name=consentement]');
await page.click('#p-form button[type=submit], #p-form .btn[type=submit]');
await page.waitForTimeout(1500);
const gsr = sent.find(s => s[0] === 'script'), nf = sent.find(s => s[0] === 'netlify');
let gj = {}; try { gj = JSON.parse(gsr[2]); } catch (e) {}
ok(gj.a === 'demande' && gj.f && gj.f.Nom === 'AUTOMATIQUE Essai' && gj.f.Email === 'essai@exemple.fr' && gj.f.Telephone === '0696 00 00 00', 'Demande envoyée au script Google du cabinet (Nom, Téléphone, Email)');
ok(gj.f && /Type de demande : RC Décennale/.test(gj.f.Message) && /Profession : Maçon/.test(gj.f.Message) && /Territoire : Martinique/.test(gj.f.Message), 'Message de la demande : type, profession, territoire…');
ok(!sent.some(s => s[0] === 'webflow'), 'Webflow non utilisé quand le script répond');
ok(sent.some(s => s[0] === 'ping'), 'Relais appelé pour un traitement immédiat');
ok(!nf, 'Pas de copie Netlify quand le script répond (un seul mail au cabinet)');
ok((await dl()).some(x => x.startsWith('event generate_lead')), 'GA4 : generate_lead');
ok((await fbq()).some(x => x.startsWith('track Lead')), 'Meta : Lead');
ok(/votre demande est bien reçue/i.test(await page.innerText('body')), 'Message de confirmation affiché');
await page.screenshot({ path: path.join(SHOTS, 'fonctions-demande.png') });
{ // Secours : script Google indisponible -> demande gardée par Netlify Forms (Webflow résilié)
  scriptKo = true; const n0 = sent.length;
  await page.goto(O + '/solutions/responsabilite-civile-pro', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.fill('#p-form [name=prenom]', 'Secours'); await page.fill('#p-form [name=nom]', 'ESSAI');
  await page.fill('#p-form [name=telephone]', '0696 00 00 01'); await page.fill('#p-form [name=profession]', 'Infirmier');
  await page.selectOption('#p-form [name=territoire]', { label: 'Guadeloupe' }); await page.fill('#p-form [name=email]', 'secours@exemple.fr');
  await page.check('#p-form [name=consentement]'); await page.click('#p-form button[type=submit], #p-form .btn[type=submit]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SHOTS, 'fonctions-secours.png') });
  const nf2 = sent.slice(n0).find(s => s[0] === 'netlify');
  ok(nf2 && /Nom=ESSAI\+Secours/.test(nf2[2]) && /Email=secours%40exemple\.fr/.test(nf2[2]), 'Secours : demande gardée par Netlify Forms si le script ne répond pas');
  ok(!sent.slice(n0).some(s => s[0] === 'webflow'), 'Secours : aucun envoi vers Webflow');
  ok(/votre demande est bien reçue/i.test(await page.innerText('body')), 'Secours : message de confirmation affiché');
  scriptKo = false;
}

// D. Simulateur de rachat de crédits
await page.goto(O + '/credits/rachat#rsim', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
const simOk = await page.evaluate(() => !!document.querySelector('#rsim #simAdd') && !document.querySelector('#rsim').closest('[hidden]'));
ok(simOk, 'Simulateur affiché sur /credits/rachat');
await page.click('#simAdd');
await page.waitForTimeout(200);
const menu = await page.$$eval('#simAddMenu button, #simAddMenu [role=menuitem], #simAddMenu a', b => b.map(x => x.textContent.trim()).filter(Boolean));
ok(menu.length > 0, 'Ajout d\'un crédit : menu des types', menu.slice(0, 4).join(', '));
if (menu.length) {
  await page.click('#simAddMenu button >> nth=0');
  await page.waitForTimeout(200);
  const nums = await page.$$('#simCredits input[type=number], #simCredits input[inputmode]');
  for (const [k, n] of nums.entries()) await n.fill(k % 2 ? '350' : '15000');
  await page.fill('#incomeInput', '2800');
  await page.click('#simSubmit');
  await page.waitForTimeout(600);
  const txt = (await page.innerText('#rsim')).replace(/\s+/g, ' ');
  ok(/€/.test(txt) && /mensualit/i.test(txt), 'Simulation calculée (mensualité affichée)', txt.match(/.{0,80}mensualit.{0,80}/i)?.[0] || '');
  await page.screenshot({ path: path.join(SHOTS, 'fonctions-simulateur.png') });
}

// E. Questionnaire en ligne
const qResp = page.waitForResponse(r => r.url().endsWith('/assets/q.json'), { timeout: 8000 }).catch(() => null);
await page.goto(O + '/?questionnaire=habitation', { waitUntil: 'networkidle' });
const qr = await qResp;
await page.waitForTimeout(600);
const qtxt = await page.evaluate(() => document.body.innerText.slice(0, 600));
ok(qr && qr.status() === 200, 'Questionnaires chargés (/assets/q.json)');
ok(/questionnaire/i.test(qtxt) && /Assurance habitation/.test(qtxt) && /Date de naissance/.test(qtxt), 'Questionnaire habitation ouvert', qtxt.replace(/\s+/g, ' ').slice(0, 120));
await page.screenshot({ path: path.join(SHOTS, 'fonctions-questionnaire.png') });

// F. ?pdf=presentation
const pdfReqs = [];
page.on('request', r => { if (/\.pdf/.test(r.url())) pdfReqs.push(r.url()); });
const popupP = page.context().waitForEvent('page', { timeout: 3000 }).catch(() => null);
await page.goto(O + '/?pdf=presentation', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const popup = await popupP;
const pdfTxt = await page.evaluate(() => [...document.querySelectorAll('a[href$=".pdf"], iframe, embed, object')].filter(e => e.offsetParent).map(e => e.getAttribute('href') || e.getAttribute('src') || e.getAttribute('data')).slice(0, 3));
ok(pdfReqs.length || popup || pdfTxt.length, '?pdf=presentation : brochure proposée', [...pdfReqs, ...(popup ? [popup.url()] : []), ...pdfTxt].join(' ').slice(0, 160));
await page.screenshot({ path: path.join(SHOTS, 'fonctions-pdf.png') });

// G. (Le site actuel n'a pas de champ de recherche dans les guides : rien à vérifier.)
ok(errs.length === 0, 'Aucune erreur JavaScript pendant les tests', errs.slice(0, 3).join(' | '));
ok(!ext.some(u => /cdn\.jsdelivr\.net/.test(u)), 'Aucun fichier chargé depuis jsDelivr', ext.filter(u => /jsdelivr/.test(u)).slice(0, 2).join(' '));
await browser.close(); server.close();
for (const [s, l, d] of R) console.log(s, l, d ? '— ' + d : '');
console.log('externes :', [...new Set(ext.map(u => new URL(u).host))].join(', '));
process.exit(R.some(r => r[0] === 'NON') ? 1 : 0);
