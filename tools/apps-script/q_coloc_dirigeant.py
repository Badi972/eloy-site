#!/usr/bin/env python3
"""Demandes de Bradley (10/12/2026), validées :
1. Habitation : si « Colocataire », nombre de colocataires (1 à 5), obligatoire.
2. Formulaires entreprises : portable et e-mail du dirigeant (les coordonnées données sont parfois celles du secrétariat).
Idempotent. Usage : python3 tools/apps-script/q_coloc_dirigeant.py  puis  python3 tools/apps-script/fiches.py"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'tools', 'questionnaires.json')
Q = json.load(open(P, encoding='utf-8'))


def retirer(q, cles):
    for s in q['sections']:
        s['f'] = [f for f in s['f'] if f.get('k') not in cles]


def inserer_apres(q, cle, champs):
    for s in q['sections']:
        for i, f in enumerate(s['f']):
            if f.get('k') == cle:
                s['f'][i + 1:i + 1] = champs
                return
    raise SystemExit('champ %s introuvable' % cle)


# 1. Habitation
H = Q['habitation']
retirer(H, {'nb_coloc'})
inserer_apres(H, 'qualite', [{'k': 'nb_coloc', 'l': 'Nombre de colocataires', 'type': 'radio', 'req': 1,
                              'o': ['1', '2', '3', '4', '5'], 'show': ['qualite', 'Colocataire'],
                              's': 'Nombre de colocataires'}])

# 2. Formulaires entreprises
ENTREPRISES = {
    'rcpro': None, 'decennale': None, 'rcimmo': None, 'construction': None, 'trc': None, 'gfa': None,
    'bdm': None, 'engins': None, 'materiel': None, 'enr': None, 'transport': None, 'marchandises': None,
    'maritime': None, 'pjpro': None, 'hommecle': None,
    'dommagesouvrage': ['souscripteur_type', 'Une société (SCI, entreprise, promoteur…)'],
    'evenementiel': ['statut', ['Une association', 'Une entreprise']],
}
for cle, show in ENTREPRISES.items():
    q = Q[cle]
    retirer(q, {'tel_dirigeant', 'email_dirigeant'})
    champs = [{'k': 'tel_dirigeant', 'l': 'Portable du dirigeant', 'type': 'tel', 'req': 1, 'w': 2, 's': 'Portable du dirigeant'},
              {'k': 'email_dirigeant', 'l': 'E-mail du dirigeant', 'type': 'email', 'req': 1, 'w': 2, 's': 'E-mail du dirigeant'}]
    if show:
        for c in champs: c['show'] = show
    inserer_apres(q, 'email', champs)

json.dump(Q, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
