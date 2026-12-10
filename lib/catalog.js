// Generated from src/domain/catalog.js; edit src/ and run npm run build.

// src/shared/contracts.js
var INPUT_MODALITIES = Object.freeze(["text", "image"]);
var DSH_SCHEMA_DEFAULT_CONTEXT_WINDOWS = Object.freeze([1e6, 262144]);
var routeKey = (provider, model) => `${provider}\0${model}`;
var catalogEntryKey = (provider, model) => `${provider}::${model}`;
var validContextWindow = (value) => Number.isSafeInteger(value) && value > 0;
function normalizeInputModalities(value) {
  if (!Array.isArray(value)) return void 0;
  const normalized = INPUT_MODALITIES.filter((modality) => value.includes(modality));
  return normalized.length > 0 ? normalized : void 0;
}
var inputModalityKey = (value) => normalizeInputModalities(value)?.join("+") ?? "";
var sameInputModalities = (left, right) => inputModalityKey(left) === inputModalityKey(right);

// src/domain/catalog.js
var MODEL_CONTEXT_CATALOG = Object.freeze([]);
function catalogSettingsEntries(catalog = MODEL_CONTEXT_CATALOG) {
  return Object.fromEntries(
    catalog.map((item) => {
      const input = normalizeInputModalities(item.input);
      return [
        catalogEntryKey(item.provider, item.model),
        {
          provider: item.provider,
          model: item.model,
          contextWindow: item.contextWindow,
          ...input ? { input } : {},
          sourceUrl: item.sourceUrl,
          note: item.note,
          enabled: true
        }
      ];
    })
  );
}
function activeCatalogFromSettings(entries) {
  if (entries === null || typeof entries !== "object" || Array.isArray(entries)) return [];
  return Object.values(entries).filter((item) => item && item.enabled !== false).map((item) => {
    const input = normalizeInputModalities(item.input);
    return Object.freeze({
      provider: item.provider,
      model: item.model,
      contextWindow: item.contextWindow,
      ...input ? { input: Object.freeze(input) } : {},
      sourceUrl: item.sourceUrl ?? "",
      note: item.note ?? ""
    });
  });
}
function indexCatalog(catalog = MODEL_CONTEXT_CATALOG) {
  const result = /* @__PURE__ */ new Map();
  for (const item of catalog) {
    const key = routeKey(item.provider, item.model);
    if (result.has(key)) throw new Error(`duplicate context metadata for ${item.provider}/${item.model}`);
    if (!validContextWindow(item.contextWindow)) {
      throw new Error(`invalid context window for ${item.provider}/${item.model}`);
    }
    if (item.input !== void 0 && !(Array.isArray(item.input) && item.input.length === 0) && normalizeInputModalities(item.
    input) === void 0) {
      throw new Error(`invalid input modalities for ${item.provider}/${item.model}`);
    }
    result.set(key, item);
  }
  return result;
}
function contextMetadata(provider, model, catalog = MODEL_CONTEXT_CATALOG) {
  return indexCatalog(catalog).get(routeKey(provider, model));
}
function planPiAiContextUpdate(section, catalog = MODEL_CONTEXT_CATALOG) {
  const providers = section?.providers;
  if (providers === null || typeof providers !== "object" || Array.isArray(providers)) {
    return Object.freeze({ patch: null, ops: Object.freeze([]), corrections: Object.freeze([]) });
  }
  const indexed = indexCatalog(catalog);
  const providerPatch = {};
  const corrections = [];
  const ops = [];
  for (const [provider, profile] of Object.entries(providers)) {
    if (!Array.isArray(profile?.models)) continue;
    let changed = false;
    const models = profile.models.map((model, index) => {
      if (model === null || typeof model !== "object" || Array.isArray(model) || typeof model.id !== "string")
        return model;
      const expected = indexed.get(routeKey(provider, model.id));
      if (expected === void 0) return model;
      const next = { ...model };
      let rowChanged = false;
      if (model.contextWindow !== expected.contextWindow) {
        rowChanged = true;
        next.contextWindow = expected.contextWindow;
        ops.push(
          Object.freeze({
            op: "set",
            path: Object.freeze(["providers", provider, "models", String(index), "contextWindow"]),
            value: expected.contextWindow
          })
        );
        corrections.push(
          Object.freeze({
            provider,
            model: model.id,
            field: "contextWindow",
            from: model.contextWindow,
            to: expected.contextWindow,
            sourceUrl: expected.sourceUrl
          })
        );
      }
      const expectedInput = normalizeInputModalities(expected.input);
      if (expectedInput !== void 0 && !sameInputModalities(model.input, expectedInput)) {
        rowChanged = true;
        next.input = [...expectedInput];
        ops.push(
          Object.freeze({
            op: "set",
            path: Object.freeze(["providers", provider, "models", String(index), "input"]),
            value: Object.freeze([...expectedInput])
          })
        );
        corrections.push(
          Object.freeze({
            provider,
            model: model.id,
            field: "input",
            from: normalizeInputModalities(model.input),
            to: Object.freeze([...expectedInput]),
            sourceUrl: expected.sourceUrl
          })
        );
      }
      if (!rowChanged) return model;
      changed = true;
      return next;
    });
    if (changed) providerPatch[provider] = { models };
  }
  return Object.freeze({
    patch: corrections.length === 0 ? null : { providers: providerPatch },
    ops: Object.freeze(ops),
    corrections: Object.freeze(corrections)
  });
}
export {
  MODEL_CONTEXT_CATALOG,
  activeCatalogFromSettings,
  catalogEntryKey,
  catalogSettingsEntries,
  contextMetadata,
  indexCatalog,
  planPiAiContextUpdate
};
