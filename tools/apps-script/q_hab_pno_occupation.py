#!/usr/bin/env python3
"""Questionnaire en ligne habitation : occupation du logement et mobilier du propriétaire non occupant
(demande de Bradley du 09/12/2026, après la question de Clarisse : logement en indivision prêté à un héritier,
avec le mobilier de la succession, qui ne savait pas répondre à « Louez-vous ce logement meublé ? »).

Remplace :
- pno_meuble (« Louez-vous ce logement meublé ? »)          → pno_occupation + pno_mobilier ;
- indiv_occupant (« Qui occupe le bien ? »)                → pno_occupation ;
- indiv_mobilier (mobilier de la succession)               → pno_mobilier.
Les deux nouvelles questions s'affichent pour le propriétaire non occupant ET pour une indivision.
La question « Usage » n'est plus posée au propriétaire non occupant (pno_occupation la remplace).

À lancer APRÈS q_hab_pno_meuble.py et q_hab_indivision.py (qui recréent les anciennes questions).
Idempotent. Usage : python3 tools/apps-script/q_hab_pno_occupation.py  puis  python3 tools/apps-script/fiches.py"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'tools', 'questionnaires.json')
Q = json.load(open(P, encoding='utf-8'))
S = Q['habitation']['sections']
PNO = ['Propriétaire ou copropriétaire non-occupant', 'Propriétaire non-occupant pour le compte du locataire']
OCC = ['Propriétaire ou copropriétaire occupant', 'Locataire', 'Locataire pour le compte du propriétaire', 'Colocataire', 'Usufruitier']
INDIV = 'Une indivision (héritiers)'
GRATUIT = 'Occupé gratuitement (famille, héritier)'

F = next(s for s in S if s['t'] == 'Vous et ce bien')['f']
F[:] = [f for f in F if f['k'] not in ('pno_meuble', 'indiv_occupant', 'indiv_mobilier', 'pno_occupation', 'pno_mobilier')]
nomme = next(f for f in F if f['k'] == 'indiv_occupant_nomme')
nomme.update({'l': 'La personne qui occupe le logement doit-elle être nommée au contrat ?',
              'show': ['pno_occupation', [GRATUIT]], 's': 'Occupant nommé au contrat'})
i = [f['k'] for f in F].index('indiv_occupant_nomme')
F.insert(i, {'k': 'pno_occupation', 'l': 'Comment ce logement est-il occupé ?', 'type': 'radio', 'req': 1,
             'o': ['Loué vide', 'Loué meublé', 'Location saisonnière', GRATUIT, 'Vide (sans occupant)'],
             'show': ['qualite|au_nom', PNO + [INDIV]], 's': 'Occupation du logement'})
F.insert(i + 2, {'k': 'pno_mobilier', 'l': 'Y a-t-il du mobilier vous appartenant à assurer dans ce logement ?', 'type': 'radio', 'req': 1,
                 'o': ['Oui', 'Non'], 'show': ['qualite|au_nom', PNO + [INDIV]], 's': 'Mobilier du propriétaire à assurer',
                 'h': "Location meublée, logement prêté à un proche, meubles laissés dans un logement vide… Pour une succession : le mobilier qui lui appartient."})

for sec in S:
    for f in sec['f']:
        if f.get('k') in ('mobilier', 'objets_valeur'):
            f['show'] = ['qualite|pno_mobilier', OCC + ['Oui']]
        if f.get('k') == 'usage':
            f['show'] = ['qualite', OCC + ['Nu-propriétaire']]
json.dump(Q, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
