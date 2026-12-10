import { normalizeInputModalities } from '../shared/contracts.js'

/** Provider-only discovery reads DSH's installed catalog, never endpoint APIs. */
export async function loadNativeCatalog(providers, discover) {
  if (typeof discover !== 'function') throw new Error('NATIVE_CATALOG_UNAVAILABLE')
  const contexts = Object.create(null)
  const inputs = Object.create(null)
  // Bound concurrency on large profiles; no API URL or credential is sent.
  for (let offset = 0; offset < providers.length; offset += 4) {
    await Promise.all(
      providers.slice(offset, offset + 4).map(async (provider) => {
        const response = await discover(provider)
        if (!response.ok) {
          if (response.error?.code !== 'llm/model-discovery-rejected') throw new Error('NATIVE_CATALOG_UNAVAILABLE')
          contexts[provider] = {}
          inputs[provider] = {}
          return
        }
        contexts[provider] = Object.fromEntries(
          response.value
            .filter(
              (row) => typeof row.id === 'string' && Number.isSafeInteger(row.contextWindow) && row.contextWindow > 0,
            )
            .map((row) => [row.id, row.contextWindow]),
        )
        inputs[provider] = Object.fromEntries(
          response.value
            .map((row) => [row.id, normalizeInputModalities(row.inputModalities)])
            .filter(([id, modalities]) => typeof id === 'string' && modalities !== undefined),
        )
      }),
    )
  }
  return { contexts, inputs }
}

/** Provider-only context window map kept for callers reading only native capacities. */
export async function loadNativeContexts(providers, discover) {
  return (await loadNativeCatalog(providers, discover)).contexts
}
