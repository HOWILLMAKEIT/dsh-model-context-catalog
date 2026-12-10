import assert from 'node:assert/strict'
import test from 'node:test'

import {
  activeCatalogFromSettings,
  catalogEntryKey,
  catalogSettingsEntries,
  contextMetadata,
  planPiAiContextUpdate,
} from '../src/domain/catalog.js'

const catalog = [
  { provider: 'glm-coding', model: 'glm-5.3', contextWindow: 1_000_000 },
  { provider: 'glm-coding', model: 'glm-5.3-flash', contextWindow: 1_000_000 },
  { provider: 'ark-agent-plan-cn', model: 'glm-5.3', contextWindow: 1_024_000 },
]

test('an empty user catalog never supplies model capacities', () => {
  assert.deepEqual(catalogSettingsEntries(), {})
  assert.equal(contextMetadata('glm-coding', 'glm-5.3'), undefined)
  const plan = planPiAiContextUpdate({ providers: { 'glm-coding': { models: [{ id: 'glm-5.3' }] } } })
  assert.deepEqual(plan.ops, [])
})

test('corrects the configured GLM routes and preserves every other field', () => {
  const section = {
    providers: {
      'glm-coding': {
        baseURL: 'https://example.invalid/v4',
        models: [
          { id: 'glm-5.3', name: 'GLM', maxTokens: 123 },
          { id: 'glm-5.3-flash', input: ['text'], contextWindow: 262_144 },
          { id: 'future-model', contextWindow: 42 },
        ],
      },
    },
  }

  const plan = planPiAiContextUpdate(section, catalog)
  assert.deepEqual(
    plan.corrections.map(({ provider, model, from, to }) => ({ provider, model, from, to })),
    [
      { provider: 'glm-coding', model: 'glm-5.3', from: undefined, to: 1_000_000 },
      { provider: 'glm-coding', model: 'glm-5.3-flash', from: 262_144, to: 1_000_000 },
    ],
  )
  assert.deepEqual(plan.patch.providers['glm-coding'].models, [
    { id: 'glm-5.3', name: 'GLM', maxTokens: 123, contextWindow: 1_000_000 },
    { id: 'glm-5.3-flash', input: ['text'], contextWindow: 1_000_000 },
    { id: 'future-model', contextWindow: 42 },
  ])
  assert.equal(section.providers['glm-coding'].models[0].contextWindow, undefined)
})

test('returns no patch when configured capacities already match', () => {
  const plan = planPiAiContextUpdate(
    {
      providers: {
        'glm-coding': {
          models: [
            { id: 'glm-5.3', contextWindow: 1_000_000 },
            { id: 'glm-5.3-flash', contextWindow: 1_000_000 },
          ],
        },
      },
    },
    catalog,
  )
  assert.equal(plan.patch, null)
  assert.deepEqual(plan.corrections, [])
})

test('keeps route-specific limits for the same model id', () => {
  assert.equal(contextMetadata('glm-coding', 'glm-5.3', catalog).contextWindow, 1_000_000)
  assert.equal(contextMetadata('ark-agent-plan-cn', 'glm-5.3', catalog).contextWindow, 1_024_000)
})

test('round-trips the settings catalog and omits disabled entries', () => {
  const entries = catalogSettingsEntries(catalog)
  const key = catalogEntryKey('glm-coding', 'glm-5.3')
  entries[key] = { ...entries[key], enabled: false }
  entries['custom::model'] = {
    provider: 'custom',
    model: 'model',
    contextWindow: 42_000,
    sourceUrl: 'https://example.invalid',
    note: 'user entry',
    enabled: true,
  }
  const active = activeCatalogFromSettings(entries)
  assert.equal(
    active.some((item) => item.provider === 'glm-coding' && item.model === 'glm-5.3'),
    false,
  )
  assert.equal(active.find((item) => item.provider === 'custom').contextWindow, 42_000)
})

test('ignores malformed, unknown, and catalog-only provider rows', () => {
  const plan = planPiAiContextUpdate({
    providers: {
      broken: null,
      unknown: { models: [{ id: 'x' }] },
      'ark-agent-plan-cn': { displayName: 'base supplies models elsewhere' },
    },
  })
  assert.equal(plan.patch, null)
})

test('plans input modality mutations alongside contextWindow without touching unmanaged routes', () => {
  const section = {
    providers: {
      dmx: {
        models: [
          { id: 'gpt-5.4', contextWindow: 1_050_000, input: [] },
          { id: 'deepseek-reasoner', input: ['text', 'image'] },
          { id: 'legacy', contextWindow: 64_000, input: ['text', 'image'] },
        ],
      },
    },
  }
  const managed = [
    { provider: 'dmx', model: 'gpt-5.4', contextWindow: 1_050_000, input: ['text', 'image'] },
    { provider: 'dmx', model: 'deepseek-reasoner', contextWindow: 128_000, input: ['text'] },
    { provider: 'dmx', model: 'legacy', contextWindow: 128_000 },
  ]
  const plan = planPiAiContextUpdate(section, managed)
  assert.deepEqual(plan.ops, [
    { op: 'set', path: ['providers', 'dmx', 'models', '0', 'input'], value: ['text', 'image'] },
    { op: 'set', path: ['providers', 'dmx', 'models', '1', 'contextWindow'], value: 128_000 },
    { op: 'set', path: ['providers', 'dmx', 'models', '1', 'input'], value: ['text'] },
    { op: 'set', path: ['providers', 'dmx', 'models', '2', 'contextWindow'], value: 128_000 },
  ])
  assert.deepEqual(plan.patch.providers.dmx.models[2].input, ['text', 'image'])
  assert.throws(
    () => planPiAiContextUpdate(section, [{ provider: 'dmx', model: 'gpt-5.4', contextWindow: 1000, input: ['pdf'] }]),
    /invalid input modalities/,
  )
})
