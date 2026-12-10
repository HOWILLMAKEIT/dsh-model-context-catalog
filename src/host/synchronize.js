import { activeCatalogFromSettings, planPiAiContextUpdate } from '../domain/catalog.js'
import { MODEL_SETTINGS_NAMESPACE as SETTINGS_NAMESPACE, CATALOG_SETTINGS_NAMESPACE } from '../shared/contracts.js'

const formatCorrectionValue = (value) => (Array.isArray(value) ? value.join('+') : String(value ?? 'unknown'))
const correctionText = (item) =>
  item.field === 'input'
    ? `${item.provider}/${item.model} (input): ${formatCorrectionValue(item.from)} -> ${formatCorrectionValue(item.to)}`
    : `${item.provider}/${item.model}: ${formatCorrectionValue(item.from)} -> ${formatCorrectionValue(item.to)}`

/**
 * Maintain capacities and declared input modalities for explicitly listed
 * custom model routes. Read the Settings descriptor and mutate only
 * contextWindow and declared input paths with revision CAS.
 */
export function synchronizeContexts(ctx, config) {
  let disposed = false
  let queue = Promise.resolve()
  let failedSnapshot
  ctx.effect(() => ctx.settings.configure({ auto: false }))

  const reconcile = async () => {
    // Wait for Loader startup/reload to settle before mutating profile patches.
    // DSH registers the root Include entry (required by configEditor/reconcileProfilePatches)
    // only after initial loader creation resolves, matching dsh-settings's own startup barrier.
    const loader = ctx.root?.get?.('loader') ?? ctx.get?.('loader')
    if (typeof loader?.await === 'function') await loader.await()
    if (disposed) return

    for (let attempt = 0; attempt < 3 && !disposed; attempt += 1) {
      const descriptor = ctx.settings
        .describe({ redactSecrets: true })
        .find((candidate) => String(candidate.ns) === SETTINGS_NAMESPACE)
      const section = descriptor?.value
      if (descriptor === undefined || section === undefined) {
        ctx.logger.warn('model-context-catalog: llm-pi-ai settings namespace is unavailable')
        return
      }

      const catalog = activeCatalogFromSettings(config.entries.get())
      const plan = planPiAiContextUpdate(section, catalog)
      if (plan.ops.length === 0) {
        failedSnapshot = undefined
        return
      }
      // If a non-conflict write error triggers configEditor rollback and
      // app-boot/config-reload with the exact same section and ops, stop
      // retrying until the model settings or catalog actually change.
      const snapshot = JSON.stringify({ section, ops: plan.ops })
      if (snapshot === failedSnapshot) return

      try {
        // A descriptor may redact fields inside a model row. Never write that
        // row back wholesale: path edits preserve credentials and unknown data.
        await ctx.settings.mutate(SETTINGS_NAMESPACE, plan.ops, descriptor.revision)
      } catch (error) {
        if (error?.code === 'SETTINGS_CONFLICT') continue
        failedSnapshot = snapshot
        throw error
      }
      failedSnapshot = undefined
      for (const correction of plan.corrections) {
        ctx.logger.info(`model-context-catalog: corrected ${correctionText(correction)} (${correction.sourceUrl})`)
      }
      return
    }
    if (!disposed)
      ctx.logger.warn('model-context-catalog: settings kept changing; deferred reconciliation to the next update')
  }

  const schedule = () => {
    const enqueue = () => {
      queue = queue.then(reconcile, reconcile).catch((error) => {
        ctx.logger.warn(
          `model-context-catalog: reconciliation failed: ${error instanceof Error ? error.message : String(error)}`,
        )
      })
    }
    // DSH 0.2 HMR uses AsyncLocalStorage to reject nested profile edits.
    // A Promise created by its update event inherits that transaction even
    // after the event returns. Exit it before queuing a separate Settings edit.
    // executing is a version-specific HMR implementation detail; no HMR is
    // required in non-web hosts or the isolated Settings fixture.
    const transaction = ctx.get?.('hmr')?.executing
    if (typeof transaction?.exit === 'function') transaction.exit(enqueue)
    else enqueue()
  }

  const stopDocument = ctx.on('settings/document-updated', (ns) => {
    if ([SETTINGS_NAMESPACE, CATALOG_SETTINGS_NAMESPACE].includes(String(ns))) schedule()
  })
  // Loader scopes volatile updates to the changed plugin's fiber. Model
  // settings belong to another fiber, so an ordinary listener misses them.
  const stopCatalog = ctx.on('loader/volatile-update', schedule, { global: true })
  const stopReload = ctx.on('app-boot/config-reload', schedule)

  schedule()

  const dispose = () => {
    disposed = true
    stopDocument()
    stopCatalog()
    stopReload()
  }
  ctx.effect(() => dispose)
  return dispose
}
