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

/* ---------- Rangement des documents de contrat dans les sous-dossiers (v2) ----------
   simulerRangement()        : lecture seule, d'après le nom des fichiers ; réécrit l'onglet « Rangement proposé ».
   simulerRangementContenu() : idem, et lit en plus le contenu des PDF et images restés « à trancher » (n° de contrat, plaque).
                               À lancer depuis l'éditeur (pas de déclencheur : ne consomme pas le temps quotidien des déclencheurs).
   appliquerRangement()      : déplace les fichiers dont le sous-dossier est trouvé (colonne G) ; note « Déplacé » en colonne H.
   annulerRangement()        : remet les fichiers déplacés dans leur dossier client. */
var RG = {
  FAMILLES: [
    ['PNO', /(\bPNO\b|NON.?OCCUPANT)/],
    ['MRH', /(\bMRH\b|HABITATION|LOCATAIRE|MULTIRISQUE.?HAB)/],
    ['MOTO', /(\bMOTO|SCOOTER|YAMAHA|KAWASAKI|\bMDM\b|CYCLO)/],
    ['AUTO', /(\bAUTO\b|VOITURE|VEHICULE|\bVTC\b|TAXI|FLOTTE|\bTPM\b|TRAFIC|PEUGEOT|RENAULT|CITROEN|DACIA|TOYOTA|NISSAN|JUKE|AUDI|\bBMW\b|MERCEDES|VOLKSWAGEN|\bKIA\b|HYUNDAI|\bFORD\b|\bFIAT\b|\bOPEL\b|SUZUKI|MAZDA|MITSUBISHI|SKODA|\bSEAT\b|TESLA|LEAPMOTOR|\bBYD\b|IVECO|\bJEEP\b|VOLVO|\bMINI\b|CLIO|YARIS|SANDERO|DUSTER|TWINGO)/],
    ['SANTE', /(SANTE|MUTUELLE)/],
    ['PREVOYANCE', /PREV/],
    ['RCD', /(DECENNALE|\bRCD\b|\bRC ?D\b)/],
    ['DO', /(DOMMAGES?.?OUVRAGE|\bDO\b)/],
    ['PRO', /(RC ?PRO|\bRCP\b|\bMRP\b|MR ?PRO|MULTIRISQUE.?PRO|RC.?EXPLOITATION|\bRCE\b)/],
    ['EMPRUNTEUR', /(EMPRUNTEUR|\bADE\b)/],
    ['VIE', /(\bPER\b|ASSURANCE.?VIE|EPARGNE)/]
  ],
  PLAQUE: /\b([A-HJ-NP-TV-Z]{2})[ -]?(\d{3})[ -]?([A-HJ-NP-TV-Z]{2})\b/g
};
function famille_(s) {
  var x = ' ' + sansAccentMaj_(s) + ' ';
  for (var i = 0; i < RG.FAMILLES.length; i++) if (RG.FAMILLES[i][1].test(x)) return RG.FAMILLES[i][0];
  return '';
}
function plaques_(s) {
  var out = [], m, t = String(s || '').toUpperCase().replace(/_/g, ' ');
  RG.PLAQUE.lastIndex = 0;
  while ((m = RG.PLAQUE.exec(t))) { var k = m[1] + m[2] + m[3]; if (!/^(FR|EU|SA|RC|TV)/.test(k) && out.indexOf(k) < 0) out.push(k); }
  return out;
}
function numeros_(nomSous) { return (compact_(nomSous).match(/\d{5,}/g) || []); }

function simulerRangement() { rangement_(false); }
function simulerRangementContenu() { rangement_(true); }

