// Assemble un workflow n8n par métier à partir de code/ et metiers/. Usage : node outils/construire.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { RACINE, assembler, metiers } = require('./charger');
const { URL_BOAMP, PAR_PAGE, PAGES_MAXI, parametres } = require('./boamp');

const COLONNES = { ref: 'string', objet: 'string', commune: 'string', km: 'number', limite: 'string', note: 'number', lot: 'string', url: 'string' };

function construire(metier) {
  // Identifiants stables : reconstruire sans rien changer redonne exactement le même fichier
  const identifiant = (texte) => crypto.createHash('sha256').update(`veille-marches/${metier}/${texte}`).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
  const noeud = (nom, type, version, x, y, parameters, options = {}) =>
    ({ id: identifiant(nom), name: nom, type: 'n8n-nodes-base.' + type, typeVersion: version, position: [x * 220, y * 180], parameters, ...options });
  const code = (nom, x, y, jsCode) => noeud(nom, 'code', 2, x, y, { jsCode });
  const requete = (url, params, options) => ({ url, sendQuery: true, queryParameters: { parameters: Object.entries(params).map(([name, value]) => ({ name, value })) }, options });

  const nomTable = `marches_vus_${metier}`;
  const table = { __rl: true, mode: 'name', value: nomTable };
  const colonnes = Object.entries(COLONNES);

  const noeuds = [
    noeud('Lancer à la main', 'manualTrigger', 1, 0, 0, {}),
    // Désactivée par défaut : à activer dans n8n quand l'adresse de destination a été réglée
    noeud('Chaque matin à 7h', 'scheduleTrigger', 1.2, 0, 1, { rule: { interval: [{ triggerAtHour: 7 }] } }, { disabled: true }),
    noeud('Préparer la mémoire', 'dataTable', 1.1, 1, 0, {
      resource: 'table', operation: 'create', tableName: nomTable,
      columns: { column: colonnes.map(([name, type]) => ({ name, type })) }, options: { createIfNotExists: true },
    }, { executeOnce: true }),
    noeud('Lire les marchés officiels', 'httpRequest', 4.2, 2, 0, requete(URL_BOAMP, parametres(), {
      timeout: 30000,
      pagination: { pagination: {
        paginationMode: 'updateAParameterInEachRequest',
        parameters: { parameters: [{ type: 'qs', name: 'offset', value: `={{ $pageCount * ${PAR_PAGE} }}` }] },
        paginationCompleteWhen: 'other', completeExpression: `={{ ($response.body.results || []).length < ${PAR_PAGE} }}`,
        limitPagesFetched: true, maxRequests: PAGES_MAXI,
      } },
    }), { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 }),
    code('Trouver les lots', 3, 0, assembler('trouver-lots.js', metier)),
    // Une commune introuvable ne doit pas bloquer la veille : le marché sort avec « lieu à vérifier »
    noeud('Situer les marchés', 'httpRequest', 4.2, 4, 0, requete('https://data.geopf.fr/geocodage/search', { q: '={{ $json.recherche }}', type: 'municipality', limit: '1' }, {
      timeout: 8000, batching: { batch: { batchSize: 5, batchInterval: 300 } },
    }), { onError: 'continueRegularOutput', alwaysOutputData: true }),
    noeud('Lire les marchés déjà vus', 'dataTable', 1.1, 5, 0, { resource: 'row', operation: 'get', dataTableId: table, matchType: 'allConditions', returnAll: true },
      { executeOnce: true, alwaysOutputData: true }),
    code('Noter et classer', 6, 0, assembler('noter-classer.js', metier)),
    noeud('Envoyer la sélection', 'gmail', 2.1, 7, 0, {
      sendTo: '={{ $json.destinataire }}', subject: '={{ $json.sujet }}', emailType: 'html', message: '={{ $json.html }}', options: { appendAttribution: false },
    }),
    // Après l'envoi : si l'email échoue, les marchés resteront « nouveaux » le lendemain
    code('Un marché par ligne', 8, 0, "return $('Noter et classer').first().json.retenus.map((json) => ({ json }));"),
    noeud('Retenir les marchés vus', 'dataTable', 1.1, 9, 0, {
      resource: 'row', operation: 'upsert', dataTableId: table, options: {}, matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'ref', condition: 'eq', keyValue: '={{ $json.ref }}' }] },
      columns: {
        mappingMode: 'defineBelow', matchingColumns: [], value: Object.fromEntries(colonnes.map(([n]) => [n, `={{ $json.${n} }}`])),
        schema: colonnes.map(([n, type]) => ({ id: n, displayName: n, required: false, defaultMatch: false, display: true, type, canBeUsedToMatch: true })),
      },
    }),
  ];

  const vers = (nom) => ({ main: [[{ node: nom, type: 'main', index: 0 }]] });
  const chaine = noeuds.map((n) => n.name).filter((n) => n !== 'Chaque matin à 7h');
  const connections = { 'Chaque matin à 7h': vers('Préparer la mémoire') };
  chaine.slice(0, -1).forEach((nom, i) => { connections[nom] = vers(chaine[i + 1]); });

  return { id: `veilleMarches${metier[0].toUpperCase()}${metier.slice(1)}`.slice(0, 36), name: `Veille marchés publics - ${metier}`, active: false, nodes: noeuds, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Paris' } };
}

const enTexte = (workflow) => JSON.stringify(workflow, null, 2) + '\n';

if (require.main === module) for (const metier of metiers()) {
  const workflow = construire(metier);
  fs.writeFileSync(path.join(RACINE, 'workflows', `veille-${metier}.json`), enTexte(workflow));
  console.log(`OK veille-${metier}.json : ${workflow.nodes.length} nœuds`);
}

module.exports = { construire, enTexte };
