// Compte les verdicts des fichiers relus. Usage : node mesure/compter.js
const fs = require('fs'), path = require('path');

for (const fichier of fs.readdirSync(__dirname).filter((f) => f.startsWith('relecture-'))) {
  const lignes = fs.readFileSync(path.join(__dirname, fichier), 'utf8').trim().split(/\r?\n/).slice(1);
  const verdicts = {};
  for (const l of lignes) { const verdict = l.slice(1, -1).split('";"')[4]; verdicts[verdict] = (verdicts[verdict] || 0) + 1; }
  console.log(`${fichier} : ${lignes.length} avis,`, Object.entries(verdicts).map(([v, n]) => `${v} ${n}`).join(', '));
}
