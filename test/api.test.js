import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  codeOf,
  createXaiClient,
  ERROR_KINDS,
  errorMessageOf,
  kindOfStatus,
  maskKeys,
  XaiError,
  parseRetryAfter,
} from '../src/xai-api.js';
import { API_KEY, xaiError, startFakeXai } from './helpers/fake-xai.js';

const client = (api, options = {}) => {
  const waits = [];
  const instance = createXaiClient({
    getApiKey: () => options.key ?? API_KEY,
    baseUrl: api.url,
    sleep: async (ms) => {
      waits.push(ms);
    },
    ...options,
  });
  return { instance, waits };
};

const HI = { model: 'grok-4.3', input: 'hi', store: false };

test('sends the key as a Bearer token, never in the URL', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  const { instance } = client(api);
  const body = await instance.createResponse(HI);
  assert.equal(body.output[0].content[0].text, 'Bonjour !');
  assert.equal(api.requests[0].apiKey, API_KEY);
  assert.equal(api.requests[0].path, '/v1/responses');
  assert.deepEqual(api.requests[0].body, HI);
  assert.ok(!api.requests[0].path.includes(API_KEY));
  const model = await instance.getModel('grok-4.3');
  assert.equal(model.id, 'grok-4.3');
  assert.equal(api.requests[1].path, '/v1/models/grok-4.3');
});

test('no key: fails before any request', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  const { instance } = client(api, { key: '' });
  await assert.rejects(
    instance.createResponse(HI),
    (err) => err instanceof XaiError && err.kind === ERROR_KINDS.AUTH,
  );
  assert.equal(api.requests.length, 0);
});

test('HTTP failures become error kinds, the key never in the message', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  // xAI refuses an unknown key with a 400, not a 401.
  const { instance } = client(api, { key: 'xai-WrongKey0123456789abcdefghijkl' });
  await assert.rejects(
    instance.createResponse(HI),
    (err) =>
      err.kind === ERROR_KINDS.AUTH &&
      err.status === 400 &&
      /HTTP 400 invalid-argument: Incorrect API key provided/.test(err.message) &&
      !err.message.includes('WrongKey'),
  );
  const good = client(api).instance;
  api.reply('GET model', {
    status: 404,
    body: xaiError(
      'The model grok-9 does not exist or your team does not have access to it.',
      'not-found',
    ),
  });
  await assert.rejects(good.getModel('grok-9'), (err) => err.kind === ERROR_KINDS.MODEL);
  api.reply('POST responses', {
    status: 400,
    body: xaiError('Model grok-4.7 does not support parameter reasoningEffort with value none.'),
  });
  await assert.rejects(
    good.createResponse(HI),
    (err) => err.kind === ERROR_KINDS.REQUEST && /reasoningEffort/.test(err.message),
  );
  api.reply('POST responses', {
    status: 403,
    body: xaiError('Your API key or team is blocked.', 'permission-denied'),
  });
  await assert.rejects(good.createResponse(HI), (err) => err.kind === ERROR_KINDS.AUTH);
  api.reply('POST responses', { status: 200, body: 'not json' });
  await assert.rejects(
    good.createResponse(HI, { retries: false }),
    (err) => err.kind === ERROR_KINDS.SERVER,
  );
});

test('a billing refusal fails at once: waiting never brings credits back', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  const { instance, waits } = client(api);
  const refusals = [
    [
      403,
      "Your newly created team doesn't have any credits yet. You can purchase credits on console.x.ai.",
    ],
    [429, 'Your team has either used all available credits or reached its monthly spending limit.'],
  ];
  for (const [status, message] of refusals) {
    api.reply('POST responses', { status, body: xaiError(message, 'permission-denied') });
    await assert.rejects(
      instance.createResponse(HI),
      (err) => err.kind === ERROR_KINDS.BILLING && err.status === status,
    );
  }
  assert.equal(api.requests.length, 2);
  assert.deepEqual(waits, []);
});

