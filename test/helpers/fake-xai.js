// -----------------------------------------------------------------------------
// A fake xAI API on 127.0.0.1, for the tests: real HTTP, no network.
//
// Every request is recorded (`requests`); the answer of each route comes from
// a queue of handlers (`reply(route, handler)`), or a default one. A handler
// returns `{ status, body, headers }`. The fixtures follow the API reference
// of POST /v1/responses and GET /v1/models/{model} (docs.grok.com,
// rest-api-reference, checked 2026-12-03): they are not captured from the
// real API, except the refusal of a wrong key (HTTP 400 invalid-argument,
// observed on 2026-12-03 with a made-up key).
//
// `node --test` also runs this file: nothing starts on import.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';

export const API_KEY = 'xai-TestXaiKey0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV';

/**
 * @description An assistant message output item.
 * @param {string} text - The text.
 * @returns {object} The item.
 */
export function messageItem(text) {
  return {
    type: 'message',
    id: 'msg_5808284d-ae14-9981-9289-73515f67ebda',
    status: 'completed',
    role: 'assistant',
    content: [{ type: 'output_text', text, annotations: [] }],
  };
}

/**
 * @description A function call output item.
 * @param {string} name - The function.
 * @param {object} args - The arguments.
 * @param {string} [callId] - The call id.
 * @returns {object} The item.
 */
export function callItem(name, args, callId = 'call-5faadddf-0') {
  return {
    type: 'function_call',
    id: `fc_${callId}`,
    call_id: callId,
    name,
    arguments: JSON.stringify(args),
    status: 'completed',
  };
}

/**
 * @description A reasoning output item (store: false, encrypted).
 * @param {string} [secret] - The encrypted content.
 * @returns {object} The item.
 */
export function reasoningItem(secret = 'Hfq+g7jQencrypted4QfQnY') {
  return { type: 'reasoning', id: 'rs_5808284d', summary: [], encrypted_content: secret };
}

/**
 * @description A Response object.
 * @param {Array<object>} [output] - The output items.
 * @param {object} [extra] - `{ status, incomplete_details, usage, model, citations }`.
 * @returns {object} The body.
 */
export function responded(output = [messageItem('Bonjour !')], extra = {}) {
  return {
    id: extra.id ?? '5808284d-ae14-9981-9289-73515f67ebda',
    object: 'response',
    created_at: 1781829888,
    status: extra.status ?? 'completed',
    error: null,
    incomplete_details: extra.incomplete_details ?? null,
    model: extra.model ?? 'grok-4.7',
    output,
    store: false,
    ...(extra.citations ? { citations: extra.citations } : {}),
    usage: extra.usage ?? {
      input_tokens: 1200,
      input_tokens_details: { cached_tokens: 1024 },
      output_tokens: 80,
      output_tokens_details: { reasoning_tokens: 30 },
      total_tokens: 1280,
      num_sources_used: 0,
      num_server_side_tools_used: 0,
      // 176 in at $2, 1,024 cached at $0.50, 80 out at $6 per million.
      cost_in_usd_ticks: 13_440_000,
    },
  };
}

/**
 * @description An xAI error body: `{ code, error }`, `error` a string.
 * @param {string} message - The message.
 * @param {string} [code] - The code (`invalid-argument`, `permission-denied`…).
 * @returns {object} The body.
 */
export function xaiError(message, code = 'invalid-argument') {
  return { code, error: message };
}

/**
 * @description Start the fake API.
 * @returns {Promise<object>} `{ url, requests, reply, close }`.
 */
export async function startFakeXai() {
  const requests = [];
  const queues = new Map();
  const defaults = {
    'POST responses': () => ({ status: 200, body: responded() }),
    'GET model': (request) => ({
      status: 200,
      body: { id: request.model, object: 'model', created: 1781829888, owned_by: 'xai' },
    }),
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = decodeURIComponent(req.url);
      const model = /^\/v1\/models\/([^/]+)$/.exec(path)?.[1];
      let route = `${req.method} ${path}`;
      if (model) {
        route = `${req.method} model`;
      } else if (path === '/v1/responses') {
        route = `${req.method} responses`;
      }
      const auth = String(req.headers.authorization ?? '');
      const request = {
        route,
        path,
        model,
        apiKey: auth.startsWith('Bearer ') ? auth.slice(7) : null,
        body: raw ? JSON.parse(raw) : null,
      };
      requests.push(request);
      let answer;
      if (request.apiKey !== API_KEY) {
        answer = {
          status: 400,
          body: xaiError(
            'Incorrect API key provided. You can obtain an API key from https://console.x.ai.',
          ),
        };
      } else {
        const queue = queues.get(route);
        const handler = queue?.length ? queue.shift() : defaults[route];
        answer = handler
          ? handler(request)
          : { status: 404, body: xaiError('Not found', 'not-found') };
      }
      res.writeHead(answer.status, {
        'Content-Type': 'application/json',
        ...(answer.headers ?? {}),
      });
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}/v1`,
    requests,
    /**
     * @description Queue the answer of the next request of a route.
     * @param {string} route - "POST responses" or "GET model".
     * @param {Function|object} handler - `(request) => answer`, or the answer.
     */
    reply(route, handler) {
      if (!queues.has(route)) {
        queues.set(route, []);
      }
      queues.get(route).push(typeof handler === 'function' ? handler : () => handler);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
