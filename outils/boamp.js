// Requête envoyée à l'API publique du BOAMP : la même pour le workflow et pour la mesure.
const { lire } = require('./charger');

const DEPARTEMENTS = new Function(lire('code/_reglages.js') + ';return DEPARTEMENTS;')();
const URL_BOAMP = 'https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records';
const PAR_PAGE = 100, PAGES_MAXI = 5;

// Les rectificatifs simples n'ont pas de date limite : on les demande à part, sur 60 jours
const parametres = (departements = DEPARTEMENTS) => ({
  where: `code_departement in (${departements.map((d) => `"${d}"`).join(',')}) and type_marche="TRAVAUX" and (datelimitereponse>=now() or (nature in ("RECTIFICATIF","ANNULATION") and dateparution>=now(days=-60)))`,
  order_by: 'dateparution desc',
  limit: String(PAR_PAGE),
});

module.exports = { DEPARTEMENTS, URL_BOAMP, PAR_PAGE, PAGES_MAXI, parametres };