function rangement_(contenu) {
  var debut = Date.now(), p = PropertiesService.getScriptProperties(), cle = 'RG_INDEX';
  var existants = dossiersExistants_();
  existants.sort(function (a, b) { return a.nom < b.nom ? -1 : 1; });
  var ss = feuille_().getParent(), shR = ss.getSheetByName(IV.RANGEMENT) || ss.insertSheet(IV.RANGEMENT);
  var i = Number(p.getProperty(cle) || 0);
  if (i === 0) {
    shR.clear();
    shR.appendRow(['Dossier client', 'Fichier', 'Type', 'Sous-dossier proposé', 'Raison', 'Id fichier', 'Id sous-dossier', 'Fait', 'Id dossier client']);
    shR.getRange(1, 1, 1, 9).setFontWeight('bold').setBackground('#EAF1FE'); shR.setFrozenRows(1);
  }
  var nbOcr = 0;
  for (; i < existants.length; i++) {
    if (Date.now() - debut > 4.6 * 60 * 1000) break;
    var d = existants[i].f, nomD = existants[i].nom;
    var sous = [], sd = d.getFolders();
    while (sd.hasNext()) { var s = sd.next(); sous.push({ f: s, nom: s.getName(), nums: numeros_(s.getName()), fam: famille_(s.getName()), pl: plaques_(s.getName()) }); }
    /* seuls les sous-dossiers de contrat comptent (pas les anciens « PIECES », « DEVIS », « CONFORMITE »…) */
    sous = sous.filter(function (s) { return s.nums.length || s.fam; });
    var docs = [], it = d.getFiles();
    while (it.hasNext()) {
      var f = it.next(), nom = f.getName(), type = typePiece_(nom);
      if (IV.IDENTITE.test(type)) continue;
      var c = compact_(nom), parNum = sous.filter(function (s) { return s.nums.some(function (n) { return c.indexOf(n) >= 0; }); });
      if (!type && !parNum.length) continue;                       /* fichier non reconnu : laissé à la racine */
      docs.push({ f: f, nom: nom, type: type, c: c, fam: famille_(nom.replace(/\.[a-z0-9]{2,4}$/i, '')), pl: plaques_(nom), parNum: parNum, texte: null });
    }
    if (!docs.length) { p.setProperty(cle, String(i + 1)); continue; }
    function choisir(x) {
      if (x.parNum.length === 1) return [x.parNum[0], 'n° de contrat dans le nom du fichier'];
      if (!sous.length) return [null, 'Aucun sous-dossier'];
      if (x.pl.length) { var a = sous.filter(function (s) { return s.pl.some(function (q) { return x.pl.indexOf(q) >= 0; }); }); if (a.length === 1) return [a[0], 'plaque dans le nom du sous-dossier']; }
      var fam = x.fam || (IV.VEHICULE.test(x.type) ? 'VEH' : '');
      if (fam) {          /* le document dit de quel contrat il s'agit (auto, MRH…) : jamais rangé dans un contrat d'un autre type */
        var b = sous.filter(function (s) { return fam === 'VEH' ? (s.fam === 'AUTO' || s.fam === 'MOTO') : s.fam === fam; });
        if (b.length === 1) return [b[0], fam === 'VEH' ? 'seul contrat véhicule du dossier' : 'seul contrat ' + fam + ' du dossier'];
        return [null, ''];
      }
      if (sous.length === 1 && x.type !== 'DEVIS') return [sous[0], 'un seul contrat dans le dossier'];
      return [null, ''];
    }
    docs.forEach(function (x) { var r = choisir(x); x.cible = r[0]; x.raison = r[1]; });
    /* lecture du contenu pour les documents restés à trancher */
    if (contenu) {
      docs.forEach(function (x) {
        if (x.cible || !sous.length || Date.now() - debut > 4.4 * 60 * 1000) return;
        var mt = x.f.getMimeType();
        if (!/^(application\/pdf|image\/(jpeg|png|jpg))$/.test(mt) || x.f.getSize() > 8 * 1024 * 1024) return;
        try { x.texte = textePdfType_(x.f.getBlob(), mt).slice(0, 30000); nbOcr++; } catch (e) { x.texte = ''; return; }
        var t = compact_(x.texte), a = sous.filter(function (s) { return s.nums.some(function (n) { return t.indexOf(n) >= 0; }); });
        if (a.length === 1) { x.cible = a[0]; x.raison = 'n° de contrat lu dans le document'; }
        x.pl = x.pl.concat(plaques_(x.texte).filter(function (q) { return x.pl.indexOf(q) < 0; }));
        if (!x.cible && x.pl.length) { var b = sous.filter(function (s) { return s.pl.some(function (q) { return x.pl.indexOf(q) >= 0; }); }); if (b.length === 1) { x.cible = b[0]; x.raison = 'plaque lue dans le document'; } }
      });
      /* plaque → sous-dossier, appris des documents déjà rangés du même dossier (une carte grise suit l'attestation de la même plaque) */
      var parPlaque = {};
      docs.forEach(function (x) { if (x.cible) x.pl.forEach(function (q) { parPlaque[q] = parPlaque[q] && parPlaque[q] !== x.cible ? 'X' : x.cible; }); });
      docs.forEach(function (x) {
        if (x.cible) return;
        var cs = x.pl.map(function (q) { return parPlaque[q]; }).filter(function (v) { return v && v !== 'X'; });
        if (cs.length && cs.every(function (v) { return v === cs[0]; })) { x.cible = cs[0]; x.raison = 'même plaque qu\'un autre document du contrat'; }
      });
    }
    var lignes = docs.map(function (x) {
      return [nomD, x.nom, x.type || 'n° de contrat', x.cible ? x.cible.nom : (sous.length ? 'À trancher (' + sous.length + ' contrats)' : 'Aucun sous-dossier'),
        x.raison + (x.pl.length && !x.cible ? 'plaque(s) : ' + x.pl.join(', ') : ''), x.f.getId(), x.cible ? x.cible.f.getId() : '', '', d.getId()];
    });
    shR.getRange(shR.getLastRow() + 1, 1, lignes.length, 9).setValues(lignes);
    p.setProperty(cle, String(i + 1));
  }
  console.log((i < existants.length ? 'En cours : ' : 'Terminé : ') + i + '/' + existants.length + ' dossiers ; documents lus : ' + nbOcr + (i < existants.length ? ' — relancer la même fonction pour continuer' : ''));
  if (i >= existants.length) p.deleteProperty(cle);
}

