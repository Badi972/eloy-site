"""Situation familiale dans tous les questionnaires en ligne (décision de Bradley, 03/12/2026 : toutes les compagnies la demandent).
Ajoutée au chargement de tools/questionnaires.json par tools/build.py (site) et tools/apps-script/fiches.py (script),
pour qu'aucun générateur de questionnaire ne puisse l'effacer. Même liste que les questionnaires mutuelle et prévoyance.
Les PDF ne sont pas concernés."""

CHAMP = {"k": "situation_familiale", "l": "Situation familiale", "type": "select",
         "o": ["Célibataire", "Marié(e) ou pacsé(e)", "En concubinage", "Divorcé(e) ou séparé(e)", "Veuf ou veuve"], "req": 1}

# Après quel champ de la personne l'insérer (premier trouvé dans l'ordre)
APRES = ("nationalite", "pays_naissance", "lieu_naissance", "ville_naissance", "date_naissance", "qualite", "prenom")


def ajouter(Q):
    for q in Q.values():
        secs = q.get("sections", [])
        if any(f.get("k") == "situation_familiale" for s in secs for f in s.get("f", [])):
            continue
        # la section de la personne : celle qui contient « prenom »
        sec = next((s for s in secs if any(f.get("k") == "prenom" for f in s.get("f", []))), None)
        if sec is None:
            continue
        ks = [f.get("k") for f in sec["f"]]
        apres = next(k for k in APRES if k in ks) if any(k in ks for k in APRES) else None
        i = ks.index(apres) + 1 if apres else len(ks)
        champ = dict(CHAMP)
        ref = sec["f"][ks.index("prenom")]
        for cle in ("si", "show", "when", "cond"):  # même condition d'affichage que le prénom (ex. souscripteur personne physique)
            if cle in ref:
                champ[cle] = ref[cle]
        sec["f"].insert(i, champ)
    return ajouter_ppe(Q)


# Personne politiquement exposée (LCB-FT, décision de Bradley du 22/12/2026) : même place que la situation familiale,
# juste après elle. Réponse « Oui » signalée en orange dans le récap (alerte) et notée dans le registre LCB-FT par le script.
CHAMP_PPE = {"k": "ppe", "s": "Personne politiquement exposée", "type": "radio", "o": ["Oui", "Non"], "req": 1, "alerte": 1,
             "l": "Exercez-vous, ou avez-vous exercé au cours des 12 derniers mois, une fonction publique importante, ou êtes-vous un proche d'une telle personne ?",
             "h": "Par exemple : membre du gouvernement, parlementaire, magistrat d'une cour suprême, ambassadeur, officier général, "
                  "dirigeant d'une entreprise publique ou d'un parti politique. « Proche » : conjoint, parents, enfants et leurs conjoints, "
                  "ou associé d'affaires. La réglementation contre le blanchiment impose de poser cette question."}


def ajouter_ppe(Q):
    for q in Q.values():
        secs = q.get("sections", [])
        if any(f.get("k") == "ppe" for s in secs for f in s.get("f", [])):
            continue
        sec = next((s for s in secs if any(f.get("k") == "prenom" for f in s.get("f", []))), None)
        if sec is None:
            continue
        ks = [f.get("k") for f in sec["f"]]
        i = ks.index("situation_familiale") + 1 if "situation_familiale" in ks else len(ks)
        champ = dict(CHAMP_PPE)
        ref = sec["f"][ks.index("prenom")]
        for cle in ("si", "show", "when", "cond"):
            if cle in ref:
                champ[cle] = ref[cle]
        sec["f"].insert(i, champ)
    return Q
