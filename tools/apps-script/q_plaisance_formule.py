#!/usr/bin/env python3
"""Questionnaire plaisance : formule souhaitée + règle du cabinet (Bradley, 09/12/2026) : tous risques ou bateau loué
(avec ou sans skipper) = rapport d'expertise de moins de 6 mois + photos extérieures et intérieures du bateau, demandés dès le
premier mail. Idempotent. Usage : python3 tools/apps-script/q_plaisance_formule.py  puis  python3 tools/apps-script/fiches.py"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'tools', 'questionnaires.json')
Q = json.load(open(P, encoding='utf-8'))
PL = Q['plaisance']
REGLE = "un rapport d'expertise de moins de 6 mois et des photos extérieures et intérieures du bateau vous seront demandés."
for sec in PL['sections']:
    sec['f'] = [f for f in sec['f'] if f.get('k') != 'formule']
val = next(s for s in PL['sections'] if any(f.get('k') == 'val_coque' for f in s['f']))
val['f'].insert(0, {'k': 'formule', 'l': 'Formule souhaitée', 'type': 'radio', 'req': 1,
                    'o': ['Tiers', 'Tiers + vol partiel', 'Tous risques'], 's': 'Formule souhaitée',
                    'h': 'Tous risques : ' + REGLE})
for sec in PL['sections']:
    for f in sec['f']:
        if f.get('k') == 'u_location':
            f['h'] = 'Si oui : ' + REGLE
PL['pieces'] = [["Si vous souhaitez une assurance tous risques, ou si le bateau est loué (avec ou sans skipper)",
                 ["un rapport d'expertise de moins de 6 mois", "des photos extérieures et intérieures du bateau"]]]
json.dump(Q, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
