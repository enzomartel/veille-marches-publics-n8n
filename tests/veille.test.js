// Exécute le code des nœuds hors de n8n, sur des extraits réels du BOAMP, à une date figée.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lire, assembler, executer, horlogeFigee } = require('../outils/charger');

const noeud = (fichier, metier) => assembler(fichier, metier, 'tests/reglages-figes.js');

const NOEL = '2026-12-25T06:00:00Z'; // jour du téléchargement des extraits, 7 h à Paris
// L'API renvoie « donnees » sous forme de texte : on la remet dans cet état
const avis = (id, changements = {}) => { const a = JSON.parse(lire(`tests/avis/${id}.json`)); return { ...a, ...changements, donnees: JSON.stringify(a.donnees) }; };
const trouver = (metier, liste, date = NOEL) => executer(noeud('trouver-lots.js', metier), [{ results: liste }], {}, horlogeFigee(date));
const un = (metier, id, date) => trouver(metier, [avis(id)], date)[0];
// Avis fabriqué, avec un seul lot et sans rubrique : pour tester une règle à la fois
const lotsPour = (metier, intitule) => trouver(metier, [{ ...avis('26-118651'), descripteur_libelle: [], donnees: JSON.stringify({ lot: [{ description: intitule }] }) }])[0]?.lots;

test('eForms : lot trouvé dans une liste de 17, marché non classé en peinture', () => {
  const m = un('peintre', '26-111665');
  assert.deepEqual(m.lots, ['PEINTURE']);
  assert.equal(m.classe, false);
  assert.equal(m.jours, 14);
  assert.equal(m.recherche, 'TRELIVAN 22100');
});

test('MAPA : deux lots, lieu du chantier préféré à l\'adresse de l\'acheteur', () => {
  const m = un('peintre', '26-118651');
  assert.deepEqual(m.lots, ['RAVALEMENT DE FACADE', 'REVETEMENTS MURAUX ET SOL']);
  assert.equal(m.classe, true);
  assert.equal(m.cp, '35700');
});

test('FNSimple : lot trouvé, marché classé', () => {
  const m = un('peintre', '26-121606');
  assert.deepEqual(m.lots, ['PEINTURE - REVETEMENTS MURAUX']);
  assert.equal(m.classe, true);
});

test('second métier : mêmes avis, autres lots', () => {
  assert.deepEqual(un('electricien', '26-111665').lots, ['ELECTRICITE / CFO / CFA', 'ELECTRICITE / COURANTS FAIBLES']);
  assert.deepEqual(un('electricien', '26-118651').lots, ['ELECTRICITE']);
  assert.equal(un('electricien', '26-118651').classe, true);
  assert.deepEqual(un('electricien', '26-121606').lots, ['EQUIPEMENTS CVC ET ELECTRICITE']);
  assert.equal(un('electricien', '26-121606').classe, false);
  assert.equal(un('peintre', '26-123605'), undefined);
  assert.equal(un('electricien', '26-123605').cp, '22480'); // code postal écrit au milieu d'une phrase
});

test('peinture routière et charpente métallique : pas un travail de peintre en bâtiment', () => {
  assert.equal(un('peintre', '26-110254'), undefined);
  assert.equal(un('peintre', '26-114536'), undefined);
  // Ici le marquage au sol est écarté, mais le vrai lot de peinture du même marché est gardé
  assert.deepEqual(un('peintre', '26-114883').lots, ['Plâtrerie peinture plafond']);
});

test('exclusions du peintre, une par une (lots fabriqués)', () => {
  assert.deepEqual(lotsPour('peintre', 'Peinture intérieure'), ['Peinture intérieure']);
  for (const intitule of ['Peinture anticorrosion', 'Peinture anti-corrosion', 'Peinture et signalisation', 'Marquage et peinture au sol', 'Peinture routière', 'Voirie, peinture',
    'Peinture sur charpente métallique', 'Peinture de la charpente', 'Peinture des pieux']) assert.equal(lotsPour('peintre', intitule), undefined, intitule);
});

test('exclusions de l\'électricien, une par une (lots fabriqués)', () => {
  assert.deepEqual(lotsPour('electricien', 'Électricité courants forts'), ['Électricité courants forts']);
  for (const intitule of ['Électricité et éclairage public', 'Fourniture d\'électricité', 'Production d\'électricité photovoltaïque', 'Réseau d\'électricité', 'Réseaux publics d\'électricité',
    'Électricité haute tension']) assert.equal(lotsPour('electricien', intitule), undefined, intitule);
});

