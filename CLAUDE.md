# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** that makes the **Grok models of
xAI** the AI provider of a Gladys instance: a Node.js service (Node 22+, ESM,
no build step) in its own sandboxed Docker container, talking to Gladys
through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
and to the official xAI API (`https://api.x.ai/v1`, **Responses API**) with
the administrator's own API key (console.x.ai). Runtime dependency: the SDK
only (plain `fetch`, no xAI client). `type: "ai"`, Gladys 5.3.0+,
`transports: ["cloud"]`, `categories: ["assistants"]`. Not affiliated with
xAI (SpaceXSI). Base copied from gladys-openai (same Responses translation).

The contract (SDK README, "AI providers"): one Chat Completions request in
(`messages`, `tools`, `tool_choice`, `max_tokens`, `purpose`, `categories`,
no `model`), one chat completion out. The agentic loop (prompts, tools,
history) runs in the core; this integration only picks the model and
translates to and from the Responses API. Why not Chat Completions, which the
core already speaks: xAI calls it legacy, and only Responses carries the
encrypted reasoning of Grok between the steps of a tool-calling turn
(docs.grok.com, "Troubleshooting reasoning", checked 2026-12-03). On top: a
scene action that asks Grok with the server-side `web_search` / `x_search`
tools. **Never tested with a real xAI key**: request and response shapes
follow the API reference (docs.grok.com, `.md` pages, `llms.txt`), checked
on 2026-12-03; only the refusal of a wrong key was observed (HTTP 400).

## Commands

```bash
npm install
npm test                                  # node --test; a fake xAI API on 127.0.0.1
node --test test/chat.test.js             # one file
UPDATE_BASELINE=1 npm test                # rewrite test/fixtures/manifest.baseline.json (on purpose only)
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js               SDK wiring only (new GladysIntegration + createApp)
src/app.js             every handler: onAiChat, the search scene action, test button,
                       widget, configuration, status following the requests
src/chat.js            the AI provider: model per purpose, reasoning effort + include,
                       retry without them when refused, cut / filtered answers,
                       usage and cost, hooks
src/convert.js         Chat Completions <-> Responses: message / function_call /
                       function_call_output items (paired by call_id), input_image,
                       flat tools, tool_choice, reasoning items (memory by call id),
                       cost (usage.cost_in_usd_ticks)
src/websearch.js       scene action web_search: web_search / x_search tools, sources
src/xai-api.js         fetch client: POST /responses, GET /models/{id}; Bearer header,
                       deadline, retries on 429 / 5xx / network with Retry-After,
                       billing refusals never retried, error kinds, keys masked
src/events.js          triggers: error (once per failure kind), recovered
src/usage.js           /data/usage.json: requests, tokens and cost per local day, 62 days
src/widgets.js         the usage widget (cost tiles in US dollars)
src/connection.js      status (GET models/{id}, no token spent) and the test button
src/config.js          models, reasoning efforts per model, custom model id, max_tokens
src/i18n.js            runtime texts, en / fr / de / es
src/time.js            local days and times (TZ of Gladys, Intl only)
test/helpers/fake-xai.js        the fake API (responses, models, 400 on a bad key)
.github/scripts/release.mjs     version, changelog, bump (tested in test/)
```

## Rules

- **Every key users store is forever**: the keys of `config_schema` and the
  values of the `model` / `fast_model` / `reasoning` selects (a model id
  leaves the list only when xAI retires the model), `actions`, the scene
  action (key, fields, `source` values `web` / `x` / `web_x`, outputs), the
  widget, the triggers (fields, options, variables). `test/structure.test.js`
  compares them to `test/fixtures/manifest.baseline.json`: never update it to
  make a test pass without a documented migration. A new scene action field
  is never `required`.
- **Deadlines of the core**: the ack is awaited 20 s for
  `intent-classification`, 120 s otherwise; the handler gives up at 18 s and
  110 s, the search action at 85 s (manifest timeout 90 s). Retries (rate
  limit, 5xx, network) only while the deadline leaves room; a wait longer
  than 8 s (Retry-After) fails at once. A **billing refusal** (403 or 429
  whose message speaks of credits or the spending limit, or a 402) is never
  retried: kind `billing`.
- **Never fall back silently**: a failure throws (the core names it to the
  user); never answer from another provider, never return an empty turn.
