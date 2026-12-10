/** Stable DSH service names, route identity, and metadata validation shared by host and browser. */
export const CLIENT_ID = 'dsh-model-context-catalog'
export const CATALOG_SETTINGS_NAMESPACE = 'model-context-catalog'
export const MODEL_SETTINGS_NAMESPACE = 'llm-pi-ai'
export const LOCALE_NAMESPACE = 'settings.modelContextCatalog'
export const INPUT_MODALITIES = Object.freeze(['text', 'image'])
export const DSH_SCHEMA_DEFAULT_CONTEXT_WINDOWS = Object.freeze([1_000_000, 262_144])
export const routeKey = (provider, model) => `${provider}\u0000${model}`
export const catalogEntryKey = (provider, model) => `${provider}::${model}`
export const validContextWindow = (value) => Number.isSafeInteger(value) && value > 0

/** Keep only DSH-supported request input modalities in canonical order; absent or empty means undeclared. */
export function normalizeInputModalities(value) {
  if (!Array.isArray(value)) return undefined
  const normalized = INPUT_MODALITIES.filter((modality) => value.includes(modality))
  return normalized.length > 0 ? normalized : undefined
}

export const validInputModalities = (value) => normalizeInputModalities(value) !== undefined
export const inputModalityKey = (value) => normalizeInputModalities(value)?.join('+') ?? ''

export function parseInputModalityKey(key) {
  if (key === 'text') return ['text']
  if (key === 'text+image') return ['text', 'image']
  if (key === 'image') return ['image']
  return undefined
}

export const sameInputModalities = (left, right) => inputModalityKey(left) === inputModalityKey(right)
