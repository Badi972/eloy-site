# Site Eloy en Astro (Netlify)

Même site que sur Webflow (même source : `src/eloy.html`, `tools/`), mais chaque adresse devient une vraie page HTML :
Google et les IA lisent tout le texte sans exécuter de script ; le visiteur voit exactement le même site.

## Construire

```bash
cd astro
npm install
npm run build          # = prepare.py → prerender.mjs → astro build → postbuild.mjs
node scripts/verify.mjs --shots   # contrôles de toutes les pages + captures 390 px / 1280 px dans .verify/
```

- `scripts/prepare.py` : lance `tools/build.py`, copie `dist/` dans `public/assets/`, adapte `eloy.js` hors Webflow
  (envoi des demandes au service de formulaires Webflow sans jQuery + copie de secours Netlify Forms « demandes »,
  pas de lecture du CMS Webflow, hébergeur Netlify dans les mentions légales, liens jsDelivr → `/assets/`).
- `scripts/prerender.mjs` : ouvre chaque adresse dans Chromium et enregistre la page affichée (`.pre/`).
  Les vues masquées sont retirées du HTML ; `eloy.js` reconstruit la page à l'identique au chargement.
- `scripts/postbuild.mjs` : `_redirects` (301 de `tools/redirections/` + anciennes adresses), `sitemap.xml`,
  `robots.txt`, `_headers`, formulaire Netlify.

## Indexation

Par défaut, **noindex** (adresse de test). Au moment de la bascule du domaine (avec l'accord de Bradley) :
construire avec `ELOY_PROD=1` → `index, follow`, robots.txt ouvert, sitemap annoncé.

## Publication

Le site construit (`astro/dist`) est poussé sur la branche `netlify-site` du dépôt, publiée telle quelle par Netlify
(projet `eloy-site-test`). Voir `claude/migration-astro-netlify.md` dans le projet Claude.