- **The router reasons the least its model accepts** (`effortFor(model,
'none')`): it must answer fast. Only efforts a model accepts are sent
  (`MODELS[id].effort`); Grok 4.7 and 4.6 refuse `none` (400), only Grok 4.3
  accepts it, the non-reasoning Grok 4.20 gets no effort (empty list). A
  custom model asked for `none` gets `low`: without the parameter Grok
  reasons `high`. `xhigh` is not offered (too slow for 110 s). The router
  select never offers a model that cannot turn reasoning off. Never send
  `temperature`, `top_p`, `stop` or penalties.
- **Reasoning items**: every chat request sends `store: false` and `include:
["reasoning.encrypted_content"]` (Grok 4.7 returns it anyway, 4.6 and 4.3
  only when asked). The `reasoning` items before the first function call are
  remembered (`createReasoningStore`, by call id, 6 h, 500 entries) and put
  back unchanged before that call when the core resends the turn; an empty
  `id` is not sent back. Never send the `id` of a `function_call` item.
- **Calls and results stay paired**: xAI accepts a mismatch (200) but the
  model then mixes up results. Placeholder ids of the core (`unknown`,
  `tool_call_unknown`) get a stable made-up id, results take the open calls
  in order, a call left alone gets `MISSING_OUTPUT`, an orphan result is
  dropped. `developer` messages become `system`.
- **Tools go without `strict`** (not documented by xAI).
- **Cost**: `usage.cost_in_usd_ticks` (10^10 per dollar; `cost_in_nano_usd`
  as fallback) is the cost xAI bills, server-side searches included. The
  widget adds it up; no price table in the code.
- **Search action**: chat model, `reasoning.effort` low, `max_turns` 5,
  `include: ["no_inline_citations"]`, `user_location` from the timezone of
  Gladys; at most 5 domains (`allowed_domains`) and 20 handles
  (`allowed_x_handles`), the API limits. Output plain text and sources (one
  URL per line, cited first). It never runs on its own: only from a scene.
- **The completion is bounded like the core does** (`validateAiCompletion`):
  `content` a string or null, at most 20 tool calls, names
  `^[a-zA-Z0-9_-]{1,64}$`, `arguments` a JSON string, ids at most 128
  characters. Internal fields (`xai_status`, `xai_refusal`, `xai_cost`) never
  leave `chat.js`.
- **Scene events** once per transition: `error` when the failure kind changes,
  `recovered` at the first answer after. A refused request (`request` kind:
  HTTP 400, a content filter) starts nothing and does not change the status.
- **The API key** is a `secret`: never logged, never in /data, never in an
  error message (`maskKeys` hides `xai-…` and `Bearer …`).
- **The container rootfs is read-only.** Write only under `/data` (usage
  counters, written at most every 10 s and at shutdown).
- **Four languages.** Every user-facing text (manifest, `src/i18n.js`,
  `docs/*.md`, README) exists in en, fr, de, es; `test/i18n.test.js` checks it.
  German says "du", Spanish "usted".
- **Widget images.** After any change to a widget content, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Logo**: the Grok logo (Wikimedia Commons, public domain) names the
  service only; keep the "not affiliated" notices.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  Below 1.0.0 until the maintainer runs Release with `release-as: 1.0.0`.
- **Changelog.** Ne jamais éditer CHANGELOG.md à la main, il est généré à la
  release. Écris le titre de PR comme la ligne que l'utilisateur lira.
- **Commits and PR titles** follow Conventional Commits, in English.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network.

## Pitfalls

- A wrong key is an HTTP **400** `{"code":"invalid-argument","error":"Incorrect
API key provided…"}`, not a 401 (401 = no key at all). Error bodies are
  `{ code, error }` with a string `error`.
- No credits / spending limit: a 403 or 429 whose message speaks of credits or
  the spending limit (wording not captured from the real API: check the logs
  when a user reports one).
- `GET /models/{id}` succeeds even when the team cannot pay: only the test
  button proves it.
- `max_output_tokens` counts the visible text only (not the reasoning).
- Grok 4.7 always returns encrypted reasoning, even without `include`.
- `AbortSignal.timeout` does not keep the process alive: a test that waits on
  it needs its own timer.
- `node --test` also runs `test/helpers/`: nothing starts on import.
- The validator of the Gladys core creates `gladys-development.duckdb` in the
  current folder: run it from elsewhere.
