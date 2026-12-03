// -----------------------------------------------------------------------------
// Scene action `web_search`: a question answered by Grok with the search
// tools xAI runs on its own servers (`tools: [{ type: "web_search" }]` and/or
// `{ type: "x_search" }`, docs.grok.com/developers/tools, checked
// 2026-12-03). The chat of Gladys has no web access; this action gives a
// scene a fresh answer ("the news of the day", "what do people say on X
// about the storm?") to send in a notification or to read aloud.
//
// The chat model answers, with low reasoning and at most a few search turns
// (`max_turns`): a search costs $5 per 1,000 calls on the web, $5 per 1,000
// X posts read, plus the tokens of the pages read. The exact cost comes back
// in the usage and is counted like any answer.
//
// Inline citations are turned off (`include: ["no_inline_citations"]`):
// "[[1]](https://…)" means nothing in an SMS. The sources come back as a
// separate output, the cited ones first. The timezone of Gladys localizes
// the search (`user_location`).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { effortFor, resolveModel } from './config.js';
import { costOf, toOpenAiUsage } from './convert.js';
import { ERROR_KINDS, XaiError } from './xai-api.js';

const logger = createLogger({ name: 'web-search' });

export const WEB_SEARCH_TIMEOUT_MS = 85_000;
/** The values of the `source` select of the action (stored in scenes, forever). */
export const SEARCH_SOURCES = ['web', 'x', 'web_x'];
/** Search turns at most: bounds the cost of one question. */
export const MAX_TURNS = 5;
const MAX_QUESTION = 1000;
const MAX_ANSWER = 10_000;
const MAX_SOURCES = 5;
const MAX_DOMAINS = 5;
const MAX_HANDLES = 20;
const MAX_OUTPUT_TOKENS = 4000;

const INSTRUCTIONS =
  'You answer for a home automation scene: the text may be read aloud or sent as a phone notification. ' +
  'Search when the question needs fresh facts. Answer in the language of the question, briefly ' +
  '(a few sentences), in plain text without Markdown, links, citation marks or source list.';

/**
 * @description A comma (or space) separated list, cleaned and bounded.
 * @param {unknown} value - The text typed in the scene.
 * @param {number} max - Items kept at most.
 * @param {(item: string) => string} clean - Per item.
 * @param {RegExp} pattern - What a valid item looks like.
 * @returns {Array<string>} The items.
 */
function listOf(value, max, clean, pattern) {
  const items = String(value ?? '')
    .split(/[\s,;]+/)
    .map(clean)
    .filter((item) => pattern.test(item));
  return [...new Set(items)].slice(0, max);
}

/**
 * @description Domains typed by the user: "lemonde.fr, https://www.meteo.fr/x" ->
 * ["lemonde.fr", "www.meteo.fr"].
 * @param {unknown} value - The field.
 * @returns {Array<string>} At most 5 domains (the API limit).
 */
