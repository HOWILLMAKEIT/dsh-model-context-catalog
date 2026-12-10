// Generated from src/discovery/index.js; edit src/ and run npm run build.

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
function parseInputModalityKey(key) {
  if (key === "text") return ["text"];
  if (key === "text+image") return ["text", "image"];
  if (key === "image") return ["image"];
  return void 0;
}
var sameInputModalities = (left, right) => inputModalityKey(left) === inputModalityKey(right);

// src/discovery/names.js
var compact = (value) => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");
var undecorated = (value) => String(value ?? "").normalize("NFKC").toLowerCase().trim().replace(/\s*\((?:agent plan|coding plan|coding|plan)\)\s*$/i,
"");
var baseName = (value) => {
  let text = undecorated(value), previous;
  do {
    previous = text;
    text = text.replace(/[-_ ](?:20\d{2}[-_]\d{2}[-_]\d{2}|20\d{6}|(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))$/, "").replace(
    /[-_ ](?:latest|preview)$/, "");
    const deploymentVersion = /^(.*)[-_ ]v\d+$/.exec(text);
    if (deploymentVersion && /\d/.test(deploymentVersion[1])) text = deploymentVersion[1];
  } while (text !== previous);
  return text;
};
var variants = (value) => {
  const text = undecorated(value);
  return [...new Set([text, text.split("/").at(-1)].filter(Boolean))];
};

// src/discovery/providers.js
var PROVIDER_ALIASES = new Map(
  ["ark-agent-plan-cn", "ark-agent-plan", "ark-coding-plan-cn", "ark-coding-plan"].map((alias) => [
    compact(alias),
    compact("volcengine-coding-plan")
  ])
);
function providerEntries(indexed, provider, providerName) {
  const keys = [provider, providerName].map(compact).filter(Boolean);
  const aliases = keys.map((key) => PROVIDER_ALIASES.get(key)).filter(Boolean);
  const records = indexed.filter(({ record }) => record.scope === "provider");
  const direct = records.filter(({ record }) => keys.includes(compact(record.provider)));
  const aliased = records.filter(({ record }) => aliases.includes(compact(record.provider)));
  const named = records.filter(({ record }) => keys.includes(compact(record.providerName)));
  return direct.length ? direct : aliased.length ? aliased : named;
}

// src/discovery/identity.js
var families = /* @__PURE__ */ new Set([
  "gpt",
  "glm",
  "claude",
  "gemini",
  "deepseek",
  "minimax",
  "kimi",
  "qwen",
  "llama",
  "grok",
  "mistral",
  "jamba",
  "command",
  "nova",
  "phi",
  "gemma",
  "v"
]);
var routeWords = /* @__PURE__ */ new Set(["cdx", "proxy", "gateway", "router", "api", "official", "custom", "agent", "pl\
an", "cn"]);
var variantWord = /^(?:flash|mini|nano|thinking|reasoning|codex|pro|max|fast|lite|turbo|plus|instruct|vision|audio)/;
function identity(value) {
  const text = baseName(variants(value).at(-1));
  const tokens = text.match(/[a-z]+|\d+/g) ?? [];
  return {
    key: compact(text),
    words: new Set(tokens.filter((token) => !/^\d+$/.test(token))),
    version: tokens.filter((token) => /^\d+$/.test(token)).join(".")
  };
}
function hasModelInformation(value) {
  const model = identity(value);
  return Boolean(model.version) || [...model.words].some((word) => !families.has(word) && !routeWords.has(word));
}
function createIdentityMatcher(indexed) {
  const identities = new Map(indexed.map((item) => [item, identity(item.record.canonicalId || item.record.id)]));
  const vocabulary = new Set([...identities.values()].flatMap((model) => [...model.words]));
  return (pool, query) => {
    const supplied = identity(query);
    const words = [...supplied.words].filter(
      (word) => !routeWords.has(word) && (vocabulary.has(word) || variantWord.test(word))
    );
    if (!words.length || !supplied.version && words.every((word) => families.has(word))) return [];
    const matches = pool.filter((item) => {
      const model = identities.get(item);
      if (supplied.version && supplied.version !== model.version) return false;
      if (!words.every((word) => model.words.has(word))) return false;
      return [...model.words].every((word) => families.has(word) || supplied.words.has(word));
    });
    return new Set(matches.map((item) => identities.get(item).key)).size === 1 ? matches : [];
  };
}

