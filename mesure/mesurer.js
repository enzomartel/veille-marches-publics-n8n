// Lit les avis ouverts du moment et compte ceux qui contiennent un lot du métier sans être classés dans sa rubrique.
// Usage : node mesure/mesurer.js [métier] [départements] [fichier.csv]
//   node mesure/mesurer.js peintre 22,29,35,56 mesure/releve.csv
// Le CSV liste tous les avis retenus, avec deux colonnes vides (verdict, motif) à remplir en lisant chaque avis.
const fs = require('fs');
const { assembler, executer } = require('../outils/charger');
const { DEPARTEMENTS, URL_BOAMP, PAR_PAGE, PAGES_MAXI, parametres } = require('../outils/boamp');

async function telecharger(departements) {
  const pages = [];
  while (pages.length < PAGES_MAXI) {
    const reponse = await fetch(`${URL_BOAMP}?${new URLSearchParams({ ...parametres(departements), offset: pages.length * PAR_PAGE })}`);
    if (!reponse.ok) throw new Error(`BOAMP : erreur ${reponse.status}`);
    pages.push(await reponse.json());
    if (pages.at(-1).results.length < PAR_PAGE) break;
  }
  const lus = pages.reduce((n, p) => n + p.results.length, 0);
  if (lus < pages[0].total_count) console.log(`Attention : ${lus} avis lus sur ${pages[0].total_count}, relevé incomplet.`);
  return pages;
}

async function mesurer(metier = 'peintre', departements = DEPARTEMENTS.join(','), fichier) {
  const pages = await telecharger(departements.split(','));
  const retenus = executer(assembler('trouver-lots.js', metier), pages);
  const avecLot = retenus.filter((m) => m.lots.length);
  console.log(`${new Date().toISOString().slice(0, 16)} UTC, métier ${metier}, départements ${departements}`);
  console.log(`Avis de travaux en cours           : ${retenus[0]?.lusTotal ?? 'aucun avis retenu'}`);
  console.log(`Avis retenus                       : ${retenus.length}`);
  console.log(`  avec un lot du métier repéré     : ${avecLot.length}`);
  console.log(`    dont non classés dans la rubrique : ${avecLot.filter((m) => !m.classe).length}`);
  console.log(`  classés, sans lot repéré         : ${retenus.length - avecLot.length}`);
  if (!fichier) return;
  const cellule = (t) => `"${String(t).replace(/"/g, '""')}"`;
  const lignes = retenus.map((m) => [m.id, m.classe ? 'oui' : 'non', m.objet, m.lots.join(' // '), '', ''].map(cellule).join(';'));
  fs.writeFileSync(fichier, ['avis;classe_boamp;objet;lot_repere;verdict;motif', ...lignes].join('\n') + '\n');
  console.log(`Liste à relire : ${fichier}`);
}

mesurer(...process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
