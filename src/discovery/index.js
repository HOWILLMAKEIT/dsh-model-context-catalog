import {
  DSH_SCHEMA_DEFAULT_CONTEXT_WINDOWS,
  catalogEntryKey,
  normalizeInputModalities,
  parseInputModalityKey,
  routeKey,
  sameInputModalities,
  validContextWindow as validWindow,
} from '../shared/contracts.js'
import { createModelMatcher } from './matching.js'
import { capacitySourceNote } from '../domain/source-notes.js'
import { mergeEndpointMatch } from './endpoint-catalog.js'
import { managementChoices, managementInputChoices } from './management.js'
export { loadNativeCatalog, loadNativeContexts } from './native-contexts.js'

/**
 * Distinguish an explicitly configured provider default from llm-pi-ai's
 * schemastery fallback (1,000,000 in DSH >=0.2.1-rc.2; 262,144 earlier).
 * When layered snapshots (`userPi` / `basePi`) are omitted, preserve direct
 * pure-function reads of `profile.defaultContextWindow`.
 */
export function explicitProviderDefaultContext(provider, profile, options = {}) {
  const { userPi, basePi } = options
  if (userPi === undefined && basePi === undefined) {
    return validWindow(profile?.defaultContextWindow) ? profile.defaultContextWindow : undefined
  }
  const userDefault = userPi?.providers?.[provider]?.defaultContextWindow
  if (validWindow(userDefault)) return userDefault
  const baseDefault = basePi?.providers?.[provider]?.defaultContextWindow
  if (validWindow(baseDefault) && !DSH_SCHEMA_DEFAULT_CONTEXT_WINDOWS.includes(baseDefault)) return baseDefault
  return undefined
}

/**
 * Distinguish an explicitly configured provider `defaultInput` from
 * llm-pi-ai's schemastery fallback (`['text']`).
 */
export function explicitProviderDefaultInput(provider, profile, options = {}) {
  const { userPi, basePi } = options
  if (userPi === undefined && basePi === undefined) {
    return normalizeInputModalities(profile?.defaultInput)
  }
  const userDefault = normalizeInputModalities(userPi?.providers?.[provider]?.defaultInput)
  if (userDefault) return userDefault
  const baseDefault = normalizeInputModalities(basePi?.providers?.[provider]?.defaultInput)
  if (baseDefault && baseDefault.includes('image')) return baseDefault
  return undefined
}

