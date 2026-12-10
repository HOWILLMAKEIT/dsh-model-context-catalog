import { inputModalityKey, normalizeInputModalities, validContextWindow } from '../shared/contracts.js'

/** Keep adopting a route separate from replacing its already configured capacity. */
export function managementChoices(match, currentWindow, windowSource) {
  if (!validContextWindow(currentWindow)) return match
  const same = match.choices.find((choice) => choice.contextWindow === currentWindow)
  const current = same ?? {
    key: `configured:${currentWindow}`,
    contextWindow: currentWindow,
    kind: 'context',
    evidence: [{ scope: 'configured', windowSource }],
  }
  return {
    ...match,
    choices: same ? match.choices : [current, ...match.choices],
    recommended: current,
  }
}

/** Preserve existing explicit/native input modalities by default; otherwise recommend matched modalities. */
export function managementInputChoices(match, currentInput, inputSource) {
  const choices = match.inputChoices ?? []
  const normalized = normalizeInputModalities(currentInput)
  if (!normalized) {
    return {
      inputChoices: choices,
      recommendedInput: match.recommendedInput,
      inputConflict: Boolean(match.inputConflict),
    }
  }
  const key = inputModalityKey(normalized)
  const same = choices.find((choice) => inputModalityKey(choice.input) === key)
  const current = same ?? {
    key: `configured:${key}`,
    input: normalized,
    evidence: [{ scope: 'configured', inputSource }],
  }
  return {
    inputChoices: same ? choices : [current, ...choices],
    recommendedInput: current,
    inputConflict: Boolean(match.inputConflict),
  }
}
