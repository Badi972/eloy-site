#!/usr/bin/env python3
"""IndexNow : prévient Bing (et les autres moteurs IndexNow) des pages nouvelles ou modifiées après une mise en ligne.

Usage (dans l'action « Site Netlify (Astro) », après la poussée sur netlify-site) :
  python3 astro/scripts/indexnow.py /tmp/diff.txt /tmp/site
diff.txt = sortie de « diff -rq /tmp/actuel /tmp/site ». Attend que Netlify serve la nouvelle version (5 min au plus),
puis envoie la liste (100 adresses au plus ; s'il y en a plus, seulement les nouvelles pages). Ne fait jamais échouer l'action.
"""
import hashlib, json, os, re, sys, time, urllib.request

DOMAIN = 'https://www.eloy-assurances-patrimoine.fr'
HOST = 'www.eloy-assurances-patrimoine.fr'
KEY = json.load(open(os.path.join(os.path.dirname(__file__), 'indexnow.json')))['key']
EXCLUS = {'404.html', '__forms.html'}


def adresse(rel):
    rel = rel.lstrip('/')
    if not rel.endswith('.html') or rel in EXCLUS:
        return None
    rel = rel[:-5]
    if rel == 'index':
        return DOMAIN + '/'
    if rel.endswith('/index'):
        rel = rel[:-6]
    return f'{DOMAIN}/{rel}'


def lire(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'eloy-indexnow', 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def main(diff_path, site):
    modifiees, nouvelles = [], []
    for l in open(diff_path, encoding='utf-8', errors='replace'):
        m = re.match(r'Files /tmp/actuel/(.+) and /tmp/site/(.+) differ', l.strip())
        if m:
            modifiees.append(m.group(2)); continue
        m = re.match(r'Only in /tmp/site/?(.*): (.+)', l.strip())
        if m:
            d = m.group(1).strip('/')
            nouvelles.append(f'{d}/{m.group(2)}' if d else m.group(2))
    nouv = [u for u in map(adresse, nouvelles) if u]
    modif = [u for u in map(adresse, modifiees) if u]
    urls = nouv + modif if len(nouv) + len(modif) <= 100 else nouv[:100]
    if not urls:
        print('IndexNow : aucune page à signaler.'); return
    # Attendre que Netlify serve la nouvelle version d'une des pages
    test = (nouvelles + modifiees)
    test = next((r for r in test if adresse(r)), None)
    if test:
        attendu = hashlib.sha256(open(os.path.join(site, test), 'rb').read()).hexdigest()
        for _ in range(30):
            try:
                if hashlib.sha256(lire(adresse(test))).hexdigest() == attendu:
                    print('Nouvelle version en ligne.'); break
            except Exception as e:
                print('attente :', e)
            time.sleep(10)
        else:
            print('Nouvelle version non vue après 5 min : envoi quand même.')
    corps = json.dumps({'host': HOST, 'key': KEY, 'keyLocation': f'{DOMAIN}/{KEY}.txt', 'urlList': urls}).encode()
    req = urllib.request.Request('https://api.indexnow.org/indexnow', data=corps,
                                 headers={'Content-Type': 'application/json; charset=utf-8'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f'IndexNow : {len(urls)} adresse(s) envoyée(s), réponse {r.status}')
    except urllib.error.HTTPError as e:
        print(f'IndexNow : réponse {e.code} {e.read()[:200]!r}')
    except Exception as e:
        print('IndexNow : échec', e)
    for u in urls:
        print(' ', u)


if __name__ == '__main__':
    try:
        main(sys.argv[1], sys.argv[2])
    except Exception as e:
        print('IndexNow : erreur', e)
