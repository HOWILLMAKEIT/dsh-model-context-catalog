import { formatInputModalities, formatTokens } from '../models.js'
import { inputModalityKey } from '../../shared/contracts.js'

function evidenceLabel(evidence, t) {
  if (evidence.scope === 'configured') return t('keepCurrent')
  if (evidence.scope === 'endpoint') return t('providerCapacity')
  if (evidence.scope === 'model') return `${evidence.manufacturerName || evidence.provider} ${t('modelDefault')}`
  return evidence.providerName || evidence.provider
}

function sourceLabel(evidence) {
  if (evidence.scope === 'configured') return `fromCurrent_${evidence.windowSource}`
  if (evidence.scope === 'endpoint') return 'fromEndpoint'
  return evidence.scope === 'model' ? 'fromModelDefault' : 'fromProvider'
}

function inputOptionList(row, t) {
  const options = [{ key: '', label: t('inputUnmanagedShort'), scope: 'unmanaged' }]
  const seenModalities = new Set()
  for (const item of row.inputChoices ?? []) {
    const modKey = inputModalityKey(item.input)
    if (modKey) seenModalities.add(modKey)
    const primary = item.evidence[0]
    const modality = formatInputModalities(item.input, t)
    const label = primary?.scope === 'configured' ? `${modality} · ${t('keepCurrentInput')}` : modality
    options.push({
      key: item.key,
      label,
      evidence: primary,
      scope: primary?.scope,
    })
  }
  for (const [modKey, input] of [
    ['text', ['text']],
    ['text+image', ['text', 'image']],
  ]) {
    if (seenModalities.has(modKey)) continue
    options.push({
      key: `manual:${modKey}`,
      label: `${formatInputModalities(input, t)} · ${t('inputManual')}`,
      scope: 'manual',
    })
  }
  return options
}

function inputStatusText(selectedOption, row, t) {
  if (!selectedOption || selectedOption.scope === 'unmanaged') {
    return row.inputConflict ? t('inputConflict') : t('inputKeepUnmanaged')
  }
  if (selectedOption.scope === 'manual') return t('inputSourceManual')
  const evidence = selectedOption.evidence
  if (!evidence) return ''
  if (evidence.scope === 'configured') return t(`inputFromCurrent_${evidence.inputSource}`)
  return evidence.scope === 'model'
    ? t('inputFromModelDefault')
    : t('inputFromProvider', { name: evidence.providerName || evidence.provider })
}

