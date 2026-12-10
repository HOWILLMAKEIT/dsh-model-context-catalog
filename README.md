<a id="top"></a>

<div align="center">
<h1>Model Context Catalog</h1>

[![npm version](https://img.shields.io/npm/v/dsh-model-context-catalog.svg)](https://www.npmjs.com/package/dsh-model-context-catalog)
[![npm 总下载量](https://raw.githubusercontent.com/HOWILLMAKEIT/dsh-model-context-catalog/main/.github/badges/npm-downloads.svg)](https://www.npmjs.com/package/dsh-model-context-catalog)
[![CI](https://github.com/HOWILLMAKEIT/dsh-model-context-catalog/actions/workflows/ci.yml/badge.svg)](https://github.com/HOWILLMAKEIT/dsh-model-context-catalog/actions/workflows/ci.yml)
[![DSH Plugin](https://img.shields.io/badge/DSH-0.2-blue.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![Awesome DSH Plugin Listed](https://img.shields.io/badge/Awesome_DSH_Plugin-Listed-8A2BE2.svg)](https://awesome-dsh-plugin.com/zh/p/HOWILLMAKEIT/dsh-model-context-catalog/)
[![CLIProxyAPI Supported](https://img.shields.io/badge/CLIProxyAPI-supported-2ea44f.svg)](https://github.com/router-for-me/CLIProxyAPI)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**一键匹配模型上下文窗口与输入模态，勾选后批量配置。**

[主要功能](#主要功能) · [一键匹配](#一键匹配上下文与输入模态) · [手动管理](#手动管理) · [匹配规则](#匹配规则与资料来源) · [开发](#开发)
</div>

`dsh-model-context-catalog` 是 DSH 的模型上下文窗口（`contextWindow`）与输入模态（`input`）配置插件。中转站（如 DMX / NewAPI / OneAPI）、火山方舟或 CLIProxyAPI 拉取模型后，往往缺少这两项声明，导致 DSH 按 `1,000,000` 上下文兜底（进度条失真、自动压缩延迟）且默认纯文本（无法发图）。点击 **一键匹配** 即可自动查找上下文窗口与输入模态（`text` / `image`），核对厂家、服务商与来源链接后，勾选一次批量生效。

**已经配置过上下文窗口或输入模态的模型也能纳入管理。** 已有显式配置或 DSH 内置目录配置时，默认保留当前值；需要改值时，可在下拉框切换参考值或手动填写。添加后可集中编辑、启停和持续同步。

## 主要功能

<p align="center">
  <img src="./assets/image.png" alt="一键匹配已配置模型的上下文窗口与输入模态，展示模型厂家与资料来源，勾选后批量配置" width="1000">
</p>

| 功能 | 你可以做什么 |
| --- | --- |
| **一键匹配上下文与输入模态** | 扫描 DSH 已配置模型，自动查找上下文窗口、输入模态（`text` / `image`）及资料来源 |
| **勾选后批量配置** | 逐项勾选或全选，按需调整上下文窗口与输入模态（支持「不管理」），确认后一次保存并热同步 |
| **CLIProxyAPI 窗口探测** | 对 OpenAI 协议自定义服务商自动探测 CLIProxyAPI 模型列表接口，读取中转站实际部署窗口；不支持则自动跳过 |
| **在线获取 models.dev 资料** | 点击一键匹配时自动获取 models.dev 公开资料，覆盖 GPT、Claude、Gemini、DeepSeek、GLM、Qwen Coder、Kimi、MiniMax 等系列；浏览器本地缓存 24 小时，过期自动更新 |
| **区分服务商与原厂规格** | 优先使用对应服务商记录中的规格；未命中时回退到 models.dev 原厂模型规格，并附上来源链接 |
| **别名与前缀识别** | 支持 `k3`、`m3` 等短名称、`astra-6-gpt` 等乱序名称、`gpt-6-astra-cdx` 等带路由后缀的名称，以及大小写、分隔符、服务商前缀和日期后缀 |
| **纳管已有配置** | 已手动填写配置或使用 DSH 内置目录的模型也可加入管理，默认保留当前值不强行覆盖 |
| **手动编辑与持续同步** | 手动添加或修改上下文窗口与输入模态、记录来源和备注；启用条目持续同步到 DSH 模型配置 |

安装后，点击 **一键匹配** 仅做只读预览；只有勾选并点击 **添加并启用 N 个模型**，才会保存条目并同步到 DSH 模型配置。

## 工作方式

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "14px"}, "flowchart": {"nodeSpacing": 24, "rankSpacing": 28, "htmlLabels": false}}}%%
flowchart TB
    A["1. 点击「一键匹配」（只读预览，不修改配置）"]
    A --> S1
    A --> S2
    A --> S3

    subgraph Sources["并行拉取参考信息"]
        direction LR
        S1["models.dev 公开资料<br/>浏览器本地缓存 24h<br/>上下文窗口 + 输入模态"]
        S2["CLIProxyAPI 接口（若服务端支持）<br/>OpenAI 协议自动探测 /models<br/>不支持则自动跳过"]
        S3["DSH 本地配置与内置目录<br/>读取用户显式声明<br/>区分并忽略 1M / 纯文本默认兜底"]
    end

    S1 --> M
    S2 --> M
    S3 --> M

    M["2. 本地按路由匹配并生成推荐<br/>上下文窗口：未声明时按 CLIProxyAPI → 服务商目录 → 原厂模型规格推荐；已声明则默认保留<br/>输入模态：未声明时按 models.dev 推荐 text / text+image；已声明则默认保留"]
    M --> U["3. 预览核对并勾选<br/>可切换来源、手动覆盖，或将输入模态设为「不管理」"]
    U --> W["4. 点击「添加并启用」<br/>保存条目 → 插件后台仅修改对应模型的 contextWindow 与已声明的 input（热生效）<br/>保留 API Key、baseURL、maxTokens、reasoningEfforts 等其余字段"]

    classDef action fill:#e8f0fe,stroke:#4d6bfe,color:#172b4d,stroke-width:1.5px;
    classDef source fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1px;
    classDef step fill:#ffffff,stroke:#cbd5e1,color:#1e293b,stroke-width:1px;
    class A,W action;
    class S1,S2,S3 source;
    class M,U step;
    style Sources fill:#f8fafc,stroke:#cbd5e1,color:#475569,stroke-dasharray:4 3;
```

插件通过 DSH 原生配置接口仅修改对应模型的 `contextWindow` 以及条目中已设置的 `input` 字段，不会改动模型名称、API 地址、凭据、调用协议、推理档位和输出上限。将输入模态设为「不管理」（或升级前遗留的旧条目）时，完全不触碰模型原有的 `input` 字段。每个 `provider / model` 路由独立管理，同名模型在不同服务商下可使用不同配置。

## 安装与使用

### 安装

需要 DSH 0.2 系列（`>=0.2.0-rc.2 <0.3.0-0`，兼容 `0.2.2` 与 `0.2.3+`）与 Node.js `>=24.9.0`。

```bash
dsh plugin --profile web add dsh-model-context-catalog
```

在 DSH 插件管理器中确认插件已启用；若尚未加载，重启 DSH 并刷新 Web 页面。

### 一键匹配上下文与输入模态

1. 先在 DSH **模型设置**中添加服务商和模型，配置好 API 地址、调用协议与凭据。
2. 打开 **设置 → 上下文与模态 → 一键匹配**。
3. 核对每个模型的当前配置、推荐的上下文窗口与输入模态（`纯文本` / `文本 + 图片` / `不管理`），按需调整并勾选。
4. 点击 **添加并启用 N 个模型**，批量保存并热同步到 DSH 模型配置。

| 模型当前情况（不含 DSH 1M / 纯文本默认兜底） | 插件行为 |
| --- | --- |
| 未显式配置上下文窗口 | 自动填充推荐的上下文窗口；模型 ID 精确匹配且参考值唯一时，默认勾选 |
| 已有显式或内置上下文窗口 | 默认保留当前值，不自动勾选；勾选即可纳管，如需改值可在下拉框切换参考值 |
| 没有公开参考资料，但已有窗口 | 直接以现有窗口纳管，来源标为当前配置 |
| 没有公开参考资料，也未配置窗口 | 点击 **手动填写**，输入上下文窗口后保存 |
| 输入模态（`input`） | 未配置时按 models.dev 推荐 `纯文本` 或 `文本 + 图片`；已有显式或内置配置时默认保留当前值。若中转站不支持发图或不想插件接管该字段，可改选 `纯文本` 或 `不管理` |

下拉框内有多个参考值时由你自行决定。**全选**会勾选所有已确定上下文窗口候选的模型（未匹配到任何窗口的模型需先手动填写）。预览期间如果 DSH 里的模型配置发生了变化，确认保存时会拦截并提示重新匹配。

已被插件管理的模型不会重复出现在一键匹配列表中（包括已停用条目）。**删除条目后，DSH 模型里已写入的上下文窗口与输入模态都会保留，再次点击一键匹配即可重新添加。**

### 自动获取 CLIProxyAPI 提供的上下文窗口

[CLIProxyAPI（CPA）](https://github.com/router-for-me/CLIProxyAPI) 是一款模型 API 代理软件，可接入 Claude、Gemini、Codex 等渠道，并在模型列表接口中返回每个模型的上下文窗口。

**无需额外开关或配置**：点击 **一键匹配** 时，凡是使用 OpenAI Completions 或 Responses 协议（协议未填写时按 OpenAI Completions 处理）且配置了 `baseURL` 的服务商，插件后台都会自动用该服务商已有的凭据和请求头请求一次 `GET {baseURL}/models?client_version=1`。如果该服务商不是 CLIProxyAPI 或接口返回不支持，会自动跳过并继续使用 `models.dev` 资料。

插件会将响应中的 `models[].slug` 与该服务商下已配置的模型 ID 精确匹配，读取 `context_window`（该字段缺失或无效时回退到 `max_context_window`），并在下拉框中将来源标为 **CLIProxyAPI**。

- 同时仍会按模型名称匹配 `models.dev` 资料：上下文窗口会把两种来源一并列出，**输入模态也会自动结合 `models.dev` 一起推荐**。
- 已有显式窗口时默认保留；未配置窗口时优先推荐 CLIProxyAPI 返回的实际部署窗口；两者不同时可在下拉框切换。
- 扫描后如果修改了该服务商配置，保存时会提示重新匹配。

### 手动管理

点击 **添加模型**，选择已配置模型，填写上下文窗口的 token 数（正整数），按需选择输入模态（`不管理`、`纯文本` 或 `文本 + 图片`）后保存；来源链接和备注可选。已有条目点击 **编辑** 修改，保存时会保留原启停状态。

<details>
<summary>查看手动编辑界面</summary>

<p align="center">
  <img loading="lazy" src="./assets/settings.png" alt="DSH 设置中的模型上下文窗口与输入模态手动编辑表单" width="1000">
</p>

</details>

| 操作 | 结果 |
| --- | --- |
| 编辑并保存 | 保存上下文窗口与输入模态；已启用的条目会自动热同步到 DSH |
| 关闭启用开关 | 保留条目并停止同步；DSH 模型当前的窗口与输入模态保持原值 |
| 打开启用开关 | 恢复按该条目保存的配置持续同步 |
| 删除条目 | 停止管理并保留模型现有配置；之后可通过一键匹配重新添加 |

条目启用期间，请在插件中修改上下文窗口或已托管的输入模态；若希望直接在 DSH 模型设置中维护，先关闭对应条目的启用开关。尚未同步、模型已被移除或保存失败时，卡片上会显示相应提示。

## 匹配规则与资料来源

参考资料（上下文窗口与输入模态）来自 [models.dev](https://models.dev/) 的「服务商目录」与「原厂模型目录」，通过其 [官方接口](https://github.com/anomalyco/models.dev#api) 在线获取，不随插件打包过时的静态快照。页面明确区分 **模型厂家**（研发模型的厂商，如 OpenAI）与 **服务商 provider**（提供 API 的一方，如火山方舟 Coding Plan），并附上对应的资料页面链接。

**每次点击「一键匹配」都会自动检查资料新鲜度：首次使用或缓存超过 24 小时在线刷新，24 小时内复用浏览器本地缓存。** 下载和缓存均由插件内部完成，无需运行脚本，也没有多余的刷新按钮；清理浏览器数据后会重新获取。

若在线更新失败：本地已有上次成功的缓存时，继续使用旧缓存并提示「更新失败，使用上次资料」（不会把旧资料标成最新）；若本地无缓存，会提示重试，同时手动添加仍可正常使用。

| 匹配维度 | 规则 |
| --- | --- |
| 服务商 | **标准化后的精确匹配 + 已知别名**。读取 provider ID 与显示名称，忽略大小写和分隔符，依次匹配服务商 ID、已知别名与服务商名称 |
| 模型 | 优先精确匹配模型 ID、显示名称和已知别名；未命中时提取名称中的系列、版本与型号，允许词序不同或带有路由后缀 |
| 上下文窗口 | 优先使用 CLIProxyAPI 返回值（若接口支持）；其次使用对应服务商目录的窗口；仍未命中时回退到 models.dev 原厂模型规格。均无结果时可保留现有窗口或手动填写 |
| 输入模态 | 优先使用对应服务商目录中的输入模态，未命中时回退到 models.dev 原厂模型规格，仅提取 DSH 支持的 `text` 与 `image`（纯音频等非文本/图像模型不自动填写） |

例如，`GLM-5.3` 与 `glm_5_3` 可直接匹配，`glm-5.3-20260814` 会作为日期后缀候选等待确认。匹配严格区分主版本号及 `flash`、`mini`、`thinking` 等子型号，不会修改你原有的 provider / model ID。

**名称不必写全，也不必按固定顺序排列。** 以下是典型匹配示例（实际候选以本次获取的 `models.dev` 资料为准）：

| 配置中的名称 | 匹配到的模型 | 识别方式 |
| --- | --- | --- |
| `k3` | Kimi K3 | models.dev 中 Kimi Coding Plan 使用的模型 ID |
| `m3` | MiniMax M3 | 从短名称唯一识别型号 |
| `astra-6-gpt` | GPT-6 Astra | 从乱序名称提取系列、版本与型号 |
| `gpt-6-astra-cdx` | GPT-6 Astra | 提取模型信息，忽略额外的 `cdx` 路由后缀 |
| `dmx/gpt-6-astra-cdx` | GPT-6 Astra | 去除服务商前缀与路由后缀后识别 |

短名称或模糊匹配的候选都会标为「待确认」，**不会默认勾选**。只有能唯一确定具体型号时才会给出候选；如果同一系列已有多个版本（例如 `GPT-6 Astra` 与 `GPT-6.2 Astra`），仅写 `astra-gpt` 或 `gpt` 不会盲目猜测。

目前内置维护的服务商别名为 `ark-agent-plan-cn`、`ark-agent-plan`、`ark-coding-plan-cn`、`ark-coding-plan`，均对应火山方舟 Coding Plan（`volcengine-coding-plan`）。插件不会仅凭 API 地址或名称相似度猜测套餐。

**中转站、套餐与独立部署的实际窗口和识图支持可能与原厂不同，勾选确认时请以实际部署为准。** 选择「保留当前窗口」或「保留当前模态」时，按当前配置记录，不附上公开资料链接。

关于隐私与安全：
- 插件仅从 `models.dev` 下载公开资料，全部匹配都在本地完成，**绝不向 `models.dev` 上传你的模型配置或任何凭据**。
- 只有在服务端探测某个 OpenAI 协议服务商是否支持 CLIProxyAPI 时，才会用该服务商自身配置的凭据请求它自己的 `{baseURL}/models?client_version=1`。
- 公开资料刷新不会自动改写你已保存的条目；批量确认严格使用当前预览时的快照，避免预览期间数据变化导致误写。

## 开发

```bash
npm ci
npm run check
npm test
npm pack --dry-run
```

本地调试时，可将源码目录直接链接到 DSH profile：

```bash
dsh plugin --profile web add "link:/absolute/path/to/dsh-model-context-catalog"
```

更新离线测试夹具（不随 npm 包发布）：

```bash
node scripts/update-test-catalog.mjs
npm run check
npm test
```

测试夹具记录来源 URL、获取时间和内容摘要。自动化测试完全离线，覆盖按需拉取、24 小时缓存、过期刷新、失败回退、匹配、勾选批量配置、并发变更拦截、目录热同步及字段保留。

源码按职责划分在 `src/host/`、`src/domain/`、`src/discovery/`、`src/data/` 和 `src/client/`；`lib/` 为构建产物，请修改 `src/` 后重新构建。贡献规范见 [CONTRIBUTING.md](./CONTRIBUTING.md)，版本记录见 [CHANGELOG.md](./CHANGELOG.md)，问题欢迎提交到 [GitHub Issues](https://github.com/HOWILLMAKEIT/dsh-model-context-catalog/issues)。

## License

[MIT](./LICENSE)。模型参考资料的来源与许可见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
