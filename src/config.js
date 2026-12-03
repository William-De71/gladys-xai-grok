// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the administrator in Gladys from the `config_schema` of the
// manifest; the SDK fetches it (`gladys.getConfig()`) and notifies every
// change (`gladys.onConfigUpdated()`). This module provides the defaults and
// normalizes what arrives, so the rest of the code never deals with
// `undefined`, a number typed as a string, or a model the select no longer
// offers.
// -----------------------------------------------------------------------------

/**
 * The Grok models offered in the Configuration screen. The ids are the exact
 * API ids (docs.grok.com/developers/models, checked 2026-12-03): they are
 * stored by users, so an id leaves this list only when xAI retires the model
 * (and xAI then redirects the retired slug to a newer model, as on
 * 2026-05-15). `custom` hands the choice to the free `custom_model` field.
 *
 * `effort`: the `reasoning.effort` values the model accepts, among those the
 * configuration offers (`xhigh` exists on 4.6 and 4.7 but is too slow for a
 * home assistant). Grok 4.7 and 4.6 cannot turn reasoning off (`none` is a
 * 400); only Grok 4.3 accepts `none`. The non-reasoning Grok 4.20 takes no
 * effort at all: an empty list means "never send the parameter".
 */
export const MODELS = {
  'grok-4.7': {
    name: 'Grok 4.7',
    effort: ['low', 'medium', 'high'],
  },
  'grok-4.6': {
    name: 'Grok 4.6',
    effort: ['low', 'medium', 'high'],
  },
  'grok-4.3': {
    name: 'Grok 4.3',
    effort: ['none', 'low', 'medium'],
  },
  'grok-4.20-0309-non-reasoning': {
    name: 'Grok 4.20 (non-reasoning)',
    effort: [],
  },
};

export const CUSTOM_MODEL = 'custom';

/** The reasoning levels of the configuration (`reasoning` select), least first. */
export const EFFORT_LEVELS = ['none', 'low', 'medium', 'high'];

/** A model id typed by hand: what xAI API ids look like. */
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,99}$/;

/** Bounds of the `max_tokens` field, mirrored by the manifest. */
export const MAX_TOKENS_MIN = 1024;
export const MAX_TOKENS_MAX = 128000;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // The xAI API key. A `secret` field: no default, never logged.
  api_key: '',
  // The model of the chat, the scene `ai.ask` action, the weekly digest and
  // the web search action.
  model: 'grok-4.7',
  // The model of the intent router, which runs before every chat turn and must
  // answer within 20 s: Grok 4.3 without reasoning is fast and cheap.
  fast_model: 'grok-4.3',
  // The id used by a select set to "custom" (a newer model, a dated release…).
  custom_model: '',
  // How hard the chat model reasons.
  reasoning: 'low',
  // Visible output budget of one answer (xAI does not count the reasoning in
  // `max_output_tokens`).
  max_tokens: 8000,
};

/**
 * @description Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] - Config returned by the SDK.
 * @returns {object} The normalized config.
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const customModel = String(config.custom_model ?? '').trim();
  return {
    api_key: String(config.api_key ?? '').trim(),
    model: pickModel(config.model, DEFAULT_CONFIG.model),
    fast_model: pickModel(config.fast_model, DEFAULT_CONFIG.fast_model),
    custom_model: MODEL_ID_PATTERN.test(customModel) ? customModel : '',
    reasoning: EFFORT_LEVELS.includes(config.reasoning)
      ? config.reasoning
      : DEFAULT_CONFIG.reasoning,
    max_tokens: clampInteger(config.max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX),
  };
}

/**
 * @description The model id to call for a select value.
 * @param {object} config - The normalized config.
 * @param {'model'|'fast_model'} key - Which select.
 * @returns {string|null} The API model id, null when "custom" has no id.
 */
export function resolveModel(config, key) {
  const value = config[key];
  if (value === CUSTOM_MODEL) {
    return config.custom_model || null;
  }
  return value;
}

/**
 * @description The display name of a model id.
 * @param {string} id - An API model id.
 * @returns {string} "Grok 4.7", or the id itself.
 */
export function modelName(id) {
  return MODELS[id]?.name ?? id;
}

/**
 * @description The `reasoning.effort` to send for a model.
 * @param {string} id - The API model id.
 * @param {string} level - The wanted level (`none`, `low`, `medium`, `high`).
 * @returns {string|undefined} The value to send, undefined to send none (a
 * model without reasoning effort).
 */
export function effortFor(id, level) {
  const accepted = MODELS[id]?.effort;
  if (accepted && accepted.length === 0) {
    return undefined;
  }
  if (!accepted) {
    // A custom model: send the level as asked, `none` as `low` (Grok 4.7
    // and 4.6 refuse `none`, and leaving the parameter out means `high`, far
    // too slow for the router). A refusal is caught by the chat handler,
    // which retries without the parameter.
    return level === 'none' ? 'low' : level;
  }
  if (accepted.includes(level)) {
    return level;
  }
  // The closest level above: Grok 4.7 and 4.6 start at low; above the
  // highest one (`high` on Grok 4.3), its highest.
  const wanted = EFFORT_LEVELS.indexOf(level);
  const above = accepted.find((value) => EFFORT_LEVELS.indexOf(value) >= wanted);
  return above ?? accepted[accepted.length - 1];
}

/**
 * @description A select value kept when known, else the default.
 * @param {unknown} value - The value.
 * @param {string} fallback - The default.
 * @returns {string} A model key or "custom".
 */
function pickModel(value, fallback) {
  if (value === CUSTOM_MODEL || (typeof value === 'string' && value in MODELS)) {
    return value;
  }
  return fallback;
}

/**
 * @description An integer within bounds.
 * @param {unknown} value - The value.
 * @param {number} min - The minimum.
 * @param {number} max - The maximum.
 * @returns {number} The integer.
 */
function clampInteger(value, min, max) {
  // An emptied field arrives as '' or null: Number('') is 0, not "unset".
  const number = value === '' || value === null ? NaN : Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_CONFIG.max_tokens;
  }
  return Math.min(max, Math.max(min, number));
}
