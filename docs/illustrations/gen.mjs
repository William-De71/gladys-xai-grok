// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) wired to the fake Gladys of the
// SDK and the fake xAI API of the tests (a real local HTTP server), on a
// made-up Thursday, 3 December 2026 at 18:00 in Paris, after two weeks of
// made-up use (seeded random numbers, a web search each morning, costs at
// the public prices of Grok 4.3 and 4.7) and one rate-limit error this
// morning.
// Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);
const { startFakeXai, responded, messageItem, xaiError, API_KEY } = await load(
  'test/helpers/fake-xai.js',
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['usage'];
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 3, 17, 0, 0);
// Dollars per million tokens: input, cached input, output (docs.grok.com).
const PRICES = { router: [1.25, 0.2, 2.5], chat: [2, 0.5, 6] };

// A small seeded generator (mulberry32): the same picture at every run.
function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @description One language: the usage widget.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const next = random(20261101);
  const clock = { now: NOW - 14 * DAY };
  const api = await startFakeXai();
  const dir = mkdtempSync(join(tmpdir(), 'xai-illustration-'));
  const gladys = createFakeGladys({ config: { api_key: API_KEY } });
  const app = createApp(gladys, {
    baseUrl: api.url,
    sleep: async () => {},
    usageFile: join(dir, 'usage.json'),
    now: () => clock.now,
    timeZone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.whenReady();
  // The usage of an answer, with the cost xAI would bill (ticks: 10^10 per dollar).
  const usage = (use, promptTokens, completionTokens, extraDollars = 0) => {
    const [input, cachedInput, output] = PRICES[use];
    const cached = Math.floor(promptTokens * 0.7);
    const dollars =
      ((promptTokens - cached) * input + cached * cachedInput + completionTokens * output) / 1e6 +
      extraDollars;
    return {
      input_tokens: promptTokens,
      input_tokens_details: { cached_tokens: cached },
      output_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
      cost_in_usd_ticks: Math.round(dollars * 1e10),
    };
  };
  const ask = async (purpose, promptTokens, completionTokens) => {
    const use = purpose === 'intent-classification' ? 'router' : 'chat';
    api.reply('POST responses', {
      status: 200,
      body: responded([messageItem('OK')], { usage: usage(use, promptTokens, completionTokens) }),
    });
    await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose });
  };
  // The morning news by the search action: two web searches at $5 per 1,000.
  const search = async () => {
    api.reply('POST responses', {
      status: 200,
      body: responded([messageItem('OK')], {
        citations: ['https://example.org/news'],
        usage: usage('chat', 9000, 220, 0.01),
      }),
    });
    await gladys.fake.sceneAction('web_search', { question: 'News?', source: 'web' });
  };
  for (let day = 14; day >= 0; day -= 1) {
    const turns = day === 0 ? 7 : 3 + Math.floor(next() * 8);
    for (let turn = 0; turn < turns; turn += 1) {
      clock.now = NOW - day * DAY - (turns - turn) * HOUR + 2 * 60 * 1000;
      await ask('intent-classification', 600 + Math.floor(next() * 300), 8);
      await ask('chat', 7000 + Math.floor(next() * 9000), 150 + Math.floor(next() * 500));
    }
    clock.now = NOW - day * DAY - 10 * HOUR;
    await search();
    if (day === 0) {
      clock.now = NOW - 8 * HOUR;
      for (let i = 0; i < 3; i += 1) {
        api.reply('POST responses', {
          status: 429,
          body: xaiError(
            'Too many requests: rate limit reached for grok-4.7',
            'resource-exhausted',
          ),
        });
      }
      await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
    }
  }
  clock.now = NOW - 3 * 60 * 1000;
  await ask('chat', 11200, 340);
  clock.now = NOW;
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language })).data.content;
  }
  app.usage.stop();
  await gladys.fake.shutdown();
  await api.close();
  rmSync(dir, { recursive: true, force: true });
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
