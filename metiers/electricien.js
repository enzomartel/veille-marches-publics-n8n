// Les expressions sont testées sur un texte en minuscules, sans accent ni tiret (voir sansAccent).
const METIER = {
  nom: 'electricien',
  entreprise: 'Électricité Démo',
  libelle: 'électricité',
  mots: /\belectricite\b|\bcourants? (forts?|faibles?)\b|\bcfo\b|\bcfa\b/,
  // Une ligne qui contient aussi l'un de ces mots relève du réseau public ou de la fourniture d'énergie
  exclus: /eclairage public|fourniture d electricite|production d electricite|reseaux? (publics? )?d electricite|haute tension/,
  // Rubriques du BOAMP qui classent déjà l'avis dans le métier
  rubriques: /electricite/,
};
