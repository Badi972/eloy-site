#!/usr/bin/env bash
# Met le site Eloy en ligne tout de suite (Netlify), après un commit poussé sur main.
# Remplace, depuis le 08/12/2026, la publication Webflow (pied de page, CMS, publication du site).
#
# Usage : bash tools/publier_site.sh [chemin …]
#   chemin = adresse d'une page à contrôler, ex. /guides/mutuelle-sante-retraite
# Lance l'action GitHub « Site Netlify (Astro) » (construction, 227+ contrôles, mise en ligne si le site a changé,
# IndexNow pour Bing), attend la fin, puis vérifie que chaque page est bien dans la version publiée (branche netlify-site)
# et affiche son titre. Code de sortie 0 = en ligne ; autre = rien n'a été publié ou une page manque (le dire à Bradley).
set -uo pipefail
REPO=Badi972/eloy-site
WF=site-netlify.yml

avant=$(gh run list --repo "$REPO" --workflow="$WF" -L 1 --json databaseId -q '.[0].databaseId' 2>/dev/null || echo 0)
gh workflow run "$WF" --repo "$REPO" --ref main || { echo "ÉCHEC : impossible de lancer l'action $WF"; exit 2; }
id=""
for _ in $(seq 1 30); do
  sleep 5
  id=$(gh run list --repo "$REPO" --workflow="$WF" -L 1 --json databaseId -q '.[0].databaseId' 2>/dev/null || true)
  [ -n "$id" ] && [ "$id" != "$avant" ] && break
done
[ -z "$id" ] || [ "$id" = "$avant" ] && { echo "ÉCHEC : l'action n'a pas démarré"; exit 2; }
echo "Action lancée : https://github.com/$REPO/actions/runs/$id"
gh run watch "$id" --repo "$REPO" --exit-status --interval 20 >/dev/null 2>&1
etat=$(gh run view "$id" --repo "$REPO" --json conclusion -q .conclusion)
if [ "$etat" != "success" ]; then
  echo "ÉCHEC : l'action s'est terminée en « $etat » : rien n'a été publié."
  gh run view "$id" --repo "$REPO" --log-failed 2>/dev/null | grep -E "NON |Error|ERREUR|problème" | head -20
  exit 3
fi
gh run view "$id" --repo "$REPO" --log 2>/dev/null | grep -E "Site inchangé|Fichiers modifiés|IndexNow" | sed 's/^.*Z //' | head -8
code=0
for p in "$@"; do
  f="${p#/}"; [ -z "$f" ] && f=index
  t=$(gh api -H "Accept: application/vnd.github.raw" "repos/$REPO/contents/$f.html?ref=netlify-site" 2>/dev/null | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//')
  if [ -n "$t" ]; then echo "OK  $p — $t"; else echo "ABSENTE  $p"; code=4; fi
done
[ $# -gt 0 ] && echo "En ligne dans 1 à 2 minutes : https://www.eloy-assurances-patrimoine.fr$1"
exit $code
