#!/usr/bin/env python3
"""Site Eloy en Astro (Netlify) : prépare les fichiers servis par le site.

1. Lance tools/build.py (même source que le site Webflow : src/eloy.html, articles, questionnaires…).
2. Copie dist/ dans astro/public/assets/ (feuille de style, images, PDF, guides, questionnaires).
3. Écrit astro/public/assets/eloy.js : le même script que dist/eloy.js, adapté à un site hors Webflow
   (envoi des demandes sans jQuery Webflow, pas de lecture du CMS Webflow, liens jsDelivr → fichiers du site).
4. robots.txt, llms.txt, favicon.ico.

Usage : python3 astro/scripts/prepare.py   (depuis la racine du dépôt ou n'importe où)
Garde-fou : chaque remplacement est vérifié ; si tools/runtime.js change de forme, la construction s'arrête.
"""
import os, re, shutil, subprocess, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
ASTRO = os.path.dirname(HERE)
ROOT = os.path.dirname(ASTRO)
DIST = os.path.join(ROOT, 'dist')
PUB = os.path.join(ASTRO, 'public')
ASSETS = os.path.join(PUB, 'assets')
WF_SITE = '6ac7ee656efb4461b521d118'   # site Webflow « Eloy V2 » : le service de formulaires Webflow envoie toujours les mails de demande

if os.environ.get('ELOY_SKIP_BUILD') != '1':
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build.py'), os.path.join(ROOT, 'src', 'eloy.html')], cwd=ROOT)
    if r.returncode:
        sys.exit('tools/build.py a échoué')

if os.path.isdir(ASSETS):
    shutil.rmtree(ASSETS)
os.makedirs(ASSETS)
for name in ('eloy.css', 'q.json'):
    shutil.copy2(os.path.join(DIST, name), os.path.join(ASSETS, name))
for d in ('img', 'docs', 'g'):
    shutil.copytree(os.path.join(DIST, d), os.path.join(ASSETS, d))

js = open(os.path.join(DIST, 'eloy.js'), encoding='utf-8').read()


def rep(code, old, new, n=1):
    c = code.count(old)
    assert c == n, ('remplacement introuvable', old[:80], c)
    return code.replace(old, new)


# A. Envoi des demandes (08/12/2026) : script Google du cabinet (même mail, même relais), copie de secours Netlify Forms,
#    et service de formulaires Webflow seulement si le script ne répond pas (tant que Webflow existe).
a = js.index('  function sendWebflow(kind, body) {')
b = js.index('  var DEBUG = ', a)
SEND = r'''  function sendWebflow(kind, body) {
    var F = { Nom: "", Telephone: "", Email: "", Message: "", Consentement: "true" }, lines = [], prenom = "";
    flat(kind, body).forEach(function (p) {
      var k = p[0], v = p[1];
      if (k === "Nom" && !F.Nom) F.Nom = v;
      else if (k === "Prénom") prenom = v;
      else if (k === "Téléphone" && !F.Telephone) F.Telephone = v;
      else if (k === "Email" && !F.Email) F.Email = v;
      else lines.push(k + " : " + v);
    });
    if (prenom && F.Nom.indexOf(prenom) < 0) F.Nom = F.Nom.toUpperCase() + " " + prenom;
    F.Message = lines.join("\n");
    var rec = { at: new Date().toISOString(), kind: kind, mode: "eloy-static" };
    (W.ELOY_LEAD_DEBUG = W.ELOY_LEAD_DEBUG || []).push(rec);
    /* 1. Script Google du cabinet (relais) : il envoie à eloy.assurances le mail « Nouvelle demande site Eloy – … »
          puis le traite comme avant (feuille, mail au client, avis, Assurevo). Depuis le 08/12/2026. */
    var gs = (CFG.rachat ? nativeFetch.call(W, CFG.rachat, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ a: "demande", form: FW.name, page: location.href, f: F }) })
      .then(function (r) { rec.script = r.status; return r.json(); })
      .then(function (j) { rec.scriptRep = j; return !!(j && j.ok); })
      : Promise.resolve(false))
      .catch(function (e) { rec.scriptErr = String(e); return false; });
    /* 2. Copie de secours dans Netlify Forms (formulaire « demandes ») */
    var n = new URLSearchParams();
    n.append("form-name", "demandes"); n.append("type", kind);
    Object.keys(F).forEach(function (k) { n.append(k, F[k]); });
    n.append("Page", location.href);
    var nf = nativeFetch.call(W, "/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: n.toString() })
      .then(function (r) { rec.netlify = r.status; return r.ok; }).catch(function (e) { rec.netlifyErr = String(e); return false; });
    /* 3. Si le script Google ne répond pas : service de formulaires Webflow (tant que l'abonnement Webflow existe) */
    function webflow() {
      var p = new URLSearchParams();
      p.append("name", FW.name); p.append("pageId", FW.pageId); p.append("elementId", FW.elementId);
      p.append("source", location.href); p.append("test", "false"); p.append("dolphin", "false");
      Object.keys(F).forEach(function (k) { p.append("fields[" + k + "]", F[k]); });
      return nativeFetch.call(W, "https://webflow.com/api/v1/form/" + WF_SITE, { method: "POST", body: p })
        .then(function (r) { rec.webflow = r.status; return r.ok; })
        .catch(function (e) { rec.webflowErr = String(e); return "inconnu"; });
    }
    return gs.then(function (ok) {
      if (ok) {
        /* Traitement immédiat par le relais (sinon au prochain passage, toutes les 5 minutes) */
        try { nativeFetch.call(W, CFG.rachat, { mode: "no-cors" }); } catch (e) {}
        return true;
      }
      return Promise.all([webflow(), nf]).then(function (res) { return res[0] === true || (res[0] === "inconnu" && res[1] === true); });
    }).then(function (ok) {
      return nf.then(function () {
        rec.ok = ok;
        try { console.log("[Eloy] envoi demande", rec); } catch (e) {}
        if (!ok || DEBUG) diag(rec);
        return ok;
      });
    });
  }
'''
js = js[:a] + SEND + js[b:]
js = rep(js, '  var FW = CFG.form;\n', '  var FW = CFG.form, WF_SITE = "%s";\n' % WF_SITE)
# Le formulaire caché Webflow (jQuery) n'existe plus hors Webflow
a = js.index('  D.body.insertAdjacentHTML("beforeend",\n    \'<div class="w-form" id="eloy-wf"')
b = js.index('  var LBL = ', a)
js = js[:a] + js[b:]
# nativeFetch est défini plus bas dans le script : on le déclare avant
js = rep(js, '  var nativeFetch = W.__eloyFetch = W.fetch;\n', '  nativeFetch = W.__eloyFetch = W.fetch;\n')
js = rep(js, '  var queue = Promise.resolve();\n', '  var queue = Promise.resolve(), nativeFetch = W.fetch;\n')
# Diagnostic visible aussi sur l'adresse de test Netlify
js = rep(js, r'if (!DEBUG && !/\.webflow\.io$|^127\.0\.0\.1$|^localhost$/.test(location.hostname)) return;',
         r'if (!DEBUG && !/\.webflow\.io$|\.netlify\.app$|^127\.0\.0\.1$|^localhost$/.test(location.hostname)) return;')