export function createBatchPanel(React) {
  const h = React.createElement
  function BatchPanel({ rows, references, endpointStatuses = [], writable, saving, onSave, onCancel, onManual, t }) {
    const [choices, setChoices] = React.useState(() =>
      Object.fromEntries(rows.map((row) => [row.key, row.recommended?.key ?? ''])),
    )
    const [inputChoices, setInputChoices] = React.useState(() =>
      Object.fromEntries(rows.map((row) => [row.key, row.recommendedInput?.key ?? ''])),
    )
    const [checked, setChecked] = React.useState(() =>
      Object.fromEntries(rows.map((row) => [row.key, row.selectedByDefault])),
    )
    const selected = rows.filter((row) => checked[row.key] && choices[row.key])
    const disabled = saving || !writable
    return h(
      'section',
      { className: 'mcc-batch', 'aria-label': t('autoTitle') },
      h(
        'div',
        { className: 'mcc-batch-head' },
        h('h3', { className: 'mcc-batch-title' }, t('autoTitle')),
        h('p', { className: 'mcc-sub' }, t('autoHint')),
        h(
          'div',
          { className: 'mcc-count' },
          references.status === 'unavailable'
            ? t('references_unavailable')
            : t('referenceSummary', {
                count: references.info.modelRecords,
                date: references.info.updatedAt.slice(0, 10),
              }),
          references.status === 'unavailable' ? '' : ` · ${t(`references_${references.status}`)}`,
        ),
        ...endpointStatuses
          .filter((item) => item.status !== 'unsupported')
          .map((item) =>
            h(
              'div',
              { key: item.provider, className: 'mcc-count', role: item.status === 'supported' ? undefined : 'status' },
              t(`endpoint_${item.status}`, { provider: item.providerName || item.provider }),
            ),
          ),
        h(
          'div',
          { className: 'mcc-batch-tools' },
          h('span', null, t('selectionSummary', { selected: selected.length, total: rows.length })),
          h(
            'div',
            { className: 'mcc-toolbar' },
            h(
              'button',
              {
                type: 'button',
                className: 'mcc-btn',
                disabled,
                onClick: () => setChecked(Object.fromEntries(rows.map((row) => [row.key, Boolean(choices[row.key])]))),
              },
              t('selectAll'),
            ),
            h(
              'button',
              { type: 'button', className: 'mcc-btn', disabled, onClick: () => setChecked({}) },
              t('selectNone'),
            ),
          ),
        ),
      ),
      rows.length === 0
        ? h('div', { className: 'mcc-empty' }, t('noCandidates'))
        : h(
            'div',
            { className: 'mcc-batch-scroll' },
            h(
              'table',
              { className: 'mcc-batch-table' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', { scope: 'col' }, t('select')),
                  h('th', { scope: 'col' }, t('chooseModel')),
                  h('th', { scope: 'col' }, t('currentWindow')),
                  h('th', { scope: 'col' }, t('referenceWindow')),
                  h('th', { scope: 'col' }, t('inputModalities')),
                ),
              ),
              h(
                'tbody',
                null,
                rows.map((row) => {
                  const choice = row.choices.find((item) => item.key === choices[row.key])
                  const evidence = choice?.evidence[0]
                  const inputOptions = inputOptionList(row, t)
                  const selectedInputKey = inputChoices[row.key] ?? ''
                  const selectedInput = inputOptions.find((item) => item.key === selectedInputKey) ?? inputOptions[0]
                  return h(
                    'tr',
                    { key: row.key },
                    h(
                      'td',
                      null,
                      h('input', {
                        type: 'checkbox',
                        className: 'mcc-check',
                        checked: Boolean(checked[row.key] && choice),
                        'aria-label': t('selectRoute', { route: `${row.provider} / ${row.model}` }),
                        disabled: disabled || !choice,
                        onChange: (event) => setChecked({ ...checked, [row.key]: event.target.checked }),
                      }),
                    ),
                    h(
                      'td',
                      null,
                      h('div', { className: 'mcc-route' }, row.modelName),
                      h('div', { className: 'mcc-batch-route' }, `${row.provider} / ${row.model}`),
                      h(
                        'div',
                        { className: 'mcc-batch-method' },
                        t(row.hasReference ? `match_${row.method}` : row.currentWindow ? 'existingOnly' : 'unmatched'),
                      ),
                    ),
                    h(
                      'td',
                      null,
                      h(
                        'div',
                        { className: 'mcc-current-group' },
                        h('div', { className: 'mcc-current-label' }, t('currentContextLabel')),
                        h(
                          'div',
                          { className: 'mcc-current-value' },
                          row.currentWindow ? formatTokens(row.currentWindow) : t('notDeclared'),
                        ),
                        row.reason !== 'missing'
                          ? h('div', { className: 'mcc-batch-method' }, t(`${row.reason}Window`))
                          : null,
                      ),
                      h(
                        'div',
                        { className: 'mcc-current-group' },
                        h('div', { className: 'mcc-current-label' }, t('currentInputLabel')),
                        h(
                          'div',
                          { className: 'mcc-current-value' },
                          row.currentInput ? formatInputModalities(row.currentInput, t) : t('notDeclared'),
                        ),
                        row.inputReason && row.inputReason !== 'missing'
                          ? h('div', { className: 'mcc-batch-method' }, t(`${row.inputReason}Window`))
                          : null,
                      ),
                    ),
                    h(
                      'td',
                      null,
                      row.choices.length
                        ? h(
                            React.Fragment,
                            null,
                            row.choices.length === 1
                              ? h('div', { className: 'mcc-route' }, formatTokens(choice.contextWindow))
                              : h(
                                  'select',
                                  {
                                    className: 'mcc-input',
                                    value: choices[row.key],
                                    disabled,
                                    'aria-label': t('chooseCapacity', { route: `${row.provider} / ${row.model}` }),
                                    onChange: (event) => setChoices({ ...choices, [row.key]: event.target.value }),
                                  },
                                  !choice
                                    ? h(
                                        'option',
                                        { value: '', disabled: true },
                                        t(row.conflict ? 'resolveConflict' : 'chooseReference'),
                                      )
                                    : null,
                                  row.choices.map((item) =>
                                    h(
                                      'option',
                                      { key: item.key, value: item.key },
                                      `${formatTokens(item.contextWindow)} · ${item.evidence
                                        .map((e) => evidenceLabel(e, t))
                                        .filter((v, i, values) => values.indexOf(v) === i)
                                        .join(' / ')}`,
                                    ),
                                  ),
                                ),
                            row.conflict &&
                              row.choices.some((item) => item.evidence.some((e) => e.scope === 'endpoint'))
                              ? h('div', { className: 'mcc-batch-method' }, t('endpointConflict'))
                              : null,
                            evidence && !['configured', 'endpoint'].includes(evidence.scope)
                              ? h(
                                  'div',
                                  { className: 'mcc-batch-method' },
                                  t('manufacturer', {
                                    name:
                                      evidence.manufacturerName || evidence.manufacturer || t('unknownManufacturer'),
                                  }),
                                )
                              : null,
                            evidence
                              ? h(
                                  'div',
                                  { className: 'mcc-batch-method' },
                                  t(sourceLabel(evidence), { name: evidence.providerName || evidence.provider }),
                                )
                              : null,
                            evidence?.sourceUrl
                              ? h(
                                  'div',
                                  { className: 'mcc-batch-evidence' },
                                  h(
                                    'a',
                                    { href: evidence.sourceUrl, target: '_blank', rel: 'noreferrer' },
                                    evidence.source,
                                  ),
                                  ` · ${evidence.id}`,
                                )
                              : null,
                          )
                        : h(
                            'button',
                            { type: 'button', className: 'mcc-btn', disabled, onClick: () => onManual(row) },
                            t('manualCapacity'),
                          ),
                    ),
                    h(
                      'td',
                      null,
                      h(
                        'select',
                        {
                          className: 'mcc-input',
                          value: selectedInputKey,
                          disabled: disabled || !choice,
                          'aria-label': t('chooseInput', { route: `${row.provider} / ${row.model}` }),
                          onChange: (event) => setInputChoices({ ...inputChoices, [row.key]: event.target.value }),
                        },
                        inputOptions.map((item) => h('option', { key: item.key, value: item.key }, item.label)),
                      ),
                      h('div', { className: 'mcc-batch-method' }, inputStatusText(selectedInput, row, t)),
                    ),
                  )
                }),
              ),
            ),
          ),
      h(
        'div',
        { className: 'mcc-batch-footer' },
        h('button', { type: 'button', className: 'mcc-btn', disabled: saving, onClick: onCancel }, t('cancel')),
        h(
          'button',
          {
            type: 'button',
            className: 'mcc-btn primary',
            disabled: disabled || selected.length === 0,
            onClick: () =>
              onSave(
                Object.fromEntries(
                  selected.map((row) => [row.key, { context: choices[row.key], input: inputChoices[row.key] || '' }]),
                ),
              ),
          },
          t('addSelected', { count: selected.length }),
        ),
      ),
    )
  }
  return BatchPanel
}
