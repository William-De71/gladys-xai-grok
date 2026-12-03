# Gladys xAI Grok

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-xai-grok?sort=semver)](https://github.com/William-De71/gladys-xai-grok/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-xai-grok/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-xai-grok/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![xAI Grok for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration that runs the assistant of Gladys on the **Grok models of xAI**, through the official xAI API (Responses API) and your own API key. Once selected in Settings → Artificial Intelligence, Grok answers the chat, controls your devices, creates scenes, answers the "ask the AI" scene action and writes the weekly digest — without a Gladys Plus account: you pay xAI directly, per use. A scene action adds what Grok is known for: answers from a live **web or X search**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with xAI. **Not tested with a real xAI key yet**: the requests follow the official API reference of xAI, and the tests run against a fake API. Feedback welcome.

## Features

- **AI provider** (`type: "ai"`, Gladys 5.3+): every AI request of Gladys goes to Grok — the chat with its tool calls, the intent router, the scene "ask the AI" action, the weekly digest.
- **Two models**: a chat model (Grok 4.7 by default) and a fast router model (Grok 4.3 with reasoning off by default), or any other Grok model id.
- **Reasoning effort** of the chat model (none, low, medium, high), adapted to what each model accepts.
- **Reasoning kept** between the tool calls of a turn: the encrypted reasoning items are passed back, as xAI advises.
- **Scene action "ask with web or X search"**: a short answer in plain text and its sources, from the web, the posts of X or both, optionally limited to some websites or X accounts.
- **Scene triggers**: the assistant fails (key refused, credits or spending limit, rate limit, model unavailable, API unreachable) and answers again — once per failure.
- **Dashboard widget**: requests, tokens and **cost billed by xAI** of the day, cost of the month, tokens per day over 30 days, models, last answer and last error.
- **Test the connection** button; the configuration screen shows whether xAI accepts the key and the models.
- Requests sent with storage off (`store: false`). English, French, German and Spanish.

## How it works

![Architecture: Gladys talks to the integration container, which talks to the xAI API over HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (Chat Completions format), scene action, over WebSocket" --> I[gladys-xai-grok container]
  I -- "completion, action result, scene events, widget" --> G
  I -- "HTTPS POST /v1/responses" --> M[xAI API api.x.ai]
  I -- "HTTPS GET /v1/models/{id} (status, no token)" --> M
```

The whole agentic loop (prompts, tools, history, image resizing) stays in Gladys; the integration translates each request and its answer:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant M as xAI
  U->>G: "Turn on the living room"
  G->>I: router request (purpose intent-classification)
  I->>M: Grok 4.3, reasoning none
  M-->>I: "devices"
  I-->>G: completion
  G->>I: chat request with the device tools, tool_choice required
  I->>M: Grok 4.7, tool_choice required, reasoning low
  M-->>I: reasoning item (encrypted) + function_call device_set_value
  I-->>G: completion with tool_calls (reasoning kept by the integration)
  G->>G: runs the tool, adds the result
  G->>I: chat request with the tool result
  I->>M: same model, reasoning item + function_call + function_call_output
  M-->>I: "The living room is on."
  I-->>G: text only
  G->>U: "The living room is on."
```

Why the Responses API: Gladys speaks the Chat Completions format, but xAI keeps Chat Completions as legacy, and only the Responses API carries the encrypted reasoning of Grok between the steps of a tool-calling turn. The translation handles: messages to `message` items (developer becomes system), tool calls to `function_call` items and their results to `function_call_output` items (paired by `call_id`, a placeholder id of Gladys replaced by a stable one, a call left without a result closed), images from data URLs to `input_image`, the tools flattened, `max_tokens` to `max_output_tokens` (visible text only at xAI), the answer back to one completion with the usage and the cost. A rate limit or a 5xx is retried while the time the core waits allows it (18 s for the router, 110 s for the chat), honouring `Retry-After`; a billing refusal (no credit, spending limit) fails at once.

**Reasoning items**: Grok returns its reasoning encrypted (always on Grok 4.7, with `include: ["reasoning.encrypted_content"]` on the others), and xAI asks to pass it back with the tool results of the same turn. Gladys only keeps the Chat Completions fields, so the integration remembers these items in memory, by tool call id, for six hours, and puts them back. A call it never saw (after a restart, or a history made by another provider) goes without them: accepted, at some cost in quality.

**Cost**: every xAI answer carries its exact cost (`usage.cost_in_usd_ticks`, 10^10 ticks to the dollar, server-side searches included). The widget adds these figures up: no price table to keep in sync.

### Transport

`transports: ["cloud"]`: everything goes to `api.x.ai` over HTTPS, the key in the `Authorization` header. **xAI sees every chat message, the history, the tool definitions and results (the state of the devices Grok reads), the chat images and the questions of the search action**, and its answers drive your devices and scenes. xAI does not train on API data without your permission; responses are not stored (`store: false`), but requests and answers are kept 30 days for abuse audits unless zero data retention is on for the team. Gladys never falls back to Gladys Plus when xAI fails: the chat says what is wrong. `/data` only keeps the usage counters of the widget.

## Models

| Model                     | API id                         | Use                                               | Reasoning                    | Price in / out per 1M tokens |
| ------------------------- | ------------------------------ | ------------------------------------------------- | ---------------------------- | ---------------------------- |
| Grok 4.7                  | `grok-4.7`                     | Chat (default): the strongest at tools and scenes | low to high (never off)      | $2 / $6                      |
| Grok 4.6                  | `grok-4.6`                     | Chat: the previous version                        | low to high (never off)      | $2 / $6                      |
| Grok 4.3                  | `grok-4.3`                     | Router (default) or cheaper chat                  | none to medium               | $1.25 / $2.50                |
| Grok 4.20 (non-reasoning) | `grok-4.20-0309-non-reasoning` | Router without any reasoning                      | none (no parameter)          | $1.25 / $2.50                |
| Other model               | your id                        | A newer model, an alias: it must call functions   | as asked, dropped if refused | —                            |

Ids, reasoning levels and prices checked in the xAI documentation (docs.grok.com) on 3 December 2026; prices double from 200,000 prompt tokens, far above what Gladys sends. `xhigh` exists on Grok 4.6 and 4.7 but is too slow for a home assistant: it is not offered. Grok 4.7 is not offered as router: it cannot turn reasoning off.

## Scenes and widget

![The usage widget: requests, tokens and cost of the day, cost of the month, errors, tokens per day, models, last request and last error (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

- **Action "Grok: ask with web or X search"**: fields `question` (scene variables allowed), `source` (`web`, `x` or `web_x`), `domains` (up to 5 websites), `x_handles` (up to 20 X accounts), `instructions`; outputs `answer` (plain text, inline citations removed) and `sources` (one URL per line, the cited ones first). It runs the chat model with low reasoning, at most 5 search turns, localized with the timezone of Gladys. xAI bills $5 per 1,000 web searches or X posts read, on top of the tokens; the cost lands in the widget.
- **Trigger "xAI: the assistant fails"**: variables `kind` (`auth`, `billing`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use` (`chat`, `router`, `digest`, `web`), `model`; filter by kind. A refused request (HTTP 400, an answer stopped by the safety systems) is about that request only and starts nothing.
- **Trigger "xAI: the assistant answers again"**: variable `down_minutes`.
- **Widget "Grok usage"**: counted by the integration from the `usage` of each answer; requests made outside Gladys with the same key are not in it. The usage page of the xAI console stays the reference for the bill.

Examples:

- _Every day at 7:00_ → ask "What are the three main news of the day?" on the web → send the answer by Telegram.
- _When the river level goes above its alert threshold_ → ask on X, limited to the accounts of the flood services → send the answer and its sources.
- _When the assistant fails_ (kind `billing`) → send a message to the administrator with `{{triggerEvent.data.message}}`; _when it answers again_ → "Grok is back after `{{triggerEvent.data.down_minutes}}` min".

## Requirements

- Gladys Assistant **5.3.0** or later (AI providers); older instances cannot install the integration.
- An account on the [xAI console](https://console.x.ai) with credits, and an API key.

### Costs and limits

- **Pay per use**, in US dollars. A chat turn of Gladys makes at least two requests (router, then chat), more when tools are called; reasoning tokens are billed as output, and cached prompt tokens cost a quarter or less.
- **Spending limit**: set it in the console. When credits or the limit run out, xAI refuses the request: the integration does not retry and the `error` trigger fires with the kind `billing`.
- **Rate limits** depend on the tier of the team, which rises with its spending (Tier 0 already allows 150 requests per second on Grok 4.7); a 429 is retried within the time Gladys waits, a longer wait asked by xAI fails at once with its reason.

## Installation

- **From the store**: Integrations → xAI Grok → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-xai-grok`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default     | Meaning                                                               |
| --------------------- | ----------- | --------------------------------------------------------------------- |
| xAI API key           | —           | Required, a secret: never shown again, never logged                   |
| Chat model            | Grok 4.7    | Chat, scene creation, weekly digest, search action                    |
| Router model          | Grok 4.3    | Sorts every message before the answer, within 20 s                    |
| Other model id        | —           | Used when a model is set to "Other model"                             |
| Reasoning             | low         | Of the chat model; the router uses the least its model accepts        |
| Maximum answer length | 8000 tokens | Visible text only; raise it if the logs say an answer hit max_tokens  |
| Test the connection   | —           | One short answer from each model, with its time (spends a few tokens) |

## Usage

1. In Gladys (Integrations → xAI Grok → Configuration): paste the API key, choose the models; press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **xAI Grok** as the provider.
3. Talk to Gladys in the chat; add the widget to a dashboard; use the search action and the triggers in your scenes.

## Development

```bash
npm install
npm test                       # node --test, a fake xAI API on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ`. `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the HTTP client (error bodies of xAI, billing refusals, retries, deadlines), the conversion both ways (`validateAiCompletion` of the SDK), the pairing of calls and results, the reasoning items, the cost, the chat handler (models per purpose, reasoning, refused parameters, cut answers), the search action, the triggers, the usage counters, the widget (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK. `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the models chosen, the tier of your team, and the message of **Test the connection**. Never paste your API key.

## Contributing

Issues and pull requests are welcome, especially from people with an xAI key: a failing request (without the key) helps a lot. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The API key is a `secret` field: never logged, never written to `/data`, sent only to `api.x.ai` over HTTPS, in a header; a key quoted in an error message is masked.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the configuration with its status), `ai-settings.png` (xAI Grok chosen in Settings → Artificial Intelligence), `chat.png` (a chat that switches a device on), `search-scene.png` (a scene with the search action).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). xAI, Grok and X are trademarks of their respective owners; this project is not affiliated with, endorsed or sponsored by them. Thanks to the Gladys documentation and SDK, and to the xAI API documentation.
