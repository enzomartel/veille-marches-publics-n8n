// Les expressions sont testées sur un texte en minuscules, sans accent ni tiret (voir sansAccent).
const METIER = {
  nom: 'peintre',
  entreprise: 'Peinture Démo',
  libelle: 'peinture ou ravalement',
  mots: /\bpeintures?\b|\bravalements?\b|\brevetements? mura/,
  // Une ligne qui contient aussi l'un de ces mots n'est pas un travail de peintre en bâtiment
  exclus: /anti ?corrosion|signalisation|marquage|routiere|voirie|charpente metallique|peinture (de )?(la )?charpente|pieu/,
  // Rubriques du BOAMP qui classent déjà l'avis dans le métier
  rubriques: /peinture|ravalement/,
};