/** Candidate discovery and revalidation operate only on configured routes. */
export function createCapacityDiscovery(records, endpointContexts = {}) {
  const matchModel = createModelMatcher(records)
  function scanModels(pi, entries = {}, nativeContexts = {}, options = {}) {
    const rows = []
    const nativeInputs = options.nativeInputs ?? {}
    const managed = new Set(
      Object.values(entries)
        .filter(Boolean)
        .map((entry) => routeKey(entry.provider, entry.model)),
    )
    const seen = new Set()
    for (const [provider, profile] of Object.entries(pi?.providers ?? {})) {
      if (!Array.isArray(profile?.models)) continue
      const providerDefaultWindow = explicitProviderDefaultContext(provider, profile, options)
      const providerDefaultInput = explicitProviderDefaultInput(provider, profile, options)
      for (const model of profile.models) {
        if (!model || typeof model.id !== 'string' || !model.id) continue
        const key = routeKey(provider, model.id)
        if (seen.has(key) || managed.has(key)) continue
        seen.add(key)
        const match = mergeEndpointMatch(
          matchModel(model.id, model.name, provider, profile.displayName),
          endpointContexts[key],
          provider,
          model.id,
          profile.displayName,
        )
        const inherited = nativeContexts[provider]?.[model.id]
        const explicit = validWindow(model.contextWindow)
        const native = model.contextWindow == null && validWindow(inherited)
        const currentWindow = explicit ? model.contextWindow : native ? inherited : providerDefaultWindow
        const windowSource = explicit
          ? 'model'
          : native
            ? 'native'
            : validWindow(currentWindow)
              ? 'provider'
              : undefined
        const isSame =
          validWindow(currentWindow) && match.choices.some((choice) => choice.contextWindow === currentWindow)
        const reason = isSame
          ? 'same'
          : explicit || native
            ? match.choices.length
              ? 'different'
              : 'configured'
            : 'missing'

        const explicitInput = normalizeInputModalities(model.input)
        const inheritedInput = normalizeInputModalities(nativeInputs[provider]?.[model.id])
        const nativeInput = explicitInput === undefined && inheritedInput !== undefined
        const currentInput = explicitInput ?? (nativeInput ? inheritedInput : providerDefaultInput)
        const inputSource = explicitInput
          ? 'model'
          : nativeInput
            ? 'native'
            : currentInput !== undefined
              ? 'provider'
              : undefined
        const inputSame =
          currentInput !== undefined &&
          (match.inputChoices ?? []).some((choice) => sameInputModalities(choice.input, currentInput))
        const inputReason = inputSame
          ? 'same'
          : currentInput !== undefined
            ? (match.inputChoices ?? []).length
              ? 'different'
              : 'configured'
            : 'missing'

        rows.push({
          key,
          provider,
          model: model.id,
          modelName: model.name || model.id,
          currentWindow: validWindow(currentWindow) ? currentWindow : undefined,
          windowSource,
          hasReference: match.choices.length > 0,
          reason,
          currentInput,
          inputSource,
          inputReason,
          ...managementChoices(match, currentWindow, windowSource),
          ...managementInputChoices(match, currentInput, inputSource),
          selectedByDefault:
            !validWindow(currentWindow) && ['exact', 'endpoint'].includes(match.method) && Boolean(match.recommended),
        })
      }
    }
    return rows
  }

  /** Build route entries only after rechecking the exact candidate snapshot. */
  function planSelectedEntries(pi, entries, rows, selections, nativeContexts = {}, options = {}) {
    const fresh = new Map(scanModels(pi, entries, nativeContexts, options).map((row) => [row.key, row]))
    const next = { ...entries }
    const added = []
    for (const row of rows) {
      const rawSelection = selections[row.key]
      if (!rawSelection) continue
      const selectedKey = typeof rawSelection === 'string' ? rawSelection : rawSelection.context
      const selectedInputKey = typeof rawSelection === 'string' ? undefined : rawSelection.input
      if (!selectedKey) continue
      const current = fresh.get(row.key)
      if (
        !current ||
        current.currentWindow !== row.currentWindow ||
        current.windowSource !== row.windowSource ||
        current.reason !== row.reason ||
        !sameInputModalities(current.currentInput, row.currentInput) ||
        current.inputSource !== row.inputSource ||
        current.inputReason !== row.inputReason
      ) {
        throw new Error('STALE_CANDIDATES')
      }
      const choice = current.choices.find((item) => item.key === selectedKey)
      if (!choice) throw new Error('STALE_CANDIDATES')
      let selectedInput
      if (selectedInputKey) {
        const matchedInput = current.inputChoices.find((item) => item.key === selectedInputKey)
        if (matchedInput) {
          selectedInput = matchedInput.input
        } else if (selectedInputKey.startsWith('manual:')) {
          selectedInput = parseInputModalityKey(selectedInputKey.slice('manual:'.length))
          if (!selectedInput) throw new Error('STALE_CANDIDATES')
        } else {
          throw new Error('STALE_CANDIDATES')
        }
      }
      const evidence = choice.evidence[0]
      const key = catalogEntryKey(row.provider, row.model)
      if (Object.hasOwn(next, key)) throw new Error('STALE_CANDIDATES')
      const entry = {
        provider: row.provider,
        model: row.model,
        contextWindow: choice.contextWindow,
        ...(selectedInput ? { input: [...selectedInput] } : {}),
        sourceUrl: evidence.sourceUrl ?? '',
        note: capacitySourceNote(evidence),
        enabled: true,
      }
      next[key] = entry
      added.push(entry)
    }
    return { entries: next, added }
  }
  return { matchModel, scanModels, planSelectedEntries }
}
