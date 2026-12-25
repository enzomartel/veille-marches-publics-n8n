// Assemble le code d'un nœud n8n, et permet de l'exécuter hors de n8n (tests et mesure).
const fs = require('fs'), path = require('path');

const RACINE = path.join(__dirname, '..');
const lire = (fichier) => fs.readFileSync(path.join(RACINE, fichier), 'utf8').replace(/\r\n/g, '\n');

// Un nœud Code de n8n ne peut pas importer de fichier : les parties communes sont recopiées à la place des lignes //#inclure
function assembler(fichier, metier, reglages = 'code/_reglages.js') {
  const parties = { reglages, metier: `metiers/${metier}.js`, commun: 'code/_commun.js' };
  return lire('code/' + fichier).replace(/^\/\/#inclure (\w+)\n/gm, (_, nom) => lire(parties[nom]));
}

// Remplace new Date() par un instant fixe ; les autres usages de Date ne changent pas
const horlogeFigee = (iso) => class extends Date {
  constructor(...args) { super(...(args.length ? args : [iso])); }
  static now() { return Date.parse(iso); }
};

// Imite ce que n8n fournit à un nœud Code : $input, et $('Nom du nœud') pour les nœuds précédents
const items = (liste) => ({ all: () => liste.map((json) => ({ json })), first: () => ({ json: liste[0] }) });
function executer(code, entree, noeuds = {}, horloge = Date) {
  const noeud = (nom) => { if (!noeuds[nom]) throw new Error('nœud absent : ' + nom); return items(noeuds[nom]); };
  return new Function('$input', '$', 'Date', code)(items(entree), noeud, horloge).map((i) => i.json);
}

const metiers = () => fs.readdirSync(path.join(RACINE, 'metiers')).map((f) => path.basename(f, '.js')).sort();

module.exports = { RACINE, lire, assembler, executer, horlogeFigee, metiers };
