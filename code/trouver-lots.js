//#inclure reglages
//#inclure metier
//#inclure commun
// Lit chaque avis en entier et cherche le lot de l'artisan, même si le marché n'est pas classé dans son métier.

// Certains avis sont encodés deux fois (« &amp;lt; ») : on décode donc le & en premier
const texteBrut = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

// Les trois formats du BOAMP (eForms, MAPA, FNSimple) n'ont aucune structure commune :
// on parcourt tout l'arbre et on appelle visite(texte, clé) sur chaque texte.
function parcourir(o, visite, cle = '') {
  if (typeof o === 'string') return visite(texteBrut(o), cle);
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) parcourir(v, visite, Array.isArray(o) ? cle : k);
}
const premier = (o, cles) => { let r = ''; parcourir(o, (t, k) => { if (!r && cles.includes(k) && t.trim()) r = t.trim(); }); return r; };

// Les lots tels que l'avis les déclare, sans le reste du texte
function lotsOfficiels(donnees) {
  const lots = [];
  (function chercher(o) {
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
      if (k === 'cac:ProcurementProjectLot' || k === 'lot') lots.push(v); else chercher(v);
    }
  })(donnees);
  return lots;
}

// Une relance raconte souvent tout le chantier (« LOT 12 - Peinture ») alors qu'un seul lot est remis en concurrence :
// on ne lit alors que la liste officielle des lots, si l'avis en a une.
function partieUtile(donnees) {
  if (!/\brelance/i.test(JSON.stringify(donnees))) return donnees;
  const lots = lotsOfficiels(donnees);
  return lots.length ? lots : donnees;
}

// Lignes qui citent le métier sans décrire de travaux : qualifications demandées, critères de choix
const PAS_UN_LOT = /qualibat|qualifelec|qualification|certificat|critere/;

// Un macro-lot énumère parfois dix métiers : on n'affiche que le passage qui cite le nôtre
const LONGUEUR_MAXI = 140;
function extrait(net, simple) {
  const debut = Math.max(0, simple.search(METIER.mots) - 60);
  const fin = debut + 120;
  return (debut ? '…' : '') + net.slice(debut, fin).trim() + (fin < net.length ? '…' : '');
}

