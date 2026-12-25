// Vérifie les fichiers versionnés : workflows à jour, sans secret, et extraits anonymisés.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { RACINE, lire, metiers } = require('../outils/charger');
const { construire, enTexte } = require('../outils/construire');

for (const metier of metiers()) {
  test(`veille-${metier}.json correspond au code`, () => {
    assert.equal(lire(`workflows/veille-${metier}.json`), enTexte(construire(metier)), 'lancer : node outils/construire.js');
  });

  test(`veille-${metier}.json : structure`, () => {
    const w = JSON.parse(lire(`workflows/veille-${metier}.json`));
    const noms = w.nodes.map((n) => n.name);
    assert.equal(w.active, false);
    assert.equal(new Set(noms).size, noms.length);
    assert.ok(w.nodes.every((n) => !n.credentials), 'aucun identifiant de compte');
    assert.ok(w.nodes.every((n) => !/webhook/i.test(n.type)), 'aucun point d\'entrée réseau');
    assert.equal(w.nodes.find((n) => n.type.endsWith('scheduleTrigger')).disabled, true);

    // Chaque nœud est relié, et chaque nœud cité dans le code existe
    const cibles = Object.values(w.connections).flatMap((c) => c.main.flat().map((l) => l.node));
    for (const nom of [...Object.keys(w.connections), ...cibles]) assert.ok(noms.includes(nom), nom);
    for (const n of w.nodes) if (!/Trigger$/.test(n.type)) assert.ok(cibles.includes(n.name), `${n.name} n'est pas relié`);
    for (const n of w.nodes.filter((x) => x.parameters.jsCode)) {
      assert.doesNotMatch(n.parameters.jsCode, /#inclure/);
      for (const [, cite] of n.parameters.jsCode.matchAll(/\$\('([^']+)'\)/g)) assert.ok(noms.includes(cite), cite);
      new Function('$input', '$', n.parameters.jsCode); // syntaxe valide
    }
  });
}

// Échoue exprès dès que code/_reglages.js contient une vraie adresse : elle ne doit pas être publiée
test('aucune coordonnée réelle dans le dépôt', () => {
  const fichiers = fs.readdirSync(RACINE, { recursive: true }).map(String)
    .filter((f) => !/^(\.git|node_modules)([\\/]|$)/.test(f) && fs.statSync(path.join(RACINE, f)).isFile());
  assert.ok(fichiers.length > 20);
  for (const f of fichiers) {
    const texte = lire(f);
    for (const [adresse] of texte.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)) assert.match(adresse, /@example\.com$/, `vraie adresse dans ${f}, à retirer avant de publier`);
    for (const [numero] of texte.matchAll(/(?<!\d)(?:\+33 ?|0)[1-9](?:[ .]?\d{2}){4}(?!\d)/g)) assert.match(numero, /^06 39 98 /, `vrai numéro dans ${f}, à retirer avant de publier`);
  }
});
