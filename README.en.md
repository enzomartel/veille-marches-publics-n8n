[Français](README.md) | English

# Public tender watch for a tradesperson

A tender called "School renovation" often includes a painting lot. But in BOAMP, the French official journal of public procurement, it may only be filed under "Building": a painter who watches the "Painting" category never sees it.

Every morning, this n8n workflow reads construction notices in full, finds the lot that matches the trade, locates the site, scores the tender out of 100 and emails the best ones. It uses open data, explicit rules and no AI model.

**Measured on 25 December 2026 in Brittany, for a painter:** 86 open notices, 16 with a painting or façade renovation lot found, 10 of which are missing from the Painting and Façade renovation categories. [Method and caveats](#measurement).

This is a demonstration project: the company "Peinture Démo" is fictional and the tool has no real customer.

Code, comments and data are in French.

Sample of that day's results, starting from Saint-Brieuc:

| Score | Distance | Lot found | Tender |
|---|---|---|---|
| 100 | 1 km | 04 : Peinture | Cardiology unit, Saint-Brieuc hospital |
| 71 | 82 km | Lot 16 - Peinture | Care facility in Carhaix (corrected notice) |
| 71 | 62 km | PEINTURE | Rebuilding of a nursery school in Trélivan |

## What is technically interesting

- **Three formats with different structures.** Depending on the notice, data follows the European eForms standard, the MAPA format or the FNSimple format. The code walks the whole JSON tree instead of using three separate parsers.
- **Relaunched lots.** A notice that relaunches only lot 3 may still list all 24 lots of the project, painting included. In that case, only the official list of lots is read.
- **Corrections.** An eForms correction replaces the original notice. An FNSimple correction only gives the new deadline in free text: the original notice is kept, with a warning and a link.
- **Macro-lots.** A single lot sometimes lists ten trades. The email only shows the relevant passage.
- **False positives.** "Peinture" also means road marking or the protection of steel frames. Each trade has its own exclusion list.
- **Testable n8n code.** Nodes are written in real files, tested outside n8n, then assembled into importable JSON.

## Architecture

```mermaid
flowchart LR
  M[Manual start] --> P
  H["Every morning at 7<br/>(disabled)"] -.-> P
  P[Prepare memory] --> L[Read official notices]
  L --> T[Find lots]
  T --> S[Locate tenders]
  S --> V[Read tenders already seen]
  V --> N[Score and rank]
  N --> E[Send selection]
  E --> U[One tender per row]
  U --> R[Remember tenders seen]
  B[(BOAMP API)] --> L
  G[(data.geopf.fr geocoding)] --> S
  D[(n8n table)] --> V
  R --> D
```

Node names are translated here; they are in French in the workflow.

| Folder | Content |
|---|---|
| `metiers/` | one file per trade: words to find, exclusions, BOAMP categories |
| `code/` | the two code nodes, settings and shared functions |
| `outils/` | workflow assembly, execution outside n8n |
| `workflows/` | generated files to import into n8n |
| `tests/` | tests, frozen settings and sample notices |
| `mesure/` | measurement script and reviewed notices |

## Technical choices

- **Rules rather than a language model.** Lot titles are short and repetitive. A rule can be explained, tested, and always gives the same result.
- **A simple score.** Distance (45 points), time left to reply (30), lot named in the notice (25). The thresholds are arbitrary and should be tuned with the user.
- **Doubt is shown.** An unknown location is displayed as "Lieu à vérifier" (location to be checked), and a geocoder answer in another department is rejected.
- **Memory is written after sending.** If the email fails, the tenders are still "new" the next day.

## Installation

You need Node.js 22 or later and an n8n instance that supports data tables (Data Table node). There are no npm dependencies.

1. Edit `code/_reglages.js`: recipient (`EMAIL_ARTISAN`), home town with its latitude and longitude (`BASE`), departments (`DEPARTEMENTS`), area name shown in the email (`ZONE`), radius (`RAYON_KM`).
2. Run `node outils/construire.js`.
3. Import `workflows/veille-peintre.json` into n8n.
4. Select a Gmail account in the "Envoyer la sélection" node.
5. Run it manually to check, then enable the "Chaque matin à 7h" node and the workflow. The manual start has not been tested yet, see [Trial run in n8n](#trial-run-in-n8n).

**Another trade:** copy `metiers/peintre.js`, change the words, then run step 2 again. `metiers/electricien.js` (electrician) is provided as a second example.

## Tests

```
npm test
```

Tests use neither the network nor n8n, and the date is frozen. They run on 20 real BOAMP extracts, shortened, with contact details replaced by fictional ones, and on a few made-up notices, flagged in the code. They cover the three formats, both trades, relaunched lots, macro-lots, corrections, deadlines, exclusions, the score and the email. They also check that the committed JSON files match the code and contain no account credentials.

They have their own settings (`tests/reglages-figes.js`), so editing `code/_reglages.js` does not break them. There is one deliberate exception: "aucune coordonnée réelle dans le dépôt" (no real contact details in the repository) fails as soon as a real address is written there, to avoid publishing it.

### Trial run in n8n

On 25 December 2026, both workflows ran end to end in a fresh local n8n 2.50.20 instance, twice in a row: the second time, no tender was reported as new. For this trial, the sending node was disabled and the schedule set to two minutes. A second trial the same day, in n8n 2.45.5, covered the current version of the code, fixes included: the manual start was replaced by a webhook and Gmail by a local receiver, with the same result. Two things have not been checked in n8n:

- **The manual start from the interface.** The attempt with the `n8n execute` command failed because it does not load data tables.
- **Real sending through Gmail.**

## Measurement

`node mesure/mesurer.js peintre` reads the current notices and counts again. Results on 25 December 2026:

| | Painter, Brittany | Painter, Pays de la Loire | Electrician, Brittany |
|---|---|---|---|
| Open construction notices | 86 | 107 | 86 |
| Notices selected | 18 | 24 | 25 |
| With a lot found for the trade | 16 | 23 | 23 |
| **of which not filed under the trade's category** | **10** | **14** | **17** |
| Review: lot for this trade | 14 | 13 | 21 |
| Review: lot shared with other trades | 3 | 10 | 4 |
| Review: cannot tell | 1 | 1 | 0 |
| Review: false positive | 0 | 0 | 0 |

Selected notices were reviewed one by one, from the published text and not the full tender documents. This review was done with an AI assistant (Claude). Each verdict and its reason are in `mesure/relecture-*.csv`, and `node mesure/compter.js` recomputes the totals.

Macro-lot reading was added after this review. Running the measurement again the same day returned exactly the same notices and lots: none of these three samples has a lot that mentions the trade in a text longer than 140 characters. The precision of that rule is therefore not measured.

Read with caution:

- **Zero false positives is optimistic.** The first version had one in Brittany (notice 26-122480), out of 19 notices selected for the painter and 26 for the electrician. The rule on relaunched lots was added afterwards, then measured on the same notices. Other exclusions were tuned on notices from all over France, so Pays de la Loire is not an untouched sample.
- **"Not filed" does not mean impossible to find.** Of the painter's 10 Breton notices, 8 are filed under "Building" or "All trades". You would have to open every notice in those categories to see the lot.
- **Recall is not measured.** For the painter, rejected notices with a deadline at least four days away (67 and 82) were skimmed: subject, start of the descriptions, lot titles. Only one seems to have been missed (26-120427, a church whose painting work is only mentioned in a long sentence). A few façade lots are debatable. A lot that is absent from the notice text remains invisible.
- Two notices appear in both regions, and the numbers are small.

## Limitations

- Only BOAMP is read. Small tenders published elsewhere are not included.
- A tender corrected in the FNSimple format disappears once its original deadline has passed, even if it was postponed. Example from 25 December 2026: notice 26-112628, with a painting lot, postponed from 17 December 2026 to 8 January 2027. The sister project [boamp-mcp](https://github.com/enzomartel/boamp-mcp), an MCP server for AI assistants, does read these postponements.
- Text longer than 140 characters is only read if it comes from the official list of lots. A trade mentioned only in a long general description is therefore missed, unless the notice is filed under its category.
- The second label shown is not always a lot: for notice 26-120702, it is a training obligation attached to lot 5.
- Distances are approximate: straight line plus 25%. Without a precise site location, the buyer's address is used.
- Beyond 500 notices (5 pages), the workflow does not read the rest.
- No email is sent if there is no tender to select. Otherwise, the selection is sent again every morning, even with nothing new: only tenders never sent before are marked "Nouveau" (new).

Data: [BOAMP](https://boamp-datadila.opendatasoft.com/explore/dataset/boamp/), published by DILA. Geocoding: [IGN Géoplateforme](https://data.geopf.fr/geocodage/).
