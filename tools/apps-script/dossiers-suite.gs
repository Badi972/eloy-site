/* ---------- Dossiers clients : état des lieux et rangement des contrats (Bradley, 03/12/2026) ----------
   N'utilise pas Gmail. Travaille uniquement sur le Drive (dossier du portefeuille) et lit le tableau de prod.
   inventaireDossiers() : lecture seule. Écrit deux onglets dans la feuille de suivi :
     « Inventaire dossiers » : un dossier client par ligne (pièces, sous-dossiers vides, contrats sans sous-dossier…)
     « Rangement proposé »   : chaque document de contrat resté à la racine du dossier client, et le sous-dossier où le ranger.
   Reprend seul toutes les minutes jusqu'à la fin (limite de 6 min de Google). */

var IV = {
  ONGLET: 'Inventaire dossiers', RANGEMENT: 'Rangement proposé',
  IDENTITE: /^(CNI|PERMIS|RIB|KBIS|TITRE DE SEJOUR|LIVRET DE FAMILLE|AVIS IMPOSITION|BULLETIN DE SALAIRE|JUSTIFICATIF DOMICILE|AVIS DE SITUATION|ACTE ETAT CIVIL|PACS)$/,
  VEHICULE: /^(CG|CPI|CT|CARTE VERTE|RELEVE INFORMATION|CESSION|FACTURE ACHAT)$/
};

function typeSousDossier_(nom) {
  var x = sansAccentMaj_(nom);
  if (/^(AUTO|TAXI|TPM|FLOTTE|TRAFIC|VTC)\b/.test(x)) return 'AUTO';
  if (/^MOTO|SCOOTER/.test(x)) return 'MOTO';
  return x.split(' ')[0] || '';
}
function compact_(s) { return String(s || '').toUpperCase().replace(/[\s.\-\/_]/g, ''); }

/* Dossier client → contrats du tableau (via trouverDossier_, comme le premier passage) */
function contratsParDossier_(existants) {
  var map = {};
  clientsPortefeuille_().forEach(function (c) {
    var e = trouverDossier_(c, existants); if (!e) return;
    var id = e.f.getId(); map[id] = map[id] || { titres: [], contrats: [] };
    if (map[id].titres.indexOf(c.titre) < 0) map[id].titres.push(c.titre);
    c.contrats.forEach(function (k) { if (!map[id].contrats.some(function (z) { return z.cle === k.cle; })) map[id].contrats.push(k); });
  });
  return map;
}