// src/discovery/matching.js
function createModelMatcher(records) {
  const indexed = records.filter(
    (record) => record && validContextWindow(record.contextWindow) && record.kind === "context" && typeof record.id === "\
string"
  ).map((record) => {
    const names = [record.id, ...record.scope === "model" ? record.aliases ?? [] : []].flatMap(variants);
    return {
      record,
      exact: names.map(compact).filter(Boolean),
      base: names.map((v) => compact(baseName(v))).filter(Boolean)
    };
  });
  const matchIdentity = createIdentityMatcher(indexed);
  function matchModel(id, name = id, provider = "", providerName = provider) {
    const providerRecords = providerEntries(indexed, provider, providerName);
    const defaultRecords = indexed.filter(({ record }) => record.scope === "model");
    let matches = [], method = "exact", referenceScope = "model";
    for (const pool of [providerRecords, defaultRecords]) {
      for (const [query, fromName] of [
        [id, false],
        [name, true]
      ]) {
        const keys = variants(query).map(compact).filter(Boolean);
        matches = pool.filter((item) => item.exact.some((key) => keys.includes(key)));
        if (matches.length) {
          method = fromName ? "name" : "exact";
          break;
        }
        const baseKeys = variants(query).map((v) => compact(baseName(v))).filter((v) => v.length >= 2 && hasModelInformation(
        v));
        matches = pool.filter((item) => item.base.some((key) => baseKeys.includes(key)));
        if (matches.length) {
          method = fromName ? "name" : "version";
          break;
        }
      }
      if (matches.length) {
        referenceScope = matches[0].record.scope;
        break;
      }
    }
    if (!matches.length) {
      for (const pool of [providerRecords, defaultRecords]) {
        for (const query of [id, name]) {
          matches = matchIdentity(pool, query);
          if (matches.length) break;
        }
        if (matches.length) {
          method = "fuzzy";
          referenceScope = matches[0].record.scope;
          break;
        }
      }
    }
    const groups = /* @__PURE__ */ new Map();
    const inputGroups = /* @__PURE__ */ new Map();
    for (const { record } of matches) {
      const key = `${record.kind}:${record.contextWindow}`;
      if (!groups.has(key))
        groups.set(key, { key, contextWindow: record.contextWindow, kind: record.kind, evidence: [] });
      groups.get(key).evidence.push(record);
      const input = normalizeInputModalities(record.input);
      if (input) {
        const inputKey = `input:${inputModalityKey(input)}`;
        if (!inputGroups.has(inputKey)) inputGroups.set(inputKey, { key: inputKey, input, evidence: [] });
        inputGroups.get(inputKey).evidence.push(record);
      }
    }
    const choices = [...groups.values()].sort((a, b) => a.contextWindow - b.contextWindow);
    const recommended = choices.length === 1 ? choices[0] : void 0;
    const inputChoices = [...inputGroups.values()].sort((a, b) => a.key.localeCompare(b.key));
    const recommendedInput = inputChoices.length === 1 ? inputChoices[0] : void 0;
    return {
      method,
      choices,
      recommended,
      conflict: choices.length > 1,
      inputChoices,
      recommendedInput,
      inputConflict: inputChoices.length > 1,
      referenceScope
    };
  }
  return matchModel;
}

// src/domain/source-notes.js
function capacitySourceNote(evidence) {
  if (evidence.scope === "configured") return "";
  if (evidence.scope === "endpoint") return "CLIProxyAPI";
  const name = evidence.scope === "model" ? evidence.manufacturerName || evidence.manufacturer || evidence.providerName ||
  evidence.provider : evidence.providerName || evidence.provider;
  return `${name} (${evidence.source})`;
}

// src/discovery/endpoint-catalog.js
function mergeEndpointMatch(match, endpoint, provider, model, providerName) {
  if (!validContextWindow(endpoint)) return match;
  const choice = {
    key: `endpoint:${endpoint}`,
    contextWindow: endpoint,
    kind: "context",
    evidence: [
      { scope: "endpoint", provider, providerName: providerName || provider, id: model, source: "CLIProxyAPI" }
    ]
  };
  return {
    ...match,
    method: "endpoint",
    choices: [choice, ...match.choices],
    recommended: choice,
    conflict: match.choices.some((item) => item.contextWindow !== endpoint),
    referenceScope: "endpoint"
  };
}

