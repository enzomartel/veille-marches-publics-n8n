Français | [English](README.en.md)

# Veille des marchés publics pour un artisan

Un marché « Réhabilitation d'une école » contient souvent un lot peinture. Mais au BOAMP, le journal officiel des marchés publics, il peut n'être classé que dans « Bâtiment » : un peintre qui surveille la rubrique « Peinture » ne le voit pas.

Ce workflow n8n lit chaque matin les avis de travaux en entier, y retrouve le lot de l'artisan, situe le chantier, note le marché sur 100 et envoie un email avec les meilleurs. Il utilise des données ouvertes, des règles explicites et aucun modèle d'IA.

**Mesuré le 25/12/2026 en Bretagne, pour un peintre :** 86 avis en cours, 16 avec un lot peinture ou ravalement repéré, dont 10 absents des rubriques Peinture et Ravalement. [Méthode et réserves](#mesure).

Projet de démonstration : l'entreprise « Peinture Démo » est fictive et l'outil n'a pas de client réel.

Extrait des résultats de ce jour-là, départ de Saint-Brieuc :

| Note | Distance | Lot trouvé | Marché |
|---|---|---|---|
| 100 | 1 km | 04 : Peinture | Plateau technique de cardiologie, hôpital de Saint-Brieuc |
| 71 | 82 km | Lot 16 - Peinture | Établissement médico-social à Carhaix (avis rectifié) |
| 71 | 62 km | PEINTURE | Reconstruction d'une école maternelle à Trélivan |

## Ce qui est intéressant techniquement

- **Trois formats aux structures différentes.** Selon l'avis, les données suivent le standard européen eForms, le format MAPA ou le format FNSimple. Le code parcourt tout l'arbre JSON au lieu d'écrire trois lecteurs.
- **Les relances.** Un avis qui relance le seul lot 3 cite parfois les 24 lots du chantier, peinture comprise. Dans ce cas, seule la liste officielle des lots est lue.
- **Les rectificatifs.** Un rectificatif eForms remplace l'avis initial. Un rectificatif FNSimple ne donne la nouvelle date qu'en texte libre : l'avis initial est gardé, avec un avertissement et un lien.
- **Les macro-lots.** Un lot unique énumère parfois dix métiers. L'email n'en montre que le passage utile.
- **Les faux positifs.** « Peinture » désigne aussi le marquage routier ou la protection d'une charpente métallique. Chaque métier a sa liste d'exclusions.
- **Du code n8n testable.** Les nœuds sont écrits dans de vrais fichiers, testés hors de n8n, puis assemblés en JSON importable.

## Architecture

```mermaid
flowchart LR
  M[Lancer à la main] --> P
  H["Chaque matin à 7h<br/>(désactivé)"] -.-> P
  P[Préparer la mémoire] --> L[Lire les marchés officiels]
  L --> T[Trouver les lots]
  T --> S[Situer les marchés]
  S --> V[Lire les marchés déjà vus]
  V --> N[Noter et classer]
  N --> E[Envoyer la sélection]
  E --> U[Un marché par ligne]
  U --> R[Retenir les marchés vus]
  B[(API BOAMP)] --> L
  G[(Géocodage data.geopf.fr)] --> S
  D[(Table n8n)] --> V
  R --> D
```

| Dossier | Contenu |
|---|---|
| `metiers/` | un fichier par métier : mots cherchés, exclusions, rubriques du BOAMP |
| `code/` | les deux nœuds de code, les réglages et les fonctions communes |
| `outils/` | assemblage des workflows, exécution hors de n8n |
| `workflows/` | les fichiers à importer dans n8n, générés |
| `tests/` | tests, réglages figés et extraits d'avis |
| `mesure/` | script de mesure et avis relus |

## Choix techniques

- **Des règles plutôt qu'un modèle de langage.** Les intitulés de lots sont courts et répétitifs. Une règle s'explique, se teste et donne toujours le même résultat.
- **Une note simple.** Distance (45 points), délai de réponse (30), lot nommé dans l'avis (25). Les seuils sont arbitraires et à ajuster avec l'artisan.
- **Le doute est montré.** Un lieu introuvable s'affiche « Lieu à vérifier », et une réponse du géocodeur dans un autre département est refusée.
- **La mémoire est écrite après l'envoi.** Si l'email échoue, les marchés restent « nouveaux » le lendemain.

## Installation

Il faut Node.js 22 ou plus et une instance n8n qui dispose des tables de données (nœud Data Table). Il n'y a aucune dépendance npm.

1. Régler `code/_reglages.js` : adresse de destination (`EMAIL_ARTISAN`), commune de départ avec sa latitude et sa longitude (`BASE`), départements (`DEPARTEMENTS`), nom de la zone affiché dans l'email (`ZONE`), rayon (`RAYON_KM`).
2. Lancer `node outils/construire.js`.
3. Importer `workflows/veille-peintre.json` dans n8n.
4. Choisir un compte Gmail dans le nœud « Envoyer la sélection ».
5. Lancer à la main pour vérifier, puis activer le nœud « Chaque matin à 7h » et le workflow. Le lancement à la main n'a pas encore été testé, voir [Essai dans n8n](#essai-dans-n8n).

**Autre métier :** copier `metiers/peintre.js`, changer les mots, puis relancer l'étape 2. `metiers/electricien.js` est fourni comme second exemple.

## Tests

```
npm test
```

Les tests n'utilisent ni réseau, ni n8n, et la date est figée. Ils portent sur 20 extraits réels du BOAMP, réduits, où les contacts sont remplacés par des valeurs fictives, et sur quelques avis fabriqués, signalés dans le code. Ils couvrent les trois formats, les deux métiers, les relances, les macro-lots, les rectificatifs, les dates limites, les exclusions, la note et l'email. Ils vérifient aussi que les JSON versionnés correspondent au code et ne contiennent aucun identifiant de compte.

Ils ont leurs propres réglages (`tests/reglages-figes.js`) : modifier `code/_reglages.js` ne les perturbe pas. Une seule exception, voulue : « aucune coordonnée réelle dans le dépôt » échoue dès qu'une vraie adresse y est écrite, pour éviter de la publier.

### Essai dans n8n

Le 25/12/2026, les deux workflows ont tourné de bout en bout dans une instance n8n 2.50.20 locale et vierge, deux fois de suite : la seconde fois, aucun marché n'était annoncé comme nouveau. Pour cet essai, le nœud d'envoi était neutralisé et la planification réglée sur deux minutes. Un second essai le même jour, dans n8n 2.45.5, a porté sur la version actuelle du code, corrections comprises : le lancement manuel était remplacé par un webhook et Gmail par un récepteur local, avec le même résultat. Deux choses n'ont pas été vérifiées dans n8n :

- **Le lancement à la main depuis l'interface.** L'essai avec la commande `n8n execute` a échoué, car elle ne charge pas les tables de données.
- **L'envoi réel par Gmail.**

## Mesure

`node mesure/mesurer.js peintre` relit les avis du moment et refait le comptage. Relevés du 25/12/2026 :

| | Peintre, Bretagne | Peintre, Pays de la Loire | Électricien, Bretagne |
|---|---|---|---|
| Avis de travaux en cours | 86 | 107 | 86 |
| Avis retenus | 18 | 24 | 25 |
| Avec un lot du métier repéré | 16 | 23 | 23 |
| **dont non classés dans la rubrique du métier** | **10** | **14** | **17** |
| Relecture : lot pour ce métier | 14 | 13 | 21 |
| Relecture : lot partagé avec d'autres métiers | 3 | 10 | 4 |
| Relecture : indéterminable | 1 | 1 | 0 |
| Relecture : faux positif | 0 | 0 | 0 |

Les avis retenus ont été relus un par un, à partir du texte publié et non du dossier complet. Cette relecture a été faite avec un assistant IA (Claude). Chaque verdict et son motif sont dans `mesure/relecture-*.csv`, et `node mesure/compter.js` refait les totaux.

La lecture des macro-lots a été ajoutée après cette relecture. La mesure relancée le même jour redonne exactement les mêmes avis et les mêmes lots : aucun de ces trois relevés ne contient un lot qui cite le métier dans un texte de plus de 140 caractères. La précision de cette règle n'est donc pas mesurée.

À lire avec prudence :

- **L'absence de faux positif est optimiste.** La première version en avait un en Bretagne (avis 26-122480), sur 19 avis retenus pour le peintre et 26 pour l'électricien. La règle sur les relances a été ajoutée ensuite, puis mesurée sur les mêmes avis. D'autres exclusions ont été réglées sur des avis de toute la France : les Pays de la Loire ne sont donc pas un échantillon vierge.
- **« Non classé » ne veut pas dire introuvable.** Sur les 10 avis bretons du peintre, 8 sont classés dans « Bâtiment » ou « Tous corps d'état ». Il faudrait ouvrir chaque avis de ces rubriques pour y voir le lot.
- **Le rappel n'est pas mesuré.** Pour le peintre, les avis écartés dont la date limite était à quatre jours ou plus (67 et 82) ont été parcourus : objet, début des descriptions, intitulés des lots. Un seul semble manqué (26-120427, une église dont les peintures ne sont citées que dans une longue phrase). Quelques lots de façade restent discutables. Un lot absent du texte de l'avis reste invisible.
- Deux avis figurent dans les deux régions, et les effectifs sont petits.

## Limites

- Seul le BOAMP est lu. Les petits marchés publiés ailleurs n'y sont pas.
- Un marché rectifié au format FNSimple n'apparaît plus si sa date limite initiale est passée, même si elle a été repoussée. Exemple du 25/12/2026 : l'avis 26-112628, avec un lot peinture, reporté du 17/12/2026 au 08/01/2027. Le projet voisin [boamp-mcp](https://github.com/enzomartel/boamp-mcp), un serveur MCP pour assistants IA, lit ces reports.
- Un texte de plus de 140 caractères n'est lu que s'il vient de la liste officielle des lots. Un métier cité seulement dans une longue description générale est donc manqué, sauf si l'avis est classé dans sa rubrique.
- Le second libellé affiché n'est pas toujours un lot : pour l'avis 26-120702, c'est une obligation de formation liée au lot 5.
- Les distances sont approchées : vol d'oiseau plus 25 %. Sans lieu de chantier précis, c'est l'adresse de l'acheteur qui compte.
- Au-delà de 500 avis (5 pages), la suite n'est pas lue par le workflow.
- Aucun email ne part si aucun marché n'est à retenir. Sinon, la sélection est renvoyée chaque matin, même sans nouveauté : seuls les marchés jamais envoyés portent la mention « Nouveau ».

Données : [BOAMP](https://boamp-datadila.opendatasoft.com/explore/dataset/boamp/), publiées par la DILA. Géocodage : [Géoplateforme de l'IGN](https://data.geopf.fr/geocodage/).