test('429 and 5xx are retried with Retry-After or backoff, then give up', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  const { instance, waits } = client(api);
  api.reply('POST responses', {
    status: 429,
    headers: { 'retry-after': '2' },
    body: xaiError('Too many requests: rate limit reached for grok-4.3', 'resource-exhausted'),
  });
  api.reply('POST responses', {
    status: 503,
    body: xaiError('The service is temporarily unavailable', 'unavailable'),
  });
  const body = await instance.createResponse(HI);
  assert.equal(body.status, 'completed');
  assert.deepEqual(waits, [2000, 2000]);
  for (let i = 0; i < 3; i += 1) {
    api.reply('POST responses', {
      status: 429,
      body: xaiError('Slow down', 'resource-exhausted'),
    });
  }
  await assert.rejects(instance.createResponse(HI), (err) => err.kind === ERROR_KINDS.RATE_LIMIT);
  assert.equal(api.requests.length, 6);
  // The connection check never retries.
  api.reply('GET model', {
    status: 500,
    body: xaiError('server error', 'internal'),
  });
  await assert.rejects(instance.getModel('x'), (err) => err.kind === ERROR_KINDS.SERVER);
  assert.equal(api.requests.length, 7);
});

test('a wait that would not fit in the deadline fails at once with the real reason', async (t) => {
  const api = await startFakeXai();
  t.after(api.close);
  const { instance, waits } = client(api);
  api.reply('POST responses', {
    status: 429,
    headers: { 'retry-after': '37' },
    body: xaiError('Rate limit reached for tokens per minute', 'resource-exhausted'),
  });
  await assert.rejects(
    instance.createResponse(HI, { timeoutMs: 18_000 }),
    (err) => err.kind === ERROR_KINDS.RATE_LIMIT,
  );
  assert.deepEqual(waits, []);
});

test('an unreachable API and a timeout are named as such', async () => {
  const unreachable = createXaiClient({
    getApiKey: () => 'k',
    baseUrl: 'http://127.0.0.1:9/v1',
    sleep: async () => {},
  });
  await assert.rejects(
    unreachable.createResponse(HI, { retries: false }),
    (err) => err.kind === ERROR_KINDS.UNREACHABLE,
  );
  const slow = createXaiClient({
    getApiKey: () => 'k',
    fetchImpl: (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      ),
  });
  // AbortSignal.timeout does not keep the process alive: this timer does.
  const hold = setTimeout(() => {}, 1000);
  await assert.rejects(
    slow.createResponse(HI, { timeoutMs: 50, retries: false }),
    (err) => err.kind === ERROR_KINDS.TIMEOUT,
  );
  clearTimeout(hold);
});

test('error bodies and Retry-After are read safely, keys masked', () => {
  assert.equal(
    errorMessageOf(xaiError('Incorrect API key provided: xai-AbCdEf0123456789.')),
    'Incorrect API key provided: xai-***.',
  );
  assert.equal(
    errorMessageOf({ error: { message: 'OpenAI-style body', code: 'x' } }),
    'OpenAI-style body',
  );
  assert.equal(maskKeys('Authorization: Bearer xai-abc123'), 'Authorization: Bearer ***');
  assert.equal(errorMessageOf('x'.repeat(500)).length, 300);
  assert.equal(codeOf(xaiError('m', 'not-found')), 'not-found');
  assert.equal(codeOf({ error: { message: 'm', code: 'model_not_found' } }), 'model_not_found');
  assert.equal(codeOf({ error: 'flat' }), '');
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter(new Date(10_000).toUTCString(), 4000), 6000);
  assert.equal(parseRetryAfter('soon'), null);
  assert.equal(
    kindOfStatus(401, xaiError('No credentials presented.', 'unauthenticated:no-credentials')),
    ERROR_KINDS.AUTH,
  );
  assert.equal(kindOfStatus(400, xaiError('Incorrect API key provided.')), ERROR_KINDS.AUTH);
  assert.equal(kindOfStatus(402), ERROR_KINDS.BILLING);
  assert.equal(
    kindOfStatus(429, xaiError('monthly spending limit reached', 'resource-exhausted')),
    ERROR_KINDS.BILLING,
  );
  assert.equal(
    kindOfStatus(403, xaiError('Your team does not have access to the model grok-4.7')),
    ERROR_KINDS.MODEL,
  );
  assert.equal(kindOfStatus(403, xaiError('Forbidden')), ERROR_KINDS.AUTH);
  assert.equal(kindOfStatus(429), ERROR_KINDS.RATE_LIMIT);
  assert.equal(kindOfStatus(500), ERROR_KINDS.SERVER);
  assert.equal(kindOfStatus(400), ERROR_KINDS.REQUEST);
});