// src/discovery/management.js
function managementChoices(match, currentWindow, windowSource) {
  if (!validContextWindow(currentWindow)) return match;
  const same = match.choices.find((choice) => choice.contextWindow === currentWindow);
  const current = same ?? {
    key: `configured:${currentWindow}`,
    contextWindow: currentWindow,
    kind: "context",
    evidence: [{ scope: "configured", windowSource }]
  };
  return {
    ...match,
    choices: same ? match.choices : [current, ...match.choices],
    recommended: current
  };
}
function managementInputChoices(match, currentInput, inputSource) {
  const choices = match.inputChoices ?? [];
  const normalized = normalizeInputModalities(currentInput);
  if (!normalized) {
    return {
      inputChoices: choices,
      recommendedInput: match.recommendedInput,
      inputConflict: Boolean(match.inputConflict)
    };
  }
  const key = inputModalityKey(normalized);
  const same = choices.find((choice) => inputModalityKey(choice.input) === key);
  const current = same ?? {
    key: `configured:${key}`,
    input: normalized,
    evidence: [{ scope: "configured", inputSource }]
  };
  return {
    inputChoices: same ? choices : [current, ...choices],
    recommendedInput: current,
    inputConflict: Boolean(match.inputConflict)
  };
}

// src/discovery/native-contexts.js
async function loadNativeCatalog(providers, discover) {
  if (typeof discover !== "function") throw new Error("NATIVE_CATALOG_UNAVAILABLE");
  const contexts = /* @__PURE__ */ Object.create(null);
  const inputs = /* @__PURE__ */ Object.create(null);
  for (let offset = 0; offset < providers.length; offset += 4) {
    await Promise.all(
      providers.slice(offset, offset + 4).map(async (provider) => {
        const response = await discover(provider);
        if (!response.ok) {
          if (response.error?.code !== "llm/model-discovery-rejected") throw new Error("NATIVE_CATALOG_UNAVAILABLE");
          contexts[provider] = {};
          inputs[provider] = {};
          return;
        }
        contexts[provider] = Object.fromEntries(
          response.value.filter(
            (row) => typeof row.id === "string" && Number.isSafeInteger(row.contextWindow) && row.contextWindow > 0
          ).map((row) => [row.id, row.contextWindow])
        );
        inputs[provider] = Object.fromEntries(
          response.value.map((row) => [row.id, normalizeInputModalities(row.inputModalities)]).filter(([id, modalities]) => typeof id ===
          "string" && modalities !== void 0)
        );
      })
    );
  }
  return { contexts, inputs };
}
async function loadNativeContexts(providers, discover) {
  return (await loadNativeCatalog(providers, discover)).contexts;
}

