import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import {
  createWebSearchHandler,
  MAX_TURNS,
  parseDomains,
  parseHandles,
  readAnswer,
  searchTools,
} from '../src/websearch.js';
import { createXaiClient, ERROR_KINDS } from '../src/xai-api.js';
import { API_KEY, messageItem, responded, startFakeXai, xaiError } from './helpers/fake-xai.js';

const setup = async (t, raw = {}) => {
  const api = await startFakeXai();
  t.after(api.close);
  const config = normalizeConfig({ api_key: API_KEY, ...raw });
  const client = createXaiClient({
    getApiKey: () => config.api_key,
    baseUrl: api.url,
    sleep: async () => {},
  });
  const recorded = { success: [], error: [], failures: [], successes: 0 };
  const handler = createWebSearchHandler({
    client,
    getConfig: () => config,
    usage: {
      recordSuccess: (entry) => recorded.success.push(entry),
      recordError: (entry) => recorded.error.push(entry),
    },
    timeZone: 'Europe/Paris',
    onFailure: (err, context) => recorded.failures.push({ kind: err.kind, ...context }),
    onSuccess: () => {
      recorded.successes += 1;
    },
  });
  return { api, handler, recorded };
};

const cited = (text, urls) => ({
  type: 'message',
  role: 'assistant',
  status: 'completed',
  content: [
    {
      type: 'output_text',
      text,
      annotations: urls.map((url, index) => ({
        type: 'url_citation',
        url,
        start_index: 0,
        end_index: 1,
        title: String(index + 1),
      })),
    },
  ],
});

test('asks the chat model with the web search tool, without inline citations', async (t) => {
  const { api, handler, recorded } = await setup(t);
  api.reply('POST responses', {
    status: 200,
    body: responded([cited('Il pleut sur Paris.', ['https://meteofrance.com/a'])], {
      citations: ['https://meteofrance.com/a', 'https://example.org/b'],
      usage: {
        input_tokens: 9000,
        output_tokens: 60,
        total_tokens: 9060,
        num_server_side_tools_used: 2,
        cost_in_usd_ticks: 300_000_000,
      },
    }),
  });
  const out = await handler({ question: 'Quel temps fait-il à Paris ?' });
  assert.deepEqual(out, {
    answer: 'Il pleut sur Paris.',
    sources: 'https://meteofrance.com/a\nhttps://example.org/b',
  });
  const body = api.requests[0].body;
  assert.equal(body.model, 'grok-4.7');
  assert.deepEqual(body.tools, [
    { type: 'web_search', user_location: { type: 'approximate', timezone: 'Europe/Paris' } },
  ]);
  assert.deepEqual(body.include, ['no_inline_citations']);
  assert.equal(body.max_turns, MAX_TURNS);
  assert.equal(body.store, false);
  assert.deepEqual(body.reasoning, { effort: 'low' });
  assert.equal(body.input[0].role, 'system');
  assert.equal(body.input[1].content, 'Quel temps fait-il à Paris ?');
  assert.equal(recorded.success[0].use, 'web');
  assert.equal(recorded.success[0].cost, 0.03);
  assert.equal(recorded.successes, 1);
});

test('X, web and X, websites and accounts become the tools xAI documents', () => {
  assert.deepEqual(searchTools({ source: 'x', x_handles: '@MeteoFrance, VigiCrues' }), [
    { type: 'x_search', allowed_x_handles: ['MeteoFrance', 'VigiCrues'] },
  ]);
  assert.deepEqual(
    searchTools({ source: 'web_x', domains: 'https://www.lemonde.fr/x, francebleu.fr' }).map(
      (tool) => tool.type,
    ),
    ['web_search', 'x_search'],
  );
  assert.deepEqual(searchTools({ source: 'web', domains: 'lemonde.fr' })[0].allowed_domains, [
    'lemonde.fr',
  ]);
  assert.deepEqual(searchTools({ source: 'nonsense' }), [{ type: 'web_search' }]);
  assert.deepEqual(parseDomains('a.fr b.fr c.fr d.fr e.fr f.fr not-a-domain'), [
    'a.fr',
    'b.fr',
    'c.fr',
    'd.fr',
    'e.fr',
  ]);
  assert.deepEqual(parseHandles('@ok_1; bad-handle, waytoolonghandle_x'), ['ok_1']);
});

test('the answer loses inline citations; sources are unique, cited first', () => {
  const { answer, sources } = readAnswer(
    responded([cited('Oui.[[1]](https://b.org) Non.', ['https://b.org'])], {
      citations: ['https://a.org', 'https://b.org', 'ftp://c.org'],
    }),
  );
  assert.equal(answer, 'Oui. Non.');
  assert.deepEqual(sources, ['https://b.org', 'https://a.org']);
  assert.deepEqual(readAnswer({}), { answer: '', sources: [] });
});

test('failures are thrown, counted and reported; an empty question calls nothing', async (t) => {
  const { api, handler, recorded } = await setup(t);
  await assert.rejects(handler({ question: '  ' }), /empty/);
  assert.equal(api.requests.length, 0);
  api.reply('POST responses', {
    status: 429,
    body: xaiError('Your team has reached its monthly spending limit.', 'resource-exhausted'),
  });
  await assert.rejects(handler({ question: 'x' }), (err) => err.kind === ERROR_KINDS.BILLING);
  assert.deepEqual(recorded.failures, [{ kind: 'billing', use: 'web', model: 'grok-4.7' }]);
  api.reply('POST responses', { status: 200, body: responded([]) });
  await assert.rejects(handler({ question: 'x' }), /no text/);
  api.reply('POST responses', {
    status: 200,
    body: { status: 'failed', error: { message: 'boom' } },
  });
  await assert.rejects(handler({ question: 'x' }), /could not answer: boom/);
  assert.equal(recorded.error.length, 3);
});

test('a custom model without id fails without calling xAI; the non-reasoning one gets no effort', async (t) => {
  const empty = await setup(t, { model: 'custom' });
  await assert.rejects(empty.handler({ question: 'x' }), (err) => err.kind === ERROR_KINDS.MODEL);
  assert.equal(empty.api.requests.length, 0);
  const small = await setup(t, { model: 'grok-4.3' });
  small.api.reply('POST responses', { status: 200, body: responded([messageItem('Ok.')]) });
  assert.equal((await small.handler({ question: 'x' })).answer, 'Ok.');
  assert.deepEqual(small.api.requests[0].body.reasoning, { effort: 'low' });
});
