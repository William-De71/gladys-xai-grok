import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  effortFor,
  modelName,
  normalizeConfig,
  resolveModel,
} from '../src/config.js';

test('defaults fill an empty or broken configuration', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
  const config = normalizeConfig({
    api_key: '  abc  ',
    model: 'grok-3',
    fast_model: 'custom',
    custom_model: 'bad id with spaces',
    reasoning: 'xhigh',
    max_tokens: '999999',
  });
  assert.equal(config.api_key, 'abc');
  assert.equal(config.model, 'grok-4.7', 'an unknown model falls back');
  assert.equal(config.fast_model, 'custom');
  assert.equal(config.custom_model, '', 'an id that cannot be a model id is ignored');
  assert.equal(config.reasoning, 'low');
  assert.equal(config.max_tokens, 128000);
  assert.equal(normalizeConfig({ max_tokens: 'x' }).max_tokens, 8000);
  assert.equal(normalizeConfig({ max_tokens: '' }).max_tokens, 8000, 'an emptied field');
  assert.equal(normalizeConfig({ max_tokens: null }).max_tokens, 8000);
  assert.equal(normalizeConfig({ max_tokens: 10 }).max_tokens, 1024);
});

test('a select set to "custom" calls the custom id, null when it is empty', () => {
  const config = normalizeConfig({ model: 'custom', custom_model: ' grok-4.7-latest ' });
  assert.equal(resolveModel(config, 'model'), 'grok-4.7-latest');
  assert.equal(resolveModel(config, 'fast_model'), 'grok-4.3');
  assert.equal(resolveModel(normalizeConfig({ model: 'custom' }), 'model'), null);
  assert.equal(modelName('grok-4.7'), 'Grok 4.7');
  assert.equal(modelName('grok-4.20-0309-non-reasoning'), 'Grok 4.20 (non-reasoning)');
  assert.equal(modelName('grok-5'), 'grok-5');
});

test('reasoning effort: only values each model accepts', () => {
  const levels = ['none', 'low', 'medium', 'high'];
  // Grok 4.7 and 4.6 cannot turn reasoning off: none is a 400 there.
  for (const id of ['grok-4.7', 'grok-4.6']) {
    assert.deepEqual(
      levels.map((level) => effortFor(id, level)),
      ['low', 'low', 'medium', 'high'],
      id,
    );
  }
  // Grok 4.3 turns it off and stops at medium.
  assert.deepEqual(
    levels.map((level) => effortFor('grok-4.3', level)),
    ['none', 'low', 'medium', 'medium'],
  );
  // The non-reasoning model never gets the parameter.
  assert.deepEqual(
    levels.map((level) => effortFor('grok-4.20-0309-non-reasoning', level)),
    [undefined, undefined, undefined, undefined],
  );
  // Custom: as asked, none as low (left out, Grok would reason high).
  assert.equal(effortFor('grok-4.7-latest', 'medium'), 'medium');
  assert.equal(effortFor('grok-4.7-latest', 'none'), 'low');
});
