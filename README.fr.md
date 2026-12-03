# Gladys xAI Grok

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-xai-grok?sort=semver)](https://github.com/William-De71/gladys-xai-grok/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-xai-grok/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-xai-grok/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![xAI Grok pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) qui fait tourner l’assistant de Gladys sur les **modèles Grok de xAI**, via l’API officielle de xAI (Responses API) et votre propre clé d’API. Une fois choisi dans Paramètres → Intelligence artificielle, Grok répond au chat, pilote vos appareils, crée des scènes, répond à l’action de scène « demander à l’IA » et rédige le résumé hebdomadaire — sans compte Gladys Plus : vous payez xAI directement, à l’usage. Une action de scène ajoute ce qui fait la réputation de Grok : des réponses tirées d’une **recherche en direct sur le web ou sur X**.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à xAI. **Pas encore testée avec une vraie clé xAI** : les requêtes suivent la référence officielle de l’API xAI, et les tests tournent contre une fausse API. Vos retours sont les bienvenus.

## Fonctionnalités

- **Fournisseur d’IA** (`type: "ai"`, Gladys 5.3+) : toutes les requêtes d’IA de Gladys partent vers Grok — le chat et ses appels d’outils, le routeur d’intention, l’action de scène « demander à l’IA », le résumé hebdomadaire.
- **Deux modèles** : un modèle de chat (Grok 4.7 par défaut) et un modèle de routeur rapide (Grok 4.3 sans raisonnement par défaut), ou tout autre identifiant de modèle Grok.
- **Niveau de raisonnement** du modèle du chat (aucun, faible, moyen, élevé), adapté à ce que chaque modèle accepte.
- **Raisonnement conservé** entre les appels d’outils d’un tour : les éléments de raisonnement chiffrés sont renvoyés, comme xAI le conseille.
- **Action de scène « demander avec recherche web ou X »** : une réponse courte en texte brut et ses sources, tirées du web, des messages de X ou des deux, au besoin limitées à certains sites ou comptes X.
- **Déclencheurs de scène** : l’assistant est en erreur (clé refusée, crédits ou plafond de dépenses, limite de requêtes, modèle indisponible, API injoignable) et répond de nouveau — une fois par panne.
- **Widget de tableau de bord** : requêtes, jetons et **coût facturé par xAI** du jour, coût du mois, jetons par jour sur 30 jours, modèles, dernière réponse et dernière erreur.
- Bouton **Tester la connexion** ; l’écran de configuration indique si xAI accepte la clé et les modèles.
- Requêtes envoyées avec le stockage coupé (`store: false`). Anglais, français, allemand et espagnol.

## Fonctionnement

![Architecture : Gladys parle au conteneur de l’intégration, qui parle à l’API xAI en HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "requête d’IA (format Chat Completions), action de scène, en WebSocket" --> I[conteneur gladys-xai-grok]
  I -- "réponse, résultat d’action, événements de scène, widget" --> G
  I -- "HTTPS POST /v1/responses" --> M[API xAI api.x.ai]
  I -- "HTTPS GET /v1/models/{id} (état, sans jeton)" --> M
```

Toute la boucle agentique (prompts, outils, historique, redimensionnement des images) reste dans Gladys ; l’intégration traduit chaque requête et sa réponse :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant M as xAI
  U->>G: « Allume le salon »
  G->>I: requête du routeur (purpose intent-classification)
  I->>M: Grok 4.3, raisonnement none
  M-->>I: « devices »
  I-->>G: réponse
  G->>I: requête de chat avec les outils des appareils, tool_choice required
  I->>M: Grok 4.7, tool_choice required, raisonnement low
  M-->>I: élément de raisonnement (chiffré) + function_call device_set_value
  I-->>G: réponse avec tool_calls (raisonnement gardé par l’intégration)
  G->>G: exécute l’outil, ajoute le résultat
  G->>I: requête de chat avec le résultat de l’outil
  I->>M: même modèle, raisonnement + function_call + function_call_output
  M-->>I: « Le salon est allumé. »
  I-->>G: texte seul
  G->>U: « Le salon est allumé. »
```

Pourquoi l’API Responses : Gladys parle le format Chat Completions, mais xAI garde Chat Completions comme API historique, et seule l’API Responses transporte le raisonnement chiffré de Grok entre les étapes d’un tour avec appels d’outils. La traduction gère : les messages en éléments `message` (developer devient system), les appels d’outils en éléments `function_call` et leurs résultats en `function_call_output` (appariés par `call_id`, un identifiant provisoire de Gladys remplacé par un identifiant stable, un appel resté sans résultat refermé), les images en data URL en `input_image`, les outils aplatis, `max_tokens` en `max_output_tokens` (texte visible seulement chez xAI), la réponse en une seule complétion avec l’usage et le coût. Une limite de requêtes ou une erreur 5xx est réessayée tant que le temps d’attente du cœur le permet (18 s pour le routeur, 110 s pour le chat), en respectant `Retry-After` ; un refus de facturation (plus de crédit, plafond de dépenses) échoue tout de suite.

**Éléments de raisonnement** : Grok renvoie son raisonnement chiffré (toujours avec Grok 4.7, avec `include: ["reasoning.encrypted_content"]` pour les autres), et xAI demande de le renvoyer avec les résultats des outils du même tour. Gladys ne garde que les champs Chat Completions : l’intégration mémorise donc ces éléments en mémoire, par identifiant d’appel d’outil, pendant six heures, et les remet en place. Un appel qu’elle n’a jamais vu (après un redémarrage, ou un historique fait par un autre fournisseur) part sans eux : c’est accepté, au prix d’un peu de qualité.

**Coût** : chaque réponse de xAI porte son coût exact (`usage.cost_in_usd_ticks`, 10^10 ticks par dollar, recherches côté serveur comprises). Le widget additionne ces montants : aucune grille de prix à tenir à jour.

### Transport

`transports: ["cloud"]` : tout part vers `api.x.ai` en HTTPS, la clé dans l’en-tête `Authorization`. **xAI voit chaque message du chat, l’historique, les définitions et résultats des outils (l’état des appareils que Grok consulte), les images du chat et les questions de l’action de recherche**, et ses réponses pilotent vos appareils et vos scènes. xAI n’entraîne pas ses modèles sur les données de l’API sans votre accord ; les réponses ne sont pas stockées (`store: false`), mais requêtes et réponses sont gardées 30 jours pour les contrôles d’abus, sauf si la rétention zéro est activée pour l’équipe. Gladys ne bascule jamais sur Gladys Plus quand xAI échoue : le chat dit ce qui ne va pas. `/data` ne garde que les compteurs de consommation du widget.

## Modèles

| Modèle                    | Identifiant d’API              | Usage                                                           | Raisonnement                    | Prix entrée / sortie par million de jetons |
| ------------------------- | ------------------------------ | --------------------------------------------------------------- | ------------------------------- | ------------------------------------------ |
| Grok 4.7                  | `grok-4.7`                     | Chat (par défaut) : le plus fort pour outils et scènes          | faible à élevé (jamais coupé)   | 2 $ / 6 $                                  |
| Grok 4.6                  | `grok-4.6`                     | Chat : la version précédente                                    | faible à élevé (jamais coupé)   | 2 $ / 6 $                                  |
| Grok 4.3                  | `grok-4.3`                     | Routeur (par défaut) ou chat moins cher                         | aucun à moyen                   | 1,25 $ / 2,50 $                            |
| Grok 4.20 (non-reasoning) | `grok-4.20-0309-non-reasoning` | Routeur sans aucun raisonnement                                 | aucun (pas de paramètre)        | 1,25 $ / 2,50 $                            |
| Autre modèle              | votre identifiant              | Un modèle plus récent, un alias : il doit appeler des fonctions | comme demandé, retiré si refusé | —                                          |

Identifiants, niveaux de raisonnement et prix vérifiés dans la documentation de xAI (docs.grok.com) le 3 décembre 2026 ; les prix doublent à partir de 200 000 jetons de prompt, bien au-delà de ce que Gladys envoie. `xhigh` existe sur Grok 4.6 et 4.7 mais est trop lent pour un assistant domestique : il n’est pas proposé. Grok 4.7 n’est pas proposé comme routeur : il ne peut pas couper son raisonnement.

## Scènes et widget

![Le widget de consommation : requêtes, jetons et coût du jour, coût du mois, erreurs, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

- **Action « Grok : demander avec recherche web ou X »** : champs `question` (variables de scène acceptées), `source` (`web`, `x` ou `web_x`), `domains` (jusqu’à 5 sites), `x_handles` (jusqu’à 20 comptes X), `instructions` ; sorties `answer` (texte brut, citations en ligne retirées) et `sources` (une adresse par ligne, les citées d’abord). Elle utilise le modèle du chat avec un raisonnement faible, au plus 5 tours de recherche, localisée par le fuseau horaire de Gladys. xAI facture 5 $ les 1 000 recherches web ou messages X lus, en plus des jetons ; le coût arrive dans le widget.
- **Déclencheur « xAI : l’assistant est en erreur »** : variables `kind` (`auth`, `billing`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use` (`chat`, `router`, `digest`, `web`), `model` ; filtre par type. Une requête refusée (HTTP 400, une réponse arrêtée par les systèmes de sécurité) ne concerne que cette requête et ne déclenche rien.
- **Déclencheur « xAI : l’assistant répond de nouveau »** : variable `down_minutes`.
- **Widget « Conso Grok »** : compté par l’intégration à partir de l’`usage` de chaque réponse ; les requêtes faites hors de Gladys avec la même clé n’y sont pas. La page d’usage de la console xAI reste la référence pour la facture.

Exemples :

- _Chaque jour à 7 h_ → demander « Quelles sont les trois principales actualités du jour ? » sur le web → envoyer la réponse par Telegram.
- _Quand le niveau de la rivière dépasse son seuil d’alerte_ → demander sur X, limité aux comptes des services de prévision des crues → envoyer la réponse et ses sources.
- _Quand l’assistant est en erreur_ (type `billing`) → envoyer un message à l’administrateur avec `{{triggerEvent.data.message}}` ; _quand il répond de nouveau_ → « Grok est de retour après `{{triggerEvent.data.down_minutes}}` min ».

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (fournisseurs d’IA) ; les instances plus anciennes ne peuvent pas installer l’intégration.
- Un compte sur la [console xAI](https://console.x.ai) avec des crédits, et une clé d’API.

### Coûts et limites

- **Paiement à l’usage**, en dollars américains. Un échange dans le chat de Gladys fait au moins deux requêtes (routeur, puis chat), davantage quand des outils sont appelés ; les jetons de raisonnement sont facturés comme sortie, et les jetons de prompt en cache coûtent un quart ou moins.
- **Plafond de dépenses** : fixez-le dans la console. Quand les crédits ou le plafond sont épuisés, xAI refuse la requête : l’intégration ne réessaie pas et le déclencheur `error` part avec le type `billing`.
- **Limites de requêtes** : elles dépendent du palier de l’équipe, qui monte avec ses dépenses (le palier 0 permet déjà 150 requêtes par seconde sur Grok 4.7) ; un 429 est réessayé dans le temps que Gladys attend, une attente plus longue demandée par xAI échoue tout de suite avec sa raison.

## Installation

- **Depuis le store** : Intégrations → xAI Grok → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-xai-grok`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton               | Par défaut  | Rôle                                                                           |
| ----------------------------- | ----------- | ------------------------------------------------------------------------------ |
| Clé d’API xAI                 | —           | Obligatoire, un secret : plus jamais affichée, jamais journalisée              |
| Modèle du chat                | Grok 4.7    | Chat, création de scènes, résumé hebdomadaire, action de recherche             |
| Modèle du routeur             | Grok 4.3    | Trie chaque message avant la réponse, en moins de 20 s                         |
| Identifiant de l’autre modèle | —           | Utilisé quand un modèle est réglé sur « Autre modèle »                         |
| Raisonnement                  | faible      | Du modèle du chat ; le routeur prend le moins que son modèle accepte           |
| Longueur maximale             | 8000 jetons | Texte visible seulement ; augmentez-la si les journaux signalent max_tokens    |
| Tester la connexion           | —           | Une réponse courte de chaque modèle, avec son temps (consomme quelques jetons) |

## Utilisation

1. Dans Gladys (Intégrations → xAI Grok → Configuration) : collez la clé d’API, choisissez les modèles ; appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **xAI Grok** comme fournisseur.
3. Parlez à Gladys dans le chat ; ajoutez le widget à un tableau de bord ; utilisez l’action de recherche et les déclencheurs dans vos scènes.

## Développement

```bash
npm install
npm test                       # node --test, une fausse API xAI sur 127.0.0.1, jamais le réseau
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournies par Gladys en mode développeur), et l’intégration lit `TZ`. `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le client HTTP (corps d’erreur de xAI, refus de facturation, relances, délais), la conversion dans les deux sens (`validateAiCompletion` du SDK), l’appariement des appels et des résultats, les éléments de raisonnement, le coût, le gestionnaire de chat (modèles par usage, raisonnement, paramètres refusés, réponses coupées), l’action de recherche, les déclencheurs, les compteurs de consommation, le widget (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK. `test/structure.test.js` fige toutes les clés que les utilisateurs enregistrent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour terminer une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, les modèles choisis, le palier de votre équipe, et le message de **Tester la connexion**. Ne collez jamais votre clé d’API.

## Contribuer

Issues et pull requests bienvenues, surtout de la part de personnes qui ont une clé xAI : une requête qui échoue (sans la clé) aide beaucoup. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et ne changez aucune clé enregistrée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. La clé d’API est un champ `secret` : jamais journalisée, jamais écrite dans `/data`, envoyée seulement à `api.x.ai` en HTTPS, dans un en-tête ; une clé citée dans un message d’erreur est masquée.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (la configuration avec son état), `ai-settings.png` (xAI Grok choisi dans Paramètres → Intelligence artificielle), `chat.png` (un chat qui allume un appareil), `search-scene.png` (une scène avec l’action de recherche).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). xAI, Grok et X sont des marques de leurs propriétaires respectifs ; ce projet n’est ni affilié à eux, ni approuvé ou soutenu par eux. Merci à la documentation et au SDK de Gladys, et à la documentation de l’API xAI.
