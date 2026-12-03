# Gladys xAI Grok

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-xai-grok?sort=semver)](https://github.com/William-De71/gladys-xai-grok/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-xai-grok/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-xai-grok/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![xAI Grok für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com), die den Assistenten von Gladys mit den **Grok-Modellen von xAI** betreibt, über die offizielle xAI-API (Responses-API) und deinen eigenen API-Schlüssel. Sobald sie unter Einstellungen → Künstliche Intelligenz gewählt ist, beantwortet Grok den Chat, steuert deine Geräte, erstellt Szenen, beantwortet die Szenenaktion „KI fragen“ und schreibt den Wochenrückblick — ohne Gladys-Plus-Konto: Du bezahlst xAI direkt, nach Nutzung. Eine Szenenaktion ergänzt, wofür Grok bekannt ist: Antworten aus einer **Live-Suche im Web oder auf X**.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit xAI verbunden. **Noch nicht mit einem echten xAI-Schlüssel getestet**: Die Anfragen folgen der offiziellen API-Referenz von xAI, und die Tests laufen gegen eine nachgebildete API. Rückmeldungen sind willkommen.

## Funktionen

- **KI-Anbieter** (`type: "ai"`, Gladys 5.3+): Jede KI-Anfrage von Gladys geht an Grok — der Chat mit seinen Werkzeugaufrufen, der Intent-Router, die Szenenaktion „KI fragen“, der Wochenrückblick.
- **Zwei Modelle**: ein Chat-Modell (standardmäßig Grok 4.7) und ein schnelles Router-Modell (standardmäßig Grok 4.3 ohne Nachdenken) oder jede andere Grok-Modell-ID.
- **Nachdenk-Stufe** des Chat-Modells (keine, niedrig, mittel, hoch), angepasst an das, was jedes Modell akzeptiert.
- **Nachdenken bleibt erhalten** zwischen den Werkzeugaufrufen einer Runde: Die verschlüsselten Nachdenk-Elemente werden zurückgegeben, wie xAI es empfiehlt.
- **Szenenaktion „mit Web- oder X-Suche fragen“**: eine kurze Antwort als reiner Text und ihre Quellen, aus dem Web, den Beiträgen von X oder beidem, bei Bedarf auf bestimmte Websites oder X-Konten beschränkt.
- **Szenenauslöser**: Der Assistent schlägt fehl (Schlüssel abgelehnt, Guthaben oder Ausgabenlimit, Anfragelimit, Modell nicht verfügbar, API nicht erreichbar) und antwortet wieder — einmal pro Ausfall.
- **Dashboard-Widget**: Anfragen, Tokens und **von xAI berechnete Kosten** des Tages, Kosten des Monats, Tokens pro Tag über 30 Tage, Modelle, letzte Antwort und letzter Fehler.
- Schaltfläche **Verbindung testen**; der Konfigurationsbildschirm zeigt, ob xAI den Schlüssel und die Modelle akzeptiert.
- Anfragen ohne Speicherung (`store: false`). Englisch, Französisch, Deutsch und Spanisch.

## Funktionsweise

![Architektur: Gladys spricht mit dem Container der Integration, der per HTTPS mit der xAI-API spricht (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "KI-Anfrage (Chat-Completions-Format), Szenenaktion, per WebSocket" --> I[Container gladys-xai-grok]
  I -- "Antwort, Aktionsergebnis, Szenenereignisse, Widget" --> G
  I -- "HTTPS POST /v1/responses" --> M[xAI-API api.x.ai]
  I -- "HTTPS GET /v1/models/{id} (Status, ohne Token)" --> M
```

Die gesamte agentische Schleife (Prompts, Werkzeuge, Verlauf, Verkleinern der Bilder) bleibt in Gladys; die Integration übersetzt jede Anfrage und ihre Antwort:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant M as xAI
  U->>G: „Schalte das Wohnzimmer ein“
  G->>I: Router-Anfrage (purpose intent-classification)
  I->>M: Grok 4.3, Nachdenken none
  M-->>I: „devices“
  I-->>G: Antwort
  G->>I: Chat-Anfrage mit den Gerätewerkzeugen, tool_choice required
  I->>M: Grok 4.7, tool_choice required, Nachdenken low
  M-->>I: Nachdenk-Element (verschlüsselt) + function_call device_set_value
  I-->>G: Antwort mit tool_calls (Nachdenken von der Integration aufbewahrt)
  G->>G: führt das Werkzeug aus, fügt das Ergebnis hinzu
  G->>I: Chat-Anfrage mit dem Werkzeugergebnis
  I->>M: gleiches Modell, Nachdenken + function_call + function_call_output
  M-->>I: „Das Wohnzimmer ist an.“
  I-->>G: nur Text
  G->>U: „Das Wohnzimmer ist an.“
```

Warum die Responses-API: Gladys spricht das Chat-Completions-Format, aber xAI führt Chat Completions nur noch als Altlast, und nur die Responses-API transportiert das verschlüsselte Nachdenken von Grok zwischen den Schritten einer Runde mit Werkzeugaufrufen. Die Übersetzung kümmert sich um: Nachrichten zu `message`-Elementen (developer wird zu system), Werkzeugaufrufe zu `function_call`-Elementen und ihre Ergebnisse zu `function_call_output` (über `call_id` gepaart, eine Platzhalter-ID von Gladys durch eine stabile ersetzt, ein Aufruf ohne Ergebnis geschlossen), Bilder als Data-URL zu `input_image`, die Werkzeuge abgeflacht, `max_tokens` zu `max_output_tokens` (bei xAI nur sichtbarer Text), die Antwort zurück in eine Completion mit Nutzung und Kosten. Ein Anfragelimit oder ein 5xx wird wiederholt, solange die Wartezeit des Kerns es erlaubt (18 s für den Router, 110 s für den Chat), unter Beachtung von `Retry-After`; eine Abrechnungsablehnung (kein Guthaben, Ausgabenlimit) schlägt sofort fehl.

**Nachdenk-Elemente**: Grok gibt sein Nachdenken verschlüsselt zurück (bei Grok 4.7 immer, bei den anderen mit `include: ["reasoning.encrypted_content"]`), und xAI verlangt, es mit den Werkzeugergebnissen derselben Runde zurückzuschicken. Gladys behält nur die Chat-Completions-Felder; die Integration merkt sich diese Elemente daher im Speicher, nach Werkzeugaufruf-ID, sechs Stunden lang, und setzt sie wieder ein. Ein Aufruf, den sie nie gesehen hat (nach einem Neustart oder bei einem Verlauf eines anderen Anbieters), geht ohne sie: Das wird akzeptiert, kostet aber etwas Qualität.

**Kosten**: Jede Antwort von xAI enthält ihre genauen Kosten (`usage.cost_in_usd_ticks`, 10^10 Ticks pro Dollar, serverseitige Suchen inklusive). Das Widget addiert diese Beträge: keine Preistabelle, die gepflegt werden muss.

### Transport

`transports: ["cloud"]`: Alles geht per HTTPS an `api.x.ai`, der Schlüssel im Header `Authorization`. **xAI sieht jede Chat-Nachricht, den Verlauf, die Definitionen und Ergebnisse der Werkzeuge (den Zustand der Geräte, die Grok abfragt), die Bilder des Chats und die Fragen der Suchaktion**, und seine Antworten steuern deine Geräte und Szenen. xAI trainiert nicht ohne deine Zustimmung mit API-Daten; die Antworten werden nicht gespeichert (`store: false`), Anfragen und Antworten aber 30 Tage für Missbrauchsprüfungen aufbewahrt, außer Zero Data Retention ist für das Team aktiv. Gladys weicht nie auf Gladys Plus aus, wenn xAI fehlschlägt: Der Chat sagt, was nicht stimmt. `/data` enthält nur die Verbrauchszähler des Widgets.

## Modelle

| Modell                    | API-ID                         | Verwendung                                                 | Nachdenken                               | Preis Ein- / Ausgabe pro Million Tokens |
| ------------------------- | ------------------------------ | ---------------------------------------------------------- | ---------------------------------------- | --------------------------------------- |
| Grok 4.7                  | `grok-4.7`                     | Chat (Standard): am stärksten bei Werkzeugen und Szenen    | niedrig bis hoch (nie aus)               | 2 $ / 6 $                               |
| Grok 4.6                  | `grok-4.6`                     | Chat: die vorige Version                                   | niedrig bis hoch (nie aus)               | 2 $ / 6 $                               |
| Grok 4.3                  | `grok-4.3`                     | Router (Standard) oder günstigerer Chat                    | keine bis mittel                         | 1,25 $ / 2,50 $                         |
| Grok 4.20 (non-reasoning) | `grok-4.20-0309-non-reasoning` | Router ganz ohne Nachdenken                                | keine (kein Parameter)                   | 1,25 $ / 2,50 $                         |
| Anderes Modell            | deine ID                       | Ein neueres Modell, ein Alias: Es muss Funktionen aufrufen | wie gewünscht, weggelassen bei Ablehnung | —                                       |

IDs, Nachdenk-Stufen und Preise am 3. Dezember 2026 in der Dokumentation von xAI (docs.grok.com) geprüft; ab 200.000 Prompt-Tokens verdoppeln sich die Preise, weit über dem, was Gladys sendet. `xhigh` gibt es bei Grok 4.6 und 4.7, ist aber zu langsam für einen Hausassistenten: Es wird nicht angeboten. Grok 4.7 wird nicht als Router angeboten: Es kann das Nachdenken nicht abschalten.

## Szenen und Widget

![Das Verbrauchs-Widget: Anfragen, Tokens und Kosten des Tages, Kosten des Monats, Fehler, Tokens pro Tag, Modelle, letzte Anfrage und letzter Fehler (generierte Illustration, kein Screenshot)](docs/assets/widgets.de.png)

- **Aktion „Grok: mit Web- oder X-Suche fragen“**: Felder `question` (Szenenvariablen erlaubt), `source` (`web`, `x` oder `web_x`), `domains` (bis zu 5 Websites), `x_handles` (bis zu 20 X-Konten), `instructions`; Ausgaben `answer` (reiner Text, Inline-Zitate entfernt) und `sources` (eine Adresse pro Zeile, die zitierten zuerst). Sie nutzt das Chat-Modell mit niedrigem Nachdenken, höchstens 5 Suchrunden, lokalisiert mit der Zeitzone von Gladys. xAI berechnet zusätzlich zu den Tokens 5 $ pro 1.000 Websuchen oder gelesenen X-Beiträgen; die Kosten landen im Widget.
- **Auslöser „xAI: Der Assistent schlägt fehl“**: Variablen `kind` (`auth`, `billing`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use` (`chat`, `router`, `digest`, `web`), `model`; Filter nach Art. Eine abgelehnte Anfrage (HTTP 400, eine von den Sicherheitssystemen gestoppte Antwort) betrifft nur diese Anfrage und löst nichts aus.
- **Auslöser „xAI: Der Assistent antwortet wieder“**: Variable `down_minutes`.
- **Widget „Grok-Verbrauch“**: von der Integration aus der `usage` jeder Antwort gezählt; Anfragen außerhalb von Gladys mit demselben Schlüssel sind nicht enthalten. Die Nutzungsseite der xAI-Konsole bleibt die Referenz für die Rechnung.

Beispiele:

- _Jeden Tag um 7:00 Uhr_ → im Web fragen „Was sind die drei wichtigsten Nachrichten des Tages?“ → die Antwort per Telegram senden.
- _Wenn der Flusspegel seine Warnschwelle überschreitet_ → auf X fragen, beschränkt auf die Konten der Hochwasserdienste → die Antwort und ihre Quellen senden.
- _Wenn der Assistent fehlschlägt_ (Art `billing`) → dem Administrator eine Nachricht mit `{{triggerEvent.data.message}}` senden; _wenn er wieder antwortet_ → „Grok ist nach `{{triggerEvent.data.down_minutes}}` Min. zurück“.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (KI-Anbieter); ältere Instanzen können die Integration nicht installieren.
- Ein Konto in der [xAI-Konsole](https://console.x.ai) mit Guthaben und ein API-Schlüssel.

### Kosten und Limits

- **Bezahlung nach Nutzung**, in US-Dollar. Eine Chat-Runde von Gladys macht mindestens zwei Anfragen (Router, dann Chat), mehr bei Werkzeugaufrufen; Nachdenk-Tokens werden als Ausgabe berechnet, zwischengespeicherte Prompt-Tokens kosten ein Viertel oder weniger.
- **Ausgabenlimit**: Lege es in der Konsole fest. Sind Guthaben oder Limit aufgebraucht, lehnt xAI die Anfrage ab: Die Integration versucht es nicht erneut, und der Auslöser `error` feuert mit der Art `billing`.
- **Anfragelimits** hängen von der Stufe des Teams ab, die mit seinen Ausgaben steigt (Stufe 0 erlaubt bei Grok 4.7 schon 150 Anfragen pro Sekunde); ein 429 wird innerhalb der Wartezeit von Gladys wiederholt, eine längere von xAI verlangte Wartezeit schlägt sofort mit ihrem Grund fehl.

## Installation

- **Aus dem Store**: Integrationen → xAI Grok → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-xai-grok`.
- **Entwicklermodus**: Starte `npm start` mit den von Gladys gelieferten Variablen (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche | Standard    | Bedeutung                                                                     |
| ---------------------- | ----------- | ----------------------------------------------------------------------------- |
| xAI-API-Schlüssel      | —           | Pflicht, geheim: wird nie wieder angezeigt und nie protokolliert              |
| Chat-Modell            | Grok 4.7    | Chat, Erstellen von Szenen, Wochenrückblick, Suchaktion                       |
| Router-Modell          | Grok 4.3    | Ordnet jede Nachricht vor der Antwort ein, innerhalb von 20 s                 |
| ID des anderen Modells | —           | Wird verwendet, wenn ein Modell auf „Anderes Modell“ steht                    |
| Nachdenken             | niedrig     | Des Chat-Modells; der Router nimmt die niedrigste Stufe, die sein Modell kann |
| Maximale Antwortlänge  | 8000 Tokens | Nur sichtbarer Text; erhöhen, wenn die Protokolle max_tokens melden           |
| Verbindung testen      | —           | Eine kurze Antwort jedes Modells mit ihrer Dauer (ein paar Tokens)            |

## Verwendung

1. In Gladys (Integrationen → xAI Grok → Konfiguration): Füge den API-Schlüssel ein, wähle die Modelle und drücke **Verbindung testen**.
2. Einstellungen → **Künstliche Intelligenz**: Wähle **xAI Grok** als Anbieter.
3. Sprich im Chat mit Gladys; füge das Widget einem Dashboard hinzu; nutze die Suchaktion und die Auslöser in deinen Szenen.

## Entwicklung

```bash
npm install
npm test                       # node --test, eine nachgebildete xAI-API auf 127.0.0.1, nie das Netz
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus bereitgestellt), und die Integration liest `TZ`. `DEBUG=gladys-integration-sdk` zeigt die Protokolle des SDK.

Die Tests decken den HTTP-Client (Fehlerkörper von xAI, Abrechnungsablehnungen, Wiederholungen, Fristen), die Übersetzung in beide Richtungen (`validateAiCompletion` des SDK), das Paaren von Aufrufen und Ergebnissen, die Nachdenk-Elemente, die Kosten, den Chat-Handler (Modelle je Zweck, Nachdenken, abgelehnte Parameter, abgeschnittene Antworten), die Suchaktion, die Auslöser, die Verbrauchszähler, das Widget (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das nachgebildete Gladys des SDK ab. `test/structure.test.js` friert jeden Schlüssel ein, den Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jede Zusammenführung auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor vor 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne etwas zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die `v*`-Tags; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starten Sie sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Mache nach dem ersten Release das Paket `ghcr.io` öffentlich (Package settings → Change visibility), sonst kann Gladys es nicht herunterladen.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, den gewählten Modellen, der Stufe deines Teams und der Meldung von **Verbindung testen**. Füge niemals deinen API-Schlüssel ein.

## Mitwirken

Issues und Pull Requests sind willkommen, vor allem von Leuten mit einem xAI-Schlüssel: Eine fehlschlagende Anfrage (ohne den Schlüssel) hilft sehr. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und ändere keinen gespeicherten Schlüssel (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Sicherheitslücken vertraulich. Der API-Schlüssel ist ein `secret`-Feld: nie protokolliert, nie in `/data` geschrieben, nur per HTTPS in einem Header an `api.x.ai` gesendet; ein in einer Fehlermeldung zitierter Schlüssel wird maskiert.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Konfiguration mit ihrem Status), `ai-settings.png` (xAI Grok unter Einstellungen → Künstliche Intelligenz gewählt), `chat.png` (ein Chat, der ein Gerät einschaltet), `search-scene.png` (eine Szene mit der Suchaktion).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). xAI, Grok und X sind Marken ihrer jeweiligen Inhaber; dieses Projekt ist nicht mit ihnen verbunden und wird von ihnen weder unterstützt noch gesponsert. Danke an die Dokumentation und das SDK von Gladys sowie an die Dokumentation der xAI-API.
