#!/usr/bin/env python3
"""Ajoute un bloc « Questions fréquentes » (h3 + p) à la fin des guides de const GUIDES (src/eloy.html).
Usage : python3 tools/ajouter_faq_guides.py tools/faq_guides_lotN.json
Ne touche qu'aux guides listés qui n'ont pas déjà de FAQ. Le reste du fichier est réécrit à l'identique."""
import json, re, sys, html as H
p = 'src/eloy.html'
s = open(p, encoding='utf-8').read()
a = s.index('const GUIDES=') + len('const GUIDES=')
G, b = json.JSONDecoder().raw_decode(s, a)
assert json.dumps(G, ensure_ascii=False) == s[a:b], 'format de GUIDES inattendu'
lot = json.load(open(sys.argv[1], encoding='utf-8'))
n = 0
for slug, qs in lot.items():
    if slug.startswith('_'):
        continue
    g = G['guide-' + slug]
    if any(re.search(r'question|faq', x[0], re.I) for x in g['body']):
        print('déjà une FAQ :', slug); continue
    assert len(qs) >= 3
    g['body'].append(['Questions fréquentes', ''.join(f'<h3>{H.escape(q, quote=False)}</h3><p>{H.escape(r, quote=False)}</p>' for q, r in qs)])
    n += 1
s = s[:a] + json.dumps(G, ensure_ascii=False) + s[b:]
open(p, 'w', encoding='utf-8').write(s)
print(n, 'guides complétés')
