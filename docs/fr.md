# xAI Grok

## Présentation

Cette intégration fait tourner l’assistant de Gladys sur les **modèles Grok de xAI**, via l’API officielle de xAI (API Responses) et votre propre clé d’API. Une fois choisie dans **Paramètres → Intelligence artificielle**, chaque requête d’IA de Gladys part chez Grok : le chat et les appareils qu’il pilote, les scènes qu’il crée, l’action de scène « demander à l’IA » et le résumé hebdomadaire. Elle fonctionne sans compte Gladys Plus : vous payez xAI directement, à l’usage.

Elle ajoute aussi une action de scène qui interroge Grok avec une **recherche sur le web ou sur X** (actualités, trafic, ce qui se dit d’un événement), deux déclencheurs de scène (l’assistant est en erreur, l’assistant répond de nouveau) et un widget de tableau de bord de votre consommation, avec le coût que xAI facture pour chaque réponse.

Non affiliée à xAI. Pas encore testée avec une vraie clé xAI : vos retours sont les bienvenus.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un compte sur la [console xAI](https://console.x.ai) avec des crédits (Billing), et une clé d’API : **API Keys**, **Create API key**. La clé commence par `xai-`.
- **Coûts** : facturés au jeton, en dollars américains. Grok 4.7 coûte 2 $ le million de jetons en entrée et 6 $ le million en sortie (raisonnement compris), Grok 4.3 1,25 $ / 2,50 $ ; l’entrée mise en cache coûte moins. Un échange dans le chat coûte une fraction de centime. L’action de recherche ajoute 5 $ les 1 000 recherches web ou messages X lus. Fixez un plafond de dépenses dans la console : l’intégration s’arrête alors proprement quand il est atteint.
- **Vos données** : xAI n’entraîne pas ses modèles sur les données de l’API sans votre accord, mais garde requêtes et réponses 30 jours pour les contrôles d’abus, sauf si la rétention zéro (ZDR) est activée pour votre équipe. L’intégration envoie chaque requête sans stockage (`store: false`) : les réponses ne peuvent pas être relues plus tard.
- Ce qui sort de chez vous : chaque message du chat, l’historique, les outils que Gladys propose et leurs résultats (l’état des appareils que Grok consulte), les images du chat et les questions de l’action de recherche partent chez xAI en HTTPS. Les réponses pilotent vos appareils et créent des scènes.

## Configuration

| Champ ou bouton                          | Par défaut | Rôle                                                                                                     |
| ---------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| Clé d’API xAI                            | —          | Obligatoire. Plus jamais affichée, jamais journalisée                                                    |
| Modèle du chat                           | Grok 4.7   | Répond au chat, crée les scènes, rédige le résumé hebdomadaire, fait l’action de recherche               |
| Modèle du routeur                        | Grok 4.3   | Trie chaque message avant la réponse et doit répondre en moins de 20 secondes (sans raisonnement)        |
| Identifiant de l’autre modèle            | —          | Seulement si un modèle est réglé sur « Autre modèle » : l’identifiant exact (il doit appeler des outils) |
| Raisonnement du modèle du chat           | Faible     | Plus de raisonnement, de meilleures scènes, des réponses plus lentes et plus chères                      |
| Longueur maximale d’une réponse (jetons) | 8000       | Le texte visible seulement : xAI n’y compte pas le raisonnement                                          |
| Tester la connexion                      | —          | Une réponse courte de chaque modèle avec son temps ; consomme quelques jetons                            |

Le statut de l’écran de configuration indique si xAI accepte la clé et les deux modèles, sans consommer de jeton. Lire un modèle ne prouve pas que l’équipe peut payer (plus de crédit, plafond de dépenses) : **Tester la connexion**, si.

## Utilisation

1. Intégrations → **xAI Grok** → Configuration : collez la clé d’API, gardez les modèles par défaut, appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **xAI Grok**.
3. Parlez à Gladys dans le chat : « allume le salon », « quelle est la température de la chambre ? », « crée une scène qui ferme les volets au coucher du soleil ».

### Choisir les modèles

Prix par million de jetons, entrée / sortie, au 3 décembre 2026 :

- **Grok 4.7** (par défaut pour le chat, 2 $ / 6 $) : le plus fort, le meilleur pour appeler les outils et créer des scènes. Il raisonne toujours (faiblement au minimum).
- **Grok 4.6** (2 $ / 6 $) : la version précédente, au même prix.
- **Grok 4.3** (routeur par défaut, 1,25 $ / 2,50 $) : plus rapide et moins cher, le seul à pouvoir couper le raisonnement ; moins fiable pour créer des scènes.
- **Grok 4.20 (non-reasoning)** (routeur, 1,25 $ / 2,50 $) : aucun raisonnement.
- **Autre modèle** : un modèle plus récent ou un alias comme `grok-4.7-latest`. S’il refuse les paramètres de raisonnement, l’intégration les lui envoie sans à partir de là.

Grok 4.7 et 4.6 ne peuvent pas arrêter de raisonner : **Aucun** devient **faible** pour eux. Le routeur utilise toujours le moins de raisonnement que son modèle accepte. Grok rend son raisonnement sous forme chiffrée ; l’intégration le lui renvoie avec les résultats des outils du même tour, pour qu’il garde le fil entre deux actions sur les appareils.

### Widget du tableau de bord

Le widget **Conso Grok** affiche les requêtes, jetons et coût du jour, le coût du mois, les erreurs du jour, les jetons par jour sur 30 jours, si Grok répond, les modèles, la dernière requête et la dernière erreur. Le coût est celui que xAI renvoie avec chaque réponse (recherches web comprises), en dollars américains ; la page d’usage de la console xAI reste la référence pour la facture.

![Le widget de consommation : requêtes, jetons et coût du jour, coût du mois, erreurs, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-xai-grok/main/docs/assets/widgets.fr.png)

### Scènes

- **Action « Grok : demander avec recherche web ou X »** : une question (variables de scène acceptées), où chercher (le web, les messages de X, ou les deux), au besoin jusqu’à 5 sites ou 20 comptes X et des consignes en plus. Elle renvoie une réponse courte en texte brut et ses sources (une adresse par ligne), à utiliser dans un message ou une annonce vocale. Au plus 5 tours de recherche par question.
- **Déclencheur « xAI : l’assistant est en erreur »** : une fois par panne (clé refusée, crédits ou plafond de dépenses, limite de requêtes, modèle indisponible, API injoignable, trop lent, erreur de xAI), avec le type, le message, la requête et le modèle.
- **Déclencheur « xAI : l’assistant répond de nouveau »** : la première réponse après une panne, avec les minutes de panne.

Exemples :

- Chaque matin à 7 h, demander « Quelles sont les trois principales actualités du jour en France ? » sur le web, puis envoyer la réponse par Telegram.
- Quand le capteur de niveau de la rivière dépasse son seuil d’alerte, demander « Que disent @VigiCrues et les autorités locales sur les crues aujourd’hui ? » sur X, puis envoyer la réponse et ses sources.
- Quand l’assistant est en erreur à cause des crédits ou du plafond de dépenses, envoyer un message à l’administrateur ; quand il répond de nouveau, en envoyer un autre avec les minutes de panne.

## Dépannage

- **« xAI a refusé la clé d’API »** : recopiez la clé depuis la page API Keys ; une clé révoquée ou bloquée donne le même message. xAI répond à une mauvaise clé par un HTTP 400 « Incorrect API key provided ».
- **« xAI refuse de faire tourner … : plus de crédit ou plafond de dépenses atteint »** : ajoutez des crédits dans Billing, ou relevez le plafond. Attendre ne sert à rien : l’intégration ne réessaie pas.
- **« Limite de requêtes atteinte »** : les limites dépendent du palier de l’équipe, qui monte avec ce qu’elle a dépensé. Un échange dans le chat fait au moins deux requêtes.
- **« … n’est pas disponible pour cette clé d’API »** : l’identifiant est faux, le modèle a été retiré, ou il n’est pas ouvert à votre équipe ou à votre région ; choisissez-en un autre.
- **Le chat répond sans rien faire** : gardez Grok 4.7 avec un raisonnement faible ou moyen ; Grok 4.3 est moins fiable avec beaucoup d’outils.
- **« The answer was cut at max_tokens »** : augmentez la longueur maximale d’une réponse.
- **« content_filter »** : les systèmes de sécurité de xAI ont bloqué la requête ou la réponse ; reformulez-la.
- **L’action de recherche répond sans source** : la question ne demandait pas de recherche, ou les sites ou comptes choisis n’avaient rien ; élargissez-les.
- Journaux : Paramètres → Supervision, les journaux de l’intégration. Ne partagez jamais votre clé d’API.
