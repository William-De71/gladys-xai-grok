# xAI Grok

## Überblick

Diese Integration betreibt den Assistenten von Gladys mit den **Grok-Modellen von xAI**, über die offizielle xAI-API (Responses-API) und deinen eigenen API-Schlüssel. Sobald du sie unter **Einstellungen → Künstliche Intelligenz** auswählst, geht jede KI-Anfrage von Gladys an Grok: der Chat und die Geräte, die er steuert, die Szenen, die er erstellt, die Szenenaktion „KI fragen“ und der Wochenrückblick. Sie funktioniert ohne Gladys-Plus-Konto: Du bezahlst xAI direkt, nach Nutzung.

Außerdem fügt sie eine Szenenaktion hinzu, die Grok mit einer **Web- oder X-Suche** fragt (Nachrichten, Verkehr, was über ein Ereignis gesagt wird), zwei Szenenauslöser (der Assistent schlägt fehl, der Assistent antwortet wieder) und ein Dashboard-Widget deines Verbrauchs, mit den Kosten, die xAI für jede Antwort berechnet.

Nicht mit xAI verbunden. Noch nicht mit einem echten xAI-Schlüssel getestet: Rückmeldungen sind willkommen.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Ein Konto in der [xAI-Konsole](https://console.x.ai) mit Guthaben (Billing) und ein API-Schlüssel: **API Keys**, **Create API key**. Der Schlüssel beginnt mit `xai-`.
- **Kosten**: pro Token abgerechnet, in US-Dollar. Grok 4.7 kostet 2 $ pro Million Eingabe-Tokens und 6 $ pro Million Ausgabe-Tokens (Nachdenken inklusive), Grok 4.3 1,25 $ / 2,50 $; zwischengespeicherte Eingaben sind günstiger. Eine Chat-Runde kostet einen Bruchteil eines Cents. Die Suchaktion kostet zusätzlich 5 $ pro 1.000 Websuchen oder gelesenen X-Beiträgen. Lege in der Konsole ein Ausgabenlimit fest: Die Integration hält dann sauber an, wenn es erreicht ist.
- **Deine Daten**: xAI trainiert nicht ohne deine Zustimmung mit API-Daten, bewahrt Anfragen und Antworten aber 30 Tage für Missbrauchsprüfungen auf, außer Zero Data Retention (ZDR) ist für dein Team aktiv. Die Integration sendet jede Anfrage ohne Speicherung (`store: false`): Die Antworten können später nicht erneut abgerufen werden.
- Was dein Zuhause verlässt: jede Chat-Nachricht, der Verlauf, die Werkzeuge, die Gladys anbietet, und ihre Ergebnisse (der Zustand der Geräte, die Grok abfragt), die Bilder des Chats und die Fragen der Suchaktion gehen per HTTPS an xAI. Die Antworten steuern deine Geräte und erstellen Szenen.

## Konfiguration

| Feld oder Schaltfläche         | Standard | Bedeutung                                                                                                |
| ------------------------------ | -------- | -------------------------------------------------------------------------------------------------------- |
| xAI-API-Schlüssel              | —        | Pflichtfeld. Wird nie wieder angezeigt und nie protokolliert                                             |
| Chat-Modell                    | Grok 4.7 | Beantwortet den Chat, erstellt Szenen, schreibt den Wochenrückblick, führt die Suchaktion aus            |
| Router-Modell                  | Grok 4.3 | Ordnet jede Nachricht vor der Antwort ein und muss innerhalb von 20 Sekunden antworten (ohne Nachdenken) |
| ID des anderen Modells         | —        | Nur wenn ein Modell auf „Anderes Modell“ steht: die genaue API-ID (es muss Werkzeuge aufrufen können)    |
| Nachdenken des Chat-Modells    | Niedrig  | Mehr Nachdenken, bessere Szenen, langsamere und teurere Antworten                                        |
| Maximale Antwortlänge (Tokens) | 8000     | Nur der sichtbare Text: xAI zählt das Nachdenken nicht mit                                               |
| Verbindung testen              | —        | Eine kurze Antwort jedes Modells mit seiner Zeit; verbraucht ein paar Tokens                             |

Der Status des Konfigurationsbildschirms zeigt, ob xAI den Schlüssel und beide Modelle akzeptiert, ohne ein Token zu verbrauchen. Ein Modell abzufragen beweist nicht, dass das Team zahlen kann (kein Guthaben, Ausgabenlimit): **Verbindung testen** schon.

## Verwendung

1. Integrationen → **xAI Grok** → Konfiguration: Füge den API-Schlüssel ein, behalte die Standardmodelle, drücke **Verbindung testen**.
2. Einstellungen → **Künstliche Intelligenz**: Wähle **xAI Grok**.
3. Sprich im Chat mit Gladys: „Schalte das Wohnzimmer ein“, „Wie warm ist es im Schlafzimmer?“, „Erstelle eine Szene, die bei Sonnenuntergang die Rollläden schließt“.

### Die Modelle wählen

Preise pro Million Tokens, Eingabe / Ausgabe, am 3. Dezember 2026:

- **Grok 4.7** (Standard für den Chat, 2 $ / 6 $): das stärkste, am besten beim Aufrufen von Werkzeugen und Erstellen von Szenen. Es denkt immer nach (mindestens niedrig).
- **Grok 4.6** (2 $ / 6 $): die vorige Version, zum selben Preis.
- **Grok 4.3** (Standard-Router, 1,25 $ / 2,50 $): schneller und günstiger, das einzige, das das Nachdenken abschalten kann; beim Erstellen von Szenen weniger zuverlässig.
- **Grok 4.20 (non-reasoning)** (Router, 1,25 $ / 2,50 $): gar kein Nachdenken.
- **Anderes Modell**: ein neueres Modell oder ein Alias wie `grok-4.7-latest`. Lehnt es die Parameter für das Nachdenken ab, sendet die Integration sie ihm ab dann nicht mehr.

Grok 4.7 und 4.6 können das Nachdenken nicht abschalten: **Keines** wird bei ihnen zu **niedrig**. Der Router nutzt immer das geringste Nachdenken, das sein Modell akzeptiert. Grok gibt sein Nachdenken verschlüsselt zurück; die Integration schickt es mit den Werkzeugergebnissen derselben Runde zurück, damit das Modell zwischen zwei Geräteaktionen den Faden behält.

### Dashboard-Widget

Das Widget **Grok-Verbrauch** zeigt Anfragen, Tokens und Kosten des Tages, die Kosten des Monats, die Fehler des Tages, die Tokens pro Tag über 30 Tage, ob Grok antwortet, die Modelle, die letzte Anfrage und den letzten Fehler. Die Kosten sind die, die xAI mit jeder Antwort zurückgibt (Websuchen inklusive), in US-Dollar; die Nutzungsseite der xAI-Konsole bleibt die Referenz für die Rechnung.

![Das Verbrauchs-Widget: Anfragen, Tokens und Kosten des Tages, Kosten des Monats, Fehler, Tokens pro Tag, Modelle, letzte Anfrage und letzter Fehler (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-xai-grok/main/docs/assets/widgets.de.png)

### Szenen

- **Aktion „Grok: mit Web- oder X-Suche fragen“**: eine Frage (Szenenvariablen erlaubt), wo gesucht wird (im Web, in den Beiträgen von X oder in beiden), bei Bedarf bis zu 5 Websites oder 20 X-Konten und zusätzliche Anweisungen. Sie gibt eine kurze Antwort als reinen Text und ihre Quellen zurück (eine Adresse pro Zeile), für eine Nachricht oder eine Sprachansage. Höchstens 5 Suchrunden pro Frage.
- **Auslöser „xAI: Der Assistent schlägt fehl“**: einmal pro Ausfall (Schlüssel abgelehnt, Guthaben oder Ausgabenlimit, Anfragelimit, Modell nicht verfügbar, API nicht erreichbar, zu langsam, xAI-Fehler), mit der Art, der Meldung, der Anfrage und dem Modell.
- **Auslöser „xAI: Der Assistent antwortet wieder“**: die erste Antwort nach einem Ausfall, mit den Minuten des Ausfalls.

Beispiele:

- Jeden Morgen um 7:00 Uhr im Web fragen „Was sind die drei wichtigsten Nachrichten des Tages in Deutschland?“ und die Antwort per Telegram senden.
- Wenn der Pegelsensor des Flusses seine Warnschwelle überschreitet, auf X fragen „Was sagen die Behörden heute zum Hochwasser?“ und die Antwort mit ihren Quellen senden.
- Wenn der Assistent wegen Guthaben oder Ausgabenlimit fehlschlägt, dem Administrator eine Nachricht senden; wenn er wieder antwortet, eine weitere mit den Minuten des Ausfalls.

## Fehlerbehebung

- **„xAI hat den API-Schlüssel abgelehnt“**: Kopiere den Schlüssel erneut von der Seite API Keys; ein widerrufener oder gesperrter Schlüssel ergibt dieselbe Meldung. xAI beantwortet einen falschen Schlüssel mit HTTP 400 „Incorrect API key provided“.
- **„xAI führt … nicht aus: kein Guthaben mehr oder Ausgabenlimit erreicht“**: Lade unter Billing Guthaben auf oder erhöhe das Limit. Warten hilft nicht: Die Integration versucht es nicht erneut.
- **„Anfragelimit erreicht“**: Die Limits hängen von der Stufe des Teams ab, die mit seinen Ausgaben steigt. Eine Chat-Runde macht mindestens zwei Anfragen.
- **„… ist für diesen API-Schlüssel nicht verfügbar“**: Die ID ist falsch, das Modell wurde eingestellt oder ist für dein Team oder deine Region nicht freigegeben; wähle ein anderes.
- **Der Chat antwortet, ohne etwas zu tun**: Behalte Grok 4.7 mit niedrigem oder mittlerem Nachdenken; Grok 4.3 ist mit vielen Werkzeugen weniger zuverlässig.
- **„The answer was cut at max_tokens“**: Erhöhe die maximale Antwortlänge.
- **„content_filter“**: Die Sicherheitssysteme von xAI haben die Anfrage oder die Antwort blockiert; formuliere sie um.
- **Die Suchaktion antwortet ohne Quelle**: Die Frage brauchte keine Suche, oder die gewählten Websites oder Konten hatten nichts; erweitere sie.
- Protokolle: Einstellungen → Überwachung, die Protokolle der Integration. Teile niemals deinen API-Schlüssel.
