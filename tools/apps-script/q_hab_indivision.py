#!/usr/bin/env python3
"""Questionnaire en ligne habitation : bien en indivision (héritiers). Quatrième choix à « Le contrat sera au nom de »,
avec le défunt, les héritiers et l'état de la succession (demande de Bradley du 07/12/2026, PNO avec héritiers).
Ajouts du 08/12/2026 (deux demandes clients) : qualité (héritier, porte-fort, mandataire), acte de notoriété, occupant, occupant nommé, mobilier de la succession.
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
KS = ('indiv_defunt', 'indiv_heritiers', 'indiv_qualite', 'indiv_succession', 'indiv_acte', 'indiv_occupant', 'indiv_occupant_nomme', 'indiv_mobilier')
F[:] = [f for f in F if f['k'] not in KS]
i = [f['k'] for f in F].index('autre_personne') + 1
F[i:i] = [
    {'k': 'indiv_defunt', 'l': 'Nom et prénom de la personne décédée', 'req': 1, 'show': ['au_nom', OPT],
     's': 'Succession de', 'h': 'Le contrat est établi au nom de sa succession, représentée par vous.'},
    {'k': 'indiv_heritiers', 'l': 'Noms et prénoms des héritiers', 'type': 'textarea', 'req': 1, 'show': ['au_nom', OPT],
     's': 'Héritiers', 'h': 'Un nom par ligne, vous compris.'},
    {'k': 'indiv_succession', 'l': 'Où en est la succession chez le notaire ?', 'type': 'radio', 'req': 1,
     'o': ['Réglée', 'En cours', 'Pas encore commencée'], 'show': ['au_nom', OPT], 's': 'Succession chez le notaire'},
    {'k': 'indiv_acte', 'l': "Avez-vous un acte de notoriété ou un certificat d'hérédité ?", 'type': 'radio', 'req': 1,
     'o': ['Oui', 'Non', 'En cours chez le notaire'], 'show': ['au_nom', OPT], 's': "Acte de notoriété ou certificat d'hérédité"},
    {'k': 'indiv_occupant', 'l': 'Qui occupe le bien ?', 'type': 'radio', 'req': 1,
     'o': ['Personne', 'Un héritier, gratuitement', 'Un locataire'], 'show': ['au_nom', OPT], 's': 'Occupant du bien'},
    {'k': 'indiv_occupant_nomme', 'l': "L'héritier qui occupe le bien doit-il être nommé au contrat ?", 'type': 'radio', 'req': 1,
     'o': ['Oui', 'Non'], 'show': ['indiv_occupant', ['Un héritier, gratuitement']], 's': 'Occupant nommé au contrat'},
    {'k': 'indiv_mobilier', 'l': 'Voulez-vous assurer le mobilier qui appartient à la succession ?', 'type': 'radio', 'req': 1,
     'o': ['Oui', 'Non'], 'show': ['au_nom', OPT], 's': 'Mobilier de la succession à assurer'},
]
QUAL = {'k': 'indiv_qualite', 'l': "Vous agissez pour l'indivision en tant que", 'type': 'radio', 'req': 1,
        'o': ['Héritier', 'Porte-fort (déclaration signée)', 'Mandataire (procuration des autres héritiers)'],
        'show': ['au_nom', OPT], 's': 'Agit pour l\'indivision en tant que'}
F.insert([f['k'] for f in F].index('indiv_succession'), QUAL)
# Mobilier : aussi demandé quand l'indivision veut assurer le mobilier de la succession
for sec in S:
    for f in sec['f']:
        if f.get('k') == 'mobilier' and f.get('show'):
            ks = f['show'][0].split('|')
            if 'indiv_mobilier' not in ks: f['show'][0] = '|'.join(ks + ['indiv_mobilier'])
            if 'Oui' not in f['show'][1]: f['show'][1].append('Oui')
# Usage : logement habité gratuitement par un proche ou un héritier (Bradley, 08/12/2026, demande de Clarisse)
USAGE_GRATUIT = 'Occupé gratuitement par un proche ou un héritier'
for sec in S:
    for f in sec['f']:
        if f.get('k') == 'usage' and USAGE_GRATUIT not in f['o']:
            f['o'].append(USAGE_GRATUIT)
json.dump(Q, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