/* Déplace les fichiers dont le sous-dossier est trouvé. Rien n'est supprimé. */
function appliquerRangement() {
  var debut = Date.now(), sh = feuille_().getParent().getSheetByName(IV.RANGEMENT), v = sh.getDataRange().getValues(), n = 0;
  for (var r = 1; r < v.length; r++) {
    if (Date.now() - debut > 5 * 60 * 1000) break;
    if (!v[r][6] || v[r][7]) continue;
    try { DriveApp.getFileById(v[r][5]).moveTo(DriveApp.getFolderById(v[r][6])); sh.getRange(r + 1, 8).setValue('Déplacé le ' + Utilities.formatDate(new Date(), 'America/Martinique', 'dd/MM/yyyy HH:mm')); n++; }
    catch (e) { sh.getRange(r + 1, 8).setValue('Erreur : ' + String(e).slice(0, 120)); }
  }
  console.log(n + ' fichier(s) déplacé(s)' + (r < v.length ? ' — relancer pour continuer' : ''));
}
function annulerRangement() {
  var sh = feuille_().getParent().getSheetByName(IV.RANGEMENT), v = sh.getDataRange().getValues(), n = 0;
  for (var r = 1; r < v.length; r++) {
    if (!/^Déplacé/.test(String(v[r][7]))) continue;
    DriveApp.getFileById(v[r][5]).moveTo(DriveApp.getFolderById(v[r][8])); sh.getRange(r + 1, 8).setValue('Remis à la racine'); n++;
  }
  console.log(n + ' fichier(s) remis dans le dossier client');
}
