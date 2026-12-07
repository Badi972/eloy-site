#!/usr/bin/env python3
"""Questionnaire en ligne habitation : bien en indivision (héritiers). Quatrième choix à « Le contrat sera au nom de »,
avec le défunt, les héritiers et l'état de la succession (demande de Bradley du 07/12/2026, PNO avec héritiers).
Idempotent. Usage : python3 tools/apps-script/q_hab_indivision.py  puis  python3 tools/apps-script/fiches.py"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'tools', 'questionnaires.json')
Q = json.load(open(P, encoding='utf-8'))
S = Q['habitation']['sections']
OPT = 'Une indivision (héritiers)'
F = next(s for s in S if any(f.get('k') == 'au_nom' for f in s['f']))['f']
au = next(f for f in F if f['k'] == 'au_nom')
if OPT not in au['o']:
    au['o'].append(OPT)
KS = ('indiv_defunt', 'indiv_heritiers', 'indiv_succession')
F[:] = [f for f in F if f['k'] not in KS]
i = [f['k'] for f in F].index('autre_personne') + 1
F[i:i] = [
    {'k': 'indiv_defunt', 'l': 'Nom et prénom de la personne décédée', 'req': 1, 'show': ['au_nom', OPT],
     's': 'Succession de', 'h': 'Le contrat est établi au nom de sa succession, représentée par vous.'},
    {'k': 'indiv_heritiers', 'l': 'Noms et prénoms des héritiers', 'type': 'textarea', 'req': 1, 'show': ['au_nom', OPT],
     's': 'Héritiers', 'h': 'Un nom par ligne, vous compris.'},
    {'k': 'indiv_succession', 'l': 'Où en est la succession chez le notaire ?', 'type': 'radio', 'req': 1,
     'o': ['Réglée', 'En cours', 'Pas encore commencée'], 'show': ['au_nom', OPT], 's': 'Succession chez le notaire'},
]
json.dump(Q, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