function inventaireDossiers() {
  var debut = Date.now(), p = PropertiesService.getScriptProperties();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'inventaireDossiers') ScriptApp.deleteTrigger(t); });
  var existants = dossiersExistants_();
  existants.sort(function (a, b) { return a.nom < b.nom ? -1 : 1; });
  var parDossier = contratsParDossier_(existants), ss = feuille_().getParent();
  var i = Number(p.getProperty('IV_INDEX') || 0);
  var shI = ss.getSheetByName(IV.ONGLET) || ss.insertSheet(IV.ONGLET), shR = ss.getSheetByName(IV.RANGEMENT) || ss.insertSheet(IV.RANGEMENT);
  if (i === 0) {
    shI.clear(); shR.clear();
    shI.appendRow(['Dossier client', 'Client(s) du tableau', 'Fichiers à la racine', 'Pièces client', 'Documents de contrat à la racine', 'Fichiers non reconnus', 'Sous-dossiers', 'Sous-dossiers vides', 'Contrats du tableau sans sous-dossier', 'Fichiers pas au nom du client', 'Lien']);
    shR.appendRow(['Dossier client', 'Fichier', 'Type', 'Sous-dossier proposé', 'Raison', 'Id fichier', 'Id sous-dossier']);
    [shI, shR].forEach(function (s) { s.getRange(1, 1, 1, s.getLastColumn()).setFontWeight('bold').setBackground('#EAF1FE'); s.setFrozenRows(1); });
  }
  for (; i < existants.length; i++) {
    if (Date.now() - debut > 4.5 * 60 * 1000) break;
    var e = existants[i], d = e.f, info = parDossier[d.getId()] || { titres: [], contrats: [] };
    var titre = info.titres.length === 1 ? info.titres[0] : nomClientDossier_(d, null);
    var racine = [], it = d.getFiles();
    while (it.hasNext()) { var f = it.next(); racine.push({ f: f, nom: f.getName(), type: typePiece_(f.getName()) }); }
    var sous = [], sd = d.getFolders();
    while (sd.hasNext()) { var s = sd.next(), n = 0, fi = s.getFiles(); while (fi.hasNext()) { fi.next(); n++; } var si = s.getFolders(); while (si.hasNext()) { si.next(); n++; } sous.push({ f: s, nom: s.getName(), compact: compact_(s.getName()), type: typeSousDossier_(s.getName()), n: n }); }
    var ident = racine.filter(function (x) { return IV.IDENTITE.test(x.type); });
    var docs = racine.filter(function (x) { return x.type && !IV.IDENTITE.test(x.type) || info.contrats.some(function (k) { return k.cle.length >= 5 && compact_(x.nom).indexOf(k.cle) >= 0; }); });
    var inconnus = racine.filter(function (x) { return !x.type && docs.indexOf(x) < 0; });
    var sansSous = info.contrats.filter(function (k) { return k.cle.length >= 5 && !sous.some(function (s) { return s.compact.indexOf(k.cle) >= 0; }); });
    var malNommes = racine.filter(function (x) { return sansAccentMaj_(x.nom).indexOf(titre + ' ') !== 0; });
    shI.appendRow([e.nom, info.titres.join(' / '), racine.length, ident.length, docs.length, inconnus.length, sous.length,
      sous.filter(function (s) { return !s.n; }).length, sansSous.map(function (k) { return [k.type, k.numero, k.cie].join(' – '); }).join('\n'), malNommes.length, d.getUrl()]);
    /* rangement proposé des documents de contrat */
    var lignes = [];
    docs.forEach(function (x) {
      var c = compact_(x.nom), cible = null, raison = '';
      sous.forEach(function (s) { if (!cible) info.contrats.forEach(function (k) { if (!cible && k.cle.length >= 5 && c.indexOf(k.cle) >= 0 && s.compact.indexOf(k.cle) >= 0) { cible = s; raison = 'n° de contrat dans le nom du fichier'; } }); });
      if (!cible) sous.forEach(function (s) { var m = s.compact.match(/\d{6,}/); if (!cible && m && c.indexOf(m[0]) >= 0) { cible = s; raison = 'n° de contrat dans le nom du fichier'; } });
      if (!cible && sous.length === 1) { cible = sous[0]; raison = 'un seul contrat dans le dossier'; }
      if (!cible && IV.VEHICULE.test(x.type)) {
        var v = sous.filter(function (s) { return s.type === 'AUTO' || s.type === 'MOTO'; });
        if (v.length === 1) { cible = v[0]; raison = 'seul contrat véhicule du dossier'; }
      }
      lignes.push([e.nom, x.nom, x.type || 'n° de contrat', cible ? cible.nom : (sous.length ? 'À trancher (' + sous.length + ' contrats)' : 'Aucun sous-dossier'), raison, x.f.getId(), cible ? cible.f.getId() : '']);
    });
    if (lignes.length) shR.getRange(shR.getLastRow() + 1, 1, lignes.length, 7).setValues(lignes);
    p.setProperty('IV_INDEX', String(i + 1));
  }
  if (i < existants.length) { ScriptApp.newTrigger('inventaireDossiers').timeBased().after(60 * 1000).create(); console.log(i + '/' + existants.length + ' dossiers, suite dans 1 minute'); }
  else { p.deleteProperty('IV_INDEX'); console.log('Inventaire terminé : ' + existants.length + ' dossiers'); }
}