function trouverLots(donnees) {
  // Une longue phrase est rarement un intitulé de lot : elle ne sert que si elle vient de la liste officielle
  // et que l'avis n'a donné aucun intitulé court
  const lots = new Set(), longs = new Set(), officiels = new Set();
  parcourir(lotsOfficiels(donnees), (t) => officiels.add(t));
  parcourir(donnees, (t, cle) => {
    if (/url|mail|StreetName|CityName/i.test(cle) || !METIER.mots.test(sansAccent(t))) return;
    // Un texte peut énumérer tous les lots : on coupe aux fins de ligne, aux puces et devant chaque numéro de lot
    for (const bout of t.split(/[\n\r|;•]|,\s*(?=\d{1,2}\s)|\.\s+(?=[A-Za-zÀ-ÿ])|(?=\b[Ll][Oo][Tt]\s*(?:[Nn]\s*[°o]\s*)?\d)/)) {
      const net = bout.replace(/^[\s\-–:.,]+|[\s\-–:.,]+$/g, '').replace(/\s+/g, ' ');
      const simple = sansAccent(net);
      if (!METIER.mots.test(simple) || METIER.exclus.test(simple) || PAS_UN_LOT.test(simple)) continue;
      if (net.length < LONGUEUR_MAXI) lots.add(net);
      else if (officiels.has(t)) longs.add(extrait(net, simple));
    }
  });
  // On garde deux libellés distincts, les plus précis d'abord (ceux qui portent un numéro de lot)
  const noyau = (x) => sansAccent(x).replace(/\b(lot|n°|no|travaux|de|d)\b|n°|[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return [...(lots.size ? lots : longs)].sort((x, y) => /\d/.test(y) - /\d/.test(x) || x.length - y.length)
    .filter((x, i, l) => !l.slice(0, i).some((y) => noyau(y).includes(noyau(x)))).slice(0, 2);
}

// Lieu d'exécution s'il porte un code postal (adresse structurée ou phrase libre), sinon adresse de l'acheteur.
// Celle-ci n'est gardée que si elle est dans un département de l'avis : la plateforme de publication y figure parfois, à l'autre bout du pays.
function trouverLieu(donnees, departements) {
  const lieux = [];
  (function chercher(o) {
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
      if (['lieuExecution', 'lieuExecutionLivraison', 'cac:RealizedLocation'].includes(k)) lieux.push(v); else chercher(v);
    }
  })(donnees);
  const propre = (v) => v.replace(/cedex.*/i, '').trim();
  for (const l of lieux) {
    if (typeof l === 'string') { // « BP 90422, 35704 Rennes » : le premier nombre n'est pas un code postal
      const [, cp, ville] = texteBrut(l).match(/(?<!\b(?:BP|CS)\s*)\b(\d{5})\b\s*([A-Za-zÀ-ÿ' -]{3,40})?/) || [];
      if (cp) return { cp, ville: propre(ville || '') };
    } else {
      const cp = premier(l, ['cp', 'cbc:PostalZone']);
      if (cp) return { cp, ville: propre(premier(l, ['ville', 'cbc:CityName'])) };
    }
  }
  const cp = premier(donnees, ['cp', 'cbc:PostalZone']);
  if (!departements.some((d) => cp.startsWith(d))) return { cp: '', ville: '' };
  return { cp, ville: propre(premier(donnees, ['ville', 'cbc:CityName'])) };
}

const avis = $input.all().flatMap((page) => page.json.results || []);

// Rectificatifs. Au format eForms, l'avis est republié en entier : il remplace le précédent.
// Au format FNSimple, il ne contient que la correction, en texte libre et sans date limite exploitable :
// on garde l'avis initial et on signale qu'il faut vérifier la date.
const annule = (a) => a.nature === 'ANNULATION' || a.etat === 'ANNULATION';
const remplaces = new Set(), rectificatifs = new Map();
for (const a of avis) for (const initial of a.annonce_lie || []) {
  if (annule(a) || (a.etat === 'RECTIFICATIF' && a.datelimitereponse)) remplaces.add(initial);
  else if (a.etat === 'RECTIFICATIF' && !rectificatifs.has(initial)) rectificatifs.set(initial, a.url_avis); // le plus récent arrive en premier
}
const ouverts = avis.filter((a) => a.datelimitereponse && !annule(a) && !remplaces.has(a.idweb));

const aujourdhui = isoParis(new Date());
const rang = (id) => { const [annee, numero] = id.split('-').map(Number); return annee * 1e7 + numero; }; // « 26-91769 » est plus ancien que « 26-118651 »
const vus = new Map();
for (const a of ouverts) {
  const limite = a.datelimitereponse.slice(0, 10);
  const jours = Math.round((Date.parse(limite) - Date.parse(aujourdhui)) / 86400000);
  const rectificatif = rectificatifs.get(a.idweb) || '';
  if (!(jours >= (rectificatif ? 0 : DELAI_MINI))) continue; // rectifié : la date a pu être repoussée, on le montre quand même
  let donnees = {};
  try { donnees = typeof a.donnees === 'string' ? JSON.parse(a.donnees) : a.donnees || {}; } catch (e) { donnees = {}; }

  const lots = trouverLots(partieUtile(donnees));
  const classe = (a.descripteur_libelle || []).some((x) => METIER.rubriques.test(sansAccent(x)));
  if (!lots.length && !classe) continue;

  const acheteur = texteBrut(a.nomacheteur).trim();
  const objet = texteBrut(a.objet).replace(/\s+/g, ' ').trim();
  const { cp, ville } = trouverLieu(donnees, a.code_departement || []);
  const m = { id: a.idweb, objet, acheteur, limite, jours, parution: a.dateparution, lots, classe, ville, cp, url: a.url_avis, rectificatif,
    dossier: premier(donnees, ['urlDocConsul']), recherche: `${ville} ${cp}`.trim() || acheteur };
  const cle = sansAccent(acheteur) + '|' + sansAccent(objet); // même marché publié deux fois : on garde le plus récent
  const deja = vus.get(cle);
  if (!deja || rang(deja.id) < rang(m.id)) vus.set(cle, m);
}
return [...vus.values()].map((m) => ({ json: { ...m, lusTotal: ouverts.length } }));