export function parseDomains(value) {
  return listOf(
    value,
    MAX_DOMAINS,
    (item) =>
      item
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/[/?#].*$/, ''),
    /^[a-z0-9-]+(\.[a-z0-9-]+)+$/,
  );
}

/**
 * @description X handles typed by the user: "@MeteoFrance, Vigicrues" ->
 * ["MeteoFrance", "Vigicrues"].
 * @param {unknown} value - The field.
 * @returns {Array<string>} At most 20 handles (the API limit).
 */
export function parseHandles(value) {
  return listOf(value, MAX_HANDLES, (item) => item.replace(/^@/, ''), /^[A-Za-z0-9_]{1,15}$/);
}

/**
 * @description The search tools of a request.
 * @param {object} fields - The fields of the action.
 * @param {string} [timeZone] - The timezone of Gladys.
 * @returns {Array<object>} The tools.
 */
export function searchTools(fields = {}, timeZone) {
  const source = SEARCH_SOURCES.includes(fields.source) ? fields.source : 'web';
  const tools = [];
  if (source === 'web' || source === 'web_x') {
    const web = { type: 'web_search' };
    const domains = parseDomains(fields.domains);
    if (domains.length > 0) {
      web.allowed_domains = domains;
    }
    if (timeZone) {
      web.user_location = { type: 'approximate', timezone: timeZone };
    }
    tools.push(web);
  }
  if (source === 'x' || source === 'web_x') {
    const x = { type: 'x_search' };
    const handles = parseHandles(fields.x_handles);
    if (handles.length > 0) {
      x.allowed_x_handles = handles;
    }
    tools.push(x);
  }
  return tools;
}

/**
 * @description The answer and the sources of a Response: the URLs cited in
 * the text (annotations) first, then the others xAI read (`citations`).
 * @param {object} response - The Response object.
 * @returns {{ answer: string, sources: Array<string> }} What was found.
 */
export function readAnswer(response) {
  let answer = '';
  const cited = [];
  for (const item of Array.isArray(response?.output) ? response.output : []) {
    if (item?.type !== 'message') {
      continue;
    }
    for (const part of Array.isArray(item.content) ? item.content : []) {
      if (part?.type !== 'output_text' || typeof part.text !== 'string') {
        continue;
      }
      answer += part.text;
      for (const annotation of Array.isArray(part.annotations) ? part.annotations : []) {
        if (annotation?.type === 'url_citation' && typeof annotation.url === 'string') {
          cited.push(annotation.url);
        }
      }
    }
  }
  const all = [...cited, ...(Array.isArray(response?.citations) ? response.citations : [])];
  const sources = [...new Set(all.filter((url) => /^https?:\/\//.test(String(url))))];
  answer = answer
    // Inline citations, in case xAI added some anyway: [[1]](https://…).
    .replace(/\s*\[\[\d+\]\]\([^)]*\)/g, '')
    .trim();
  return { answer, sources };
}

/**
 * @description Create the scene action handler.
 * @param {object} options - Options.
 * @param {object} options.client - The xAI client.
 * @param {() => object} options.getConfig - The normalized config.
 * @param {object} [options.usage] - The usage store.
 * @param {string} [options.timeZone] - The timezone of Gladys.
 * @param {(err: XaiError, context: object) => void} [options.onFailure] - Failure hook.
 * @param {() => void} [options.onSuccess] - Success hook.
 * @param {() => number} [options.now] - Clock.
 * @returns {(fields: object) => Promise<object>} The handler: `{ answer, sources }`.
 */
export function createWebSearchHandler({
  client,
  getConfig,
  usage,
  timeZone,
  onFailure = () => {},
  onSuccess = () => {},
  now = Date.now,
}) {
  return async function webSearch(fields = {}) {
    const question = String(fields.question ?? '').trim();
    if (!question) {
      throw new Error('The question is empty');
    }
    const config = getConfig();
    const model = resolveModel(config, 'model');
    const started = now();
    try {
      if (!model) {
        throw new XaiError(
          ERROR_KINDS.MODEL,
          'The configuration chooses a custom model but the custom model id is empty',
        );
      }
      const extra = String(fields.instructions ?? '').trim();
      const body = {
        model,
        input: [
          {
            type: 'message',
            role: 'system',
            content: extra ? `${INSTRUCTIONS}\n${extra.slice(0, MAX_QUESTION)}` : INSTRUCTIONS,
          },
          { type: 'message', role: 'user', content: question.slice(0, MAX_QUESTION) },
        ],
        tools: searchTools(fields, timeZone),
        include: ['no_inline_citations'],
        max_turns: MAX_TURNS,
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
      };
      const effort = effortFor(model, 'low');
      if (effort !== undefined) {
        body.reasoning = { effort };
      }
      const response = await client.createResponse(body, { timeoutMs: WEB_SEARCH_TIMEOUT_MS });
      if (response?.status === 'failed') {
        throw new XaiError(
          ERROR_KINDS.SERVER,
          `xAI could not answer: ${String(response?.error?.message ?? 'the response failed').slice(0, 300)}`,
        );
      }
      const { answer, sources } = readAnswer(response);
      if (!answer) {
        throw new XaiError(ERROR_KINDS.SERVER, 'Grok returned no text for this question');
      }
      const ms = now() - started;
      const searches = Number(response?.usage?.num_server_side_tools_used) || 0;
      logger.info(
        `web search: answered in ${(ms / 1000).toFixed(1)} s after ${searches} search(es), ` +
          `${sources.length} source(s)`,
      );
      usage?.recordSuccess({
        use: 'web',
        model,
        usage: toOpenAiUsage(response?.usage),
        ms,
        cost: costOf(response?.usage),
      });
      onSuccess();
      return {
        answer: answer.slice(0, MAX_ANSWER),
        sources: sources.slice(0, MAX_SOURCES).join('\n'),
      };
    } catch (err) {
      const error =
        err instanceof XaiError
          ? err
          : new XaiError(ERROR_KINDS.SERVER, err?.message ?? String(err));
      logger.warn(`web search failed (${error.kind}): ${error.message}`);
      usage?.recordError({ use: 'web', model, kind: error.kind, message: error.message });
      onFailure(error, { use: 'web', model });
      throw error;
    }
  };
}