test('macro-lot de plus de 140 caractères : retenu, et réduit au passage utile', () => {
  const m = un('peintre', '26-123141'); // FNSimple
  assert.equal(m.lots.length, 1);
  assert.match(m.lots[0], /^….* - Peinture$/);
  assert.ok(m.lots[0].length <= 122);
  assert.match(un('peintre', '26-119478').lots[0], /^….*peinture et revêtements muraux$/); // eForms : lot « Parachèvement », peinture citée dans sa description
  // Un intitulé court est toujours préféré, et les exclusions valent aussi pour un texte long
  const long = 'Cloisons, doublages, plafonds suspendus, menuiseries intérieures, '.repeat(3) + 'peinture';
  assert.deepEqual(lotsPour('peintre', `Lot 4 - Peinture\n${long}`), ['Lot 4 - Peinture']);
  assert.equal(lotsPour('peintre', long + ' routière'), undefined);
});

test('longue phrase hors de la liste des lots : ignorée', () => {
  const donnees = JSON.stringify({ description: 'Le bâtiment a été rénové en plusieurs phases depuis sa construction, '.repeat(3) + 'peinture comprise' });
  assert.deepEqual(trouver('peintre', [{ ...avis('26-118651'), descripteur_libelle: [], donnees }]), []);
});