# B. Pas de lecture du CMS Webflow hors Webflow (les pages Netlify n'ont pas de champs #cms-…)
js = rep(js, '  function fetchSync(tok) {\n', '  function fetchSync(tok) {\n    return;\n')

# C. La page arrive déjà écrite (HTML statique) : le script la reconstruit à l'identique ;
#    on garde la position de défilement si le visiteur a déjà fait défiler la page.
js = rep(js, '  /* 6. Contenu du site Eloy, puis ses scripts, dans l\'ordre d\'origine */\n',
         '  /* 6. Contenu du site Eloy, puis ses scripts, dans l\'ordre d\'origine */\n  var SY = W.scrollY || 0;\n')
js = rep(js, '  /* 7. Afficher */\n', '  /* 7. Afficher */\n  if (SY > 0 && !location.hash) W.scrollTo(0, SY);\n')

# C bis. Mentions légales : l'hébergeur devient Netlify (adresse : contrat Netlify, www.netlify.com/pdf/enterprise-master-subscription-agreement.pdf)
js = rep(js, 'Webflow, Inc., 398 11th Street, 2nd Floor, San Francisco, CA 94103', 'Netlify, Inc., 101 2nd Street, Suite 575, San Francisco, CA 94105', 2)

# D. Liens jsDelivr épinglés → fichiers servis par le site (s'ils existent encore dans dist/)
JD = re.compile(r'https://cdn\.jsdelivr\.net/gh/Badi972/eloy-site@[0-9a-f]{7,40}/dist/([A-Za-z0-9_./\-]+)')
kept = set()
def jd(m):
    f = m.group(1)
    if os.path.isfile(os.path.join(DIST, f)):
        return '/assets/' + f
    kept.add(f)
    return m.group(0)
js = JD.sub(jd, js)
if kept:
    print('liens jsDelivr conservés (fichier absent de dist/) :', sorted(kept))

# Garde-fou : syntaxe JavaScript
tmp = os.path.join(ASSETS, 'eloy.js')
open(tmp, 'w', encoding='utf-8').write(js)
r = subprocess.run(['node', '--check', tmp], capture_output=True, text=True)
if r.returncode:
    sys.exit('ERREUR DE SYNTAXE dans assets/eloy.js :\n' + r.stderr[:1500])
assert 'jQuery' not in js.split('function sendWebflow')[1].split('var DEBUG')[0]

# E. Fichiers de la racine
shutil.copy2(os.path.join(ROOT, 'tools', 'llms.txt'), os.path.join(PUB, 'llms.txt'))
print('assets prêts :', len(js), 'car. de script')
