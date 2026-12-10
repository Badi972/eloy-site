#!/usr/bin/env python3
"""Questionnaire Eloy – Responsabilité civile Produits (RC exploitation et RC après livraison), 09/12/2026.
Reprend les questions du questionnaire RC générale du partenaire (preneur, activités, export USA/Canada, secteurs particuliers,
antécédents sur 60 mois, contrat actuel, modalités, pièces), plus les points d'appréciation de sa fiche commerciale
(produits fabriqués ou vendus, origine des produits revendus). Sans nom d'assureur ni de grossiste."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from eloyq import Q

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'docs',
                                    'Eloy_Questionnaire_RC_Produits.pdf'))

d = Q(OUT, "Responsabilité civile Produits", "RC Produits")

# 1. L'entreprise
d.section("L’entreprise")
d.row([("Nom du dirigeant", .5), ("Prénom", .5)])
d.champ("Raison sociale (ou nom et prénom pour une entreprise individuelle)")
d.row([("Forme juridique", .3), ("N° SIRET ou SIREN", .42), ("Code NAF (APE)", .28)])
d.row([("Chiffre d’affaires total du dernier exercice (€)", .6), ("Nombre de salariés", .4)])
d.champ("Adresse")
d.row([("Code postal", .27), ("Ville", .73)])
d.row([("Téléphone portable", .45), ("E-mail", .55)])
d.oui_non("Avez-vous un établissement permanent ou une filiale à l’étranger ?", si="Si oui, dans quel(s) pays")

# 2. Activités et produits
d.section("Vos activités et vos produits", need=260)
d.para("Pour chaque activité, indiquez sa part dans votre chiffre d’affaires, la part réalisée à l’export, et cochez ce que vous faites : "
       "conception ou fabrication, installation ou maintenance, négoce (revente sans fabrication), conception non suivie de réalisation.")
d.tableau(["Activité", "% du CA", "% à l’export", "Conception / fabrication", "Installation / maintenance", "Négoce",
           "Conception seule"], n=5, types=["text", "text", "text", "check", "check", "check", "check"],
          largeurs=[.32, .09, .1, .13, .13, .1, .13])
d.zone("Produits fabriqués ou vendus (nature, usage, clientèle : particuliers, professionnels, industrie…)", h=44)
d.zone("Si vous revendez des produits sans les fabriquer : leur origine (pays de fabrication, principaux fournisseurs)", h=34)
d.oui_non("Réalisez-vous du chiffre d’affaires aux États-Unis ou au Canada ?", si="Si oui, part du chiffre d’affaires (%)")

# 3. Secteurs particuliers
d.section("Secteurs et produits particuliers", need=150)
d.oui_non("Exercez-vous votre activité en lien avec le nucléaire ?")
d.oui_non("Exercez-vous votre activité dans le domaine de l’énergie ?")
d.oui_non("Les chaudières font-elles partie des biens que vous commercialisez ?")
d.oui_non("La peinture et les vernis font-ils partie des produits que vous vendez ?")
d.oui_non("Renoncez-vous à recours contre certains de vos fournisseurs ou sous-traitants et leurs assureurs ?")

# 4. Antécédents
d.section("Antécédents", need=300)
d.oui_non("Faites-vous l’objet, ou avez-vous fait l’objet dans les 36 derniers mois, d’une procédure de sauvegarde, "
          "de redressement judiciaire ou de liquidation judiciaire ?")
d.oui_non("Avez-vous déclaré des sinistres sur un contrat de responsabilité civile au cours des 60 derniers mois ?")
d.para("Si oui, pour chaque sinistre : la date, la franchise, les montants réglés et les réserves (frais de défense compris), "
       "les circonstances, et s’il est clos.")
d.tableau(["Date", "Franchise (€)", "Réglé (€)", "Réserves (€)", "Circonstances", "Clos (oui / non)"], n=5,
          largeurs=[.12, .13, .13, .13, .35, .14])
d.liste_cases(["Je confirme que les montants indiqués sont à jour à la date de ce questionnaire et comprennent l’intégralité des "
               "frais de défense engagés ou provisionnés."])
d.oui_non("Êtes-vous actuellement assuré pour cette garantie ?")
d.row([("Si oui, compagnie actuelle", .5), ("Échéance", .2), ("Cotisation annuelle (€)", .3)])
d.choix("Un contrat de responsabilité ou de dommages a-t-il été résilié par un assureur", ["Non", "Pour non-paiement",
        "Pour sinistre", "Pour un autre motif"])

# 5. Garanties
d.section("Garanties qui vous intéressent", need=150)
d.para("La garantie de base couvre votre responsabilité pour les dommages causés aux tiers avant livraison (exploitation) et après "
       "livraison (produits). Cochez les extensions sur lesquelles vous souhaitez une proposition, selon les possibilités du contrat.")
d.liste_cases(["Atteinte à l’environnement", "Faute inexcusable de l’employeur", "Frais de dépose et repose",
               "Frais de retrait des produits", "À me conseiller"])

# 6. Le nouveau contrat
d.section("Le nouveau contrat", need=120)
d.row([("Date d’effet souhaitée", .5), ("Échéance principale souhaitée", .5)])
d.choix("Paiement", ["Annuel", "Semestriel", "Trimestriel", "Mensuel"])
d.note("Paiement semestriel, trimestriel ou mensuel : selon le contrat, par prélèvement.")

# 7. Documents
d.section("Documents à joindre", need=110)
d.puces(["extrait Kbis de moins de 3 mois ;",
         "les qualifications ou certifications de l’entreprise, s’il y en a ;",
         "vos conditions générales de vente ou de prestations, et vos contrats types ;",
         "si vous êtes déjà assuré : les conditions particulières du contrat actuel et le relevé de sinistralité des 5 dernières années."])

d.fin(maritime=False)
d.save()
print(OUT)