test('critère de choix qui cite l\'électricité : pas un lot', () => {
  assert.match(avis('26-115818').donnees, /d'électricité/);
  assert.equal(un('electricien', '26-115818'), undefined);
});

test('relance d\'un seul lot : les autres lots du chantier, cités dans le texte, sont ignorés', () => {
  assert.match(avis('26-117053').donnees, /LOT 12 - Peinture/);
  assert.equal(un('peintre', '26-117053'), undefined);
  assert.equal(un('electricien', '26-117053'), undefined);
});

test('date limite : quatre jours suffisent, trois non', () => {
  assert.equal(un('peintre', '26-111665', '2027-01-04T06:00:00Z').jours, 4);
  assert.equal(un('peintre', '26-111665', '2027-01-05T06:00:00Z'), undefined);
  // 23 h 30 UTC le 3 janvier, c'est déjà le 4 à Paris
  assert.equal(un('peintre', '26-111665', '2027-01-03T23:30:00Z').jours, 4);
});

test('rectificatif eForms : il remplace l\'avis initial', () => {
  const r = trouver('electricien', [avis('26-114281'), avis('26-121988')]);
  assert.deepEqual(r.map((m) => [m.id, m.limite]), [['26-121988', '2027-01-21']]);
  assert.equal(r[0].lusTotal, 1);
});

test('rectificatif eForms : le remplacement ne dépend pas du titre', () => {
  const r = trouver('electricien', [avis('26-114281'), avis('26-121988', { objet: 'Titre corrigé' })]);
  assert.deepEqual(r.map((m) => m.id), ['26-121988']);
});

test('rectificatif FNSimple : l\'avis initial est gardé et signalé', () => {
  const [m] = trouver('electricien', [avis('26-122897'), avis('26-113985')]);
  assert.equal(m.id, '26-113985');
  assert.equal(m.limite, '2027-01-05'); // la nouvelle date, le 12, n'existe qu'en texte libre
  assert.match(m.rectificatif, /26-122897$/);
  assert.equal(m.cp, '35704'); // et non 90422, le numéro de boîte postale
  // Une date trop proche a pu être repoussée : on montre quand même l'avis rectifié
  assert.equal(trouver('electricien', [avis('26-122897'), avis('26-113985')], '2027-01-03T06:00:00Z').length, 1);
  assert.equal(trouver('electricien', [avis('26-113985')], '2027-01-03T06:00:00Z').length, 0);
});

test('annulation : l\'avis initial disparaît (avis d\'annulation fabriqué)', () => {
  const annulation = avis('26-117821', { idweb: '26-120000', nature: 'ANNULATION', etat: 'INITIAL' });
  assert.equal(trouver('peintre', [avis('26-114282')]).length, 1);
  assert.equal(trouver('peintre', [annulation, avis('26-114282')]).length, 0);
});

test('même marché publié deux fois : le numéro d\'avis est comparé comme un nombre', () => {
  const r = trouver('peintre', [avis('26-111665'), avis('26-111665', { idweb: '26-91769' })]);
  assert.deepEqual(r.map((m) => m.id), ['26-111665']);
});

test('lieu : chantier loin de l\'acheteur, et adresse hors des départements de l\'avis', () => {
  assert.equal(un('peintre', '26-112336').recherche, 'Bouguenais 44344'); // acheteur à Marne-la-Vallée
  assert.equal(un('peintre', '26-121417').cp, ''); // première adresse de l'avis en Isère, marché en Maine-et-Loire
});

test('réponse vide ou avis illisible : pas d\'erreur', () => {
  assert.deepEqual(trouver('peintre', []), []);
  assert.deepEqual(trouver('peintre', [{ ...avis('26-111665'), donnees: '{' }]), []);
});

// ---- Second nœud : note et email ----
const ville = (city, postcode, lon, lat) => ({ features: [{ properties: { city, postcode }, geometry: { coordinates: [lon, lat] } }] });
function noter(marches, lieux, connus = [{}], metier = 'peintre') {
  return executer(noeud('noter-classer.js', metier), connus, { 'Trouver les lots': marches, 'Situer les marchés': lieux })[0];
}
const TRELIVAN = ville('Trélivan', '22100', -2.1169, 48.4316);

test('note sur 100 : distance, délai et lot', () => {
  const [m] = noter(trouver('peintre', [avis('26-111665')]), [TRELIVAN]).retenus;
  assert.equal(m.km, 60); // Saint-Brieuc - Trélivan, vol d'oiseau + 25 %
  assert.equal(m.note, 35 + 24 + 25); // moins de 60 km, 14 jours, lot nommé
});

test('note sur 100 : tous les seuils (marché fabriqué)', () => {
  const [base] = trouver('peintre', [avis('26-111665')]);
  const note = (changements, lieu = TRELIVAN) => noter([{ ...base, ...changements }], [lieu])?.retenus[0]?.note;
  const auNord = (km) => ville('Fictive', '22100', -2.7603, 48.5141 + km / 1.25 / 111.195); // un degré de latitude = 111,195 km
  const fixe = { jours: 21, lots: ['Peinture'] };
  assert.deepEqual([35, 36, 60, 61, 90, 91, 100].map((km) => note(fixe, auNord(km))), [100, 90, 90, 77, 77, 67, 67]);
  assert.equal(note(fixe, {}), 10 + 30 + 25); // lieu inconnu
  assert.deepEqual([21, 20, 14, 13, 7, 6].map((jours) => note({ jours })), [90, 84, 84, 72, 72, 64]);
  assert.equal(note({ jours: 21, lots: [] }), 35 + 30 + 8); // classé dans la rubrique, sans lot repéré
});

test('email : huit marchés au plus', () => {
  const [m] = trouver('peintre', [avis('26-111665')]);
  const r = noter(Array.from({ length: 10 }, (_, i) => ({ ...m, id: `26-${i}` })), Array(10).fill(TRELIVAN));
  assert.equal(r.retenus.length, 8);
  assert.match(r.sujet, /: 8 à regarder/);
  assert.equal(r.bilan.trouves, 10);
});

test('tous les marchés hors rayon : aucun email', () => {
  const marches = trouver('peintre', [avis('26-112336')]);
  assert.equal(marches.length, 1);
  assert.equal(noter(marches, [ville('Bouguenais', '44340', -1.6187, 47.1775)]), undefined);
});

test('email : trié par note, hors rayon écarté, lieu inconnu gardé', () => {
  const marches = trouver('peintre', [avis('26-112336'), avis('26-121417'), avis('26-111665')]);
  const r = noter(marches, [ville('Bouguenais', '44340', -1.6187, 47.1775), {}, TRELIVAN]);
  assert.deepEqual(r.retenus.map((m) => m.ref), ['26-111665', '26-121417']);
  assert.equal(r.retenus[1].km, -1);
  assert.match(r.html, /Lieu à vérifier/);
  assert.deepEqual(r.bilan, { lus: 3, trouves: 3, caches: 2 });
  assert.equal(r.destinataire, 'artisan@example.com');
});

test('géocodage : une réponse dans un autre département est refusée', () => {
  const [m] = noter(trouver('peintre', [avis('26-111665')]), [ville('Trélivan', '35000', -1.68, 48.11)]).retenus;
  assert.equal(m.km, -1);
});

test('mémoire : un marché déjà envoyé n\'est plus annoncé comme nouveau', () => {
  const marches = trouver('peintre', [avis('26-111665')]);
  assert.match(noter(marches, [TRELIVAN]).sujet, /dont 1 jamais vu$/);
  const r = noter(marches, [TRELIVAN], [{ ref: '26-111665' }]);
  assert.match(r.sujet, /dont 0 jamais vu$/);
  assert.doesNotMatch(r.html, /Nouveau/);
});

test('email : rectificatif signalé, textes extérieurs échappés', () => {
  const [m] = trouver('peintre', [avis('26-117821'), avis('26-114282')]);
  const balise = (champ) => `<img src=${champ}>`;
  const r = noter([{ ...m, objet: balise('objet'), lots: [balise('lot')], acheteur: balise('acheteur'), dossier: 'javascript:alert(1)' }], [ville(balise('commune'), m.cp, -2.7603, 48.5141)]);
  assert.match(r.html, /Avis rectifié depuis/);
  for (const champ of ['objet', 'lot', 'acheteur', 'commune']) assert.ok(r.html.includes(`&lt;img src=${champ}&gt;`), champ);
  assert.doesNotMatch(r.html, /<img|javascript:/);
});