// src/discovery/index.js
function explicitProviderDefaultContext(provider, profile, options = {}) {
  const { userPi, basePi } = options;
  if (userPi === void 0 && basePi === void 0) {
    return validContextWindow(profile?.defaultContextWindow) ? profile.defaultContextWindow : void 0;
  }
  const userDefault = userPi?.providers?.[provider]?.defaultContextWindow;
  if (validContextWindow(userDefault)) return userDefault;
  const baseDefault = basePi?.providers?.[provider]?.defaultContextWindow;
  if (validContextWindow(baseDefault) && !DSH_SCHEMA_DEFAULT_CONTEXT_WINDOWS.includes(baseDefault)) return baseDefault;
  return void 0;
}
function explicitProviderDefaultInput(provider, profile, options = {}) {
  const { userPi, basePi } = options;
  if (userPi === void 0 && basePi === void 0) {
    return normalizeInputModalities(profile?.defaultInput);
  }
  const userDefault = normalizeInputModalities(userPi?.providers?.[provider]?.defaultInput);
  if (userDefault) return userDefault;
  const baseDefault = normalizeInputModalities(basePi?.providers?.[provider]?.defaultInput);
  if (baseDefault && baseDefault.includes("image")) return baseDefault;
  return void 0;
}
function createCapacityDiscovery(records, endpointContexts = {}) {
  const matchModel = createModelMatcher(records);
  function scanModels(pi, entries = {}, nativeContexts = {}, options = {}) {
    const rows = [];
    const nativeInputs = options.nativeInputs ?? {};
    const managed = new Set(
      Object.values(entries).filter(Boolean).map((entry) => routeKey(entry.provider, entry.model))
    );
    const seen = /* @__PURE__ */ new Set();
    for (const [provider, profile] of Object.entries(pi?.providers ?? {})) {
      if (!Array.isArray(profile?.models)) continue;
      const providerDefaultWindow = explicitProviderDefaultContext(provider, profile, options);
      const providerDefaultInput = explicitProviderDefaultInput(provider, profile, options);
      for (const model of profile.models) {
        if (!model || typeof model.id !== "string" || !model.id) continue;
        const key = routeKey(provider, model.id);
        if (seen.has(key) || managed.has(key)) continue;
        seen.add(key);
        const match = mergeEndpointMatch(
          matchModel(model.id, model.name, provider, profile.displayName),
          endpointContexts[key],
          provider,
          model.id,
          profile.displayName
        );
        const inherited = nativeContexts[provider]?.[model.id];
        const explicit = validContextWindow(model.contextWindow);
        const native = model.contextWindow == null && validContextWindow(inherited);
        const currentWindow = explicit ? model.contextWindow : native ? inherited : providerDefaultWindow;
        const windowSource = explicit ? "model" : native ? "native" : validContextWindow(currentWindow) ? "provider" : void 0;
        const isSame = validContextWindow(currentWindow) && match.choices.some((choice) => choice.contextWindow === currentWindow);
        const reason = isSame ? "same" : explicit || native ? match.choices.length ? "different" : "configured" : "missi\
ng";
        const explicitInput = normalizeInputModalities(model.input);
        const inheritedInput = normalizeInputModalities(nativeInputs[provider]?.[model.id]);
        const nativeInput = explicitInput === void 0 && inheritedInput !== void 0;
        const currentInput = explicitInput ?? (nativeInput ? inheritedInput : providerDefaultInput);
        const inputSource = explicitInput ? "model" : nativeInput ? "native" : currentInput !== void 0 ? "provider" : void 0;
        const inputSame = currentInput !== void 0 && (match.inputChoices ?? []).some((choice) => sameInputModalities(choice.
        input, currentInput));
        const inputReason = inputSame ? "same" : currentInput !== void 0 ? (match.inputChoices ?? []).length ? "differen\
t" : "configured" : "missing";
        rows.push({
          key,
          provider,
          model: model.id,
          modelName: model.name || model.id,
          currentWindow: validContextWindow(currentWindow) ? currentWindow : void 0,
          windowSource,
          hasReference: match.choices.length > 0,
          reason,
          currentInput,
          inputSource,
          inputReason,
          ...managementChoices(match, currentWindow, windowSource),
          ...managementInputChoices(match, currentInput, inputSource),
          selectedByDefault: !validContextWindow(currentWindow) && ["exact", "endpoint"].includes(match.method) && Boolean(
          match.recommended)
        });
      }
    }
    return rows;
  }
  function planSelectedEntries(pi, entries, rows, selections, nativeContexts = {}, options = {}) {
    const fresh = new Map(scanModels(pi, entries, nativeContexts, options).map((row) => [row.key, row]));
    const next = { ...entries };
    const added = [];
    for (const row of rows) {
      const rawSelection = selections[row.key];
      if (!rawSelection) continue;
      const selectedKey = typeof rawSelection === "string" ? rawSelection : rawSelection.context;
      const selectedInputKey = typeof rawSelection === "string" ? void 0 : rawSelection.input;
      if (!selectedKey) continue;
      const current = fresh.get(row.key);
      if (!current || current.currentWindow !== row.currentWindow || current.windowSource !== row.windowSource || current.
      reason !== row.reason || !sameInputModalities(current.currentInput, row.currentInput) || current.inputSource !== row.
      inputSource || current.inputReason !== row.inputReason) {
        throw new Error("STALE_CANDIDATES");
      }
      const choice = current.choices.find((item) => item.key === selectedKey);
      if (!choice) throw new Error("STALE_CANDIDATES");
      let selectedInput;
      if (selectedInputKey) {
        const matchedInput = current.inputChoices.find((item) => item.key === selectedInputKey);
        if (matchedInput) {
          selectedInput = matchedInput.input;
        } else if (selectedInputKey.startsWith("manual:")) {
          selectedInput = parseInputModalityKey(selectedInputKey.slice("manual:".length));
          if (!selectedInput) throw new Error("STALE_CANDIDATES");
        } else {
          throw new Error("STALE_CANDIDATES");
        }
      }
      const evidence = choice.evidence[0];
      const key = catalogEntryKey(row.provider, row.model);
      if (Object.hasOwn(next, key)) throw new Error("STALE_CANDIDATES");
      const entry = {
        provider: row.provider,
        model: row.model,
        contextWindow: choice.contextWindow,
        ...selectedInput ? { input: [...selectedInput] } : {},
        sourceUrl: evidence.sourceUrl ?? "",
        note: capacitySourceNote(evidence),
        enabled: true
      };
      next[key] = entry;
      added.push(entry);
    }
    return { entries: next, added };
  }
  return { matchModel, scanModels, planSelectedEntries };
}
export {
  createCapacityDiscovery,
  explicitProviderDefaultContext,
  explicitProviderDefaultInput,
  loadNativeCatalog,
  loadNativeContexts
};
