# Model audit log

A dated record of every [model audit](../FORK.md#the-model-bundle-and-its-audit)
pass: what was checked, which providers the network could actually reach, and
what changed. It lives here rather than in FORK.md because FORK.md is
instructions and this is a record — but it is the record you read _first_, since
the audit is deliberately opt-in and "when did anyone last look?" is the question
that decides whether to run one.

Newest first. Append a pass; never rewrite one. A dated line is what tells the
next person whether the roster was checked last week or last year, and _which_
providers that pass could actually reach.

- **2027-01-01 — image input of two home entries only (roadmap item 79). No price, slug, window or
  roster was checked and none changed. No `config_version` bump.** `deepseek-v4.1-flash` and
  `qwen-3.7-plus` now say `supports_vision: true`, in both synced sources. This settles two lines
  of the 2026-12-31 pass below. DeepSeek's vision guide (`api-docs.deepseek.com/guides/vision.md`,
  read that day) sends `deepseek-flash` an `image_url` block with a `data:` URL and takes JPEG,
  PNG, GIF and WebP; its pricing page still says "Not supported" for V4 Pro, which keeps `false`.
  Alibaba's Model Studio vision page (read that day) names Qwen3.7-Plus in its image limits, up to
  250 images sent as base64; GIF is not among its formats. No key was at hand, so no image was sent
  to either.

- **2027-01-01 — the efforts of the two xAI entries only (roadmap item 79, F2 and B4). No price,
  slug, window or roster was checked and none changed. `config_version` 87.** Read off api.x.ai
  by `backend/scripts/cad_endpoint_checks.py` with the owner's Grok plan: `grok-4.7` takes `low`,
  `medium`, `high` and `xhigh` and refuses `none`; `grok-4.3` takes those and `none`. xAI's
  reasoning page (`docs.grok.com`, read that day) says the same of `grok-4.7`. For `grok-4.3`
  its text describes only `none`, `low` and `medium`, while the model data in the same page lists
  all five, so the top two are accepted and not known to differ. Both blocks got the effort
  contract in both synced sources, and migration 87 carries it and the client of 2026-12-31 to an
  entry already in a `config.yaml`.

- **2026-12-31 — the client of the two xAI entries only (roadmap item 79, B4). No price, slug,
  window or roster was checked and none changed. No `config_version` bump.** `xai-grok-4.7` and
  `xai-grok-4.3` moved from `langchain_openai:ChatOpenAI` to
  `deerflow.models.patched_grok:PatchedChatGrok`, in both synced sources: xAI's pages
  (`docs.grok.com`, read that day) call Chat Completions deprecated and say it cannot carry
  Grok's encrypted reasoning, which the Responses API takes back. An entry already in a
  `config.yaml` keeps the old client. No key was at hand, so nothing was sent to xAI
  (`docs/cad-parity-fixes.md`, B4).

  **Seen on the way, not changed.** xAI's pages now show the base URL `https://api.grok.com/v1`.
  The entries keep `https://api.x.ai/v1`; the pages that were read do not say that it goes away.

- **2026-12-31 — context windows only (roadmap item 79, A1). No price, slug or roster was
  checked and none changed. No `config_version` bump.** The six home entries that had no window
  got one, in both synced sources. Haiku 5.5 is now the only stock entry without one, on purpose.

  | Entry | Window | Read from |
  | --- | --- | --- |
  | GPT-6.1 Terra | 1,050,000 | OpenAI's model page (`developers.openai.com`) |
  | GPT-6 Luna | 1,050,000 | OpenAI's model page |
  | Gemini 3.5 Flash-Lite | 1,048,576 | Google's own host on OpenRouter; `ai.google.dev` now redirects to `aistudio.google.com`, which this network refuses |
  | Mistral Small 4 | 262,144 | "256K" on Mistral's model page; Mistral's own host on OpenRouter gives the exact figure |
  | Kimi K3 | 1,048,576 | Moonshot's pricing page: "All K3 series models" |
  | Qwen3.7 Plus | 1,000,000 | Alibaba's model page (max input 991,808) |

  A declared window lets compaction wait until 150,000 tokens, which stays below the prompt
  sizes at which GPT-6.1 Terra (272K) and Qwen3.7 Plus (256K) bill more.

  **Seen on the way, not changed.**
  - `deepseek-flash` serves DeepSeek-V4.1-Flash-1214 now, and DeepSeek's page still marks vision
    ✓ for it and "Not supported" for V4 Pro. The home entry still says `supports_vision: false`,
    while the bundle's OpenRouter entry for the same snapshot says `true`.
  - Alibaba's page lists image input for Qwen3.7 Plus; the home entry says
    `supports_vision: false`. Both need one image sent with a live key.
  - xAI's reasoning page names the efforts: Grok 4.7 takes low to xhigh, Grok 4.3 none to medium
    by its text and none to xhigh by the model data inside the page (`docs/cad-parity-fixes.md`,
    F2).

- **2026-12-25 (branch `claude/confident-hopper-gfnkn2`) — closes the two gaps of the
  2026-12-24 pass, once the owner allowed `docs.grok.com`, `dev.meta.ai`,
  `llama.developer.meta.com` and `ai.meta.com`. xAI's prices are tier 1 again and unchanged.
  Meta sells a direct API, so it gets a home block. No bundled price changed. No
  `config_version` bump.** Not a full pass: only xAI and Meta were read.

  **What the network reached.**
  - `docs.grok.com` (where `docs.x.ai` redirects), 200: pricing and models. Grok 4.7 `$2/$6`
    and Grok 4.3 `$1.25/$2.50`, for prompts under 200K tokens; at or above that the whole
    request bills double, as before. Grok 4.6 costs the same as 4.7. These had not been re-read
    since 2026-11-29.
  - `dev.meta.ai`, 200: pricing, models, Muse Ember, Muse Spark, reasoning, chat completions,
    tool calling, authentication, the geographic policy. `llama.developer.meta.com` redirects
    to it, and `ai.meta.com` answers but renders no text.

  **Meta's home block** (`META_API_KEY`), by FORK.md step 3's rule for a lab that ships a
  consumer API. Base URL `https://api.meta.ai/v1`, OpenAI-compatible.
  - **Muse Ember 1.1** `$0.07/$0.35`, cache `$0.002`: the doubled flagship.
  - **Muse Spark 1.3** `$1.25/$4.25`, cache `$0.15`: the larger model Meta pairs it with,
    "recommended for new work". Its OpenRouter use is small (4–10B tokens a day), so it is
    direct only.
  - **Muse Wonder** (`$4/$20`) stays out: Meta calls it a preview. Look again at general
    availability.
  - Both windows are 1,048,576. Both always reason (`none` gets a 400), by default at `max` and
    `high`; the entries send `medium` unless a mode picks another effort. The routed Ember's
    effort values, read from OpenRouter's catalog on 12-24, are now confirmed on Meta's page.
  - Meta's examples read the key from `MODEL_API_KEY`. The block is gated on `META_API_KEY`,
    because a variable with so general a name may be set for something else.
  - Limits to know: only `tool_choice: auto` is accepted, chat completions do not carry
    reasoning from one turn to the next, and the API is open only in some countries.

  **Open:** xAI's docs now give `https://api.grok.com/v1` as the API address and no longer
  mention `api.x.ai`, which the bundle uses. No page announces that the old address stops, and
  neither could be called from here, so it was left. With a key, call both; move to the new
  address when the old one is retired or fails.

  **Settings that need a live key to confirm:** both Meta entries.

- **2026-12-24 (branch `claude/confident-hopper-gfnkn2`) — tier 1 for every price except
  xAI's home block, which was left as shipped because its docs could not be reached. No
  bundled list price changed. Roster: Claude Opus 5.6 and Sonnet 5.6 (released 12-21) roll in
  and Opus 5 and Sonnet 5 out, Opus 5.6 takes the routed slot from Opus 5.5, Muse Ember 1.1
  replaces Llama 4 Maverick, and the routed DeepSeek V4.1 Flash moves to snapshot 1214. Two
  routed context windows shrink. No `config_version` bump.** The repository owner asked for
  this pass in words, with a change-cycle level 1 run.

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter and reported five
  price findings and 11 `new_candidate` rows; no retired slug, no promo change, no price in a
  display name, and the two synced sources agree. Four price findings are catalog-headline
  artifacts, and the lab's own endpoint on `/endpoints` matches the bundle at discount 0: Kimi
  K3.1 Pro `$2/$10` (the headline is KT's mxfp4 host), DeepSeek V4 Pro 0813 `$0.66/$1.98`
  off-peak and V4.1 Flash `$0.15/$0.60` off-peak, both with the doubled weekday peak the bundle
  carries, and Nemotron 3 Ultra, which has no NVIDIA host (Fireworks spot `$0.30/$1.20`; the
  bundled `$0.50/$2.20` is still DeepInfra's). The fifth is Qwen4 Max's shipped 5% discount,
  still on both Alibaba endpoints. Fable 5.2, GPT-6.3 Astra, GPT-6.2 Sol, Grok 4.7, Gemini 4
  Neon, MiniMax M4, GLM-5.4 and Mistral Large 4 match on their labs' hosts.

  **What the network reached.**
  - `openrouter.ai`, 200: the catalog, `/endpoints` for all routed slugs and the candidates,
    `/activity` for each model weighed below, `/rankings` ("Usage data through Dec 23, 2026").
  - `platform.claude.com`, 200: pricing, models overview, deprecations, release notes, both 5.6
    migration guides, effort, preserved thinking. Fable 5.2 `$8/$40` (cache `$0.20`), Opus 5.6
    and 5.5 `$4/$20` (`$0.20`), Sonnet 5.6 and 5.5 `$2/$10` (`$0.10`), Haiku 5.5 `$0.10/$0.50`
    (≤100K). The overview's current four are Fable 5.2, Opus 5.6, Sonnet 5.6 and Haiku 5.5;
    all bundled ids are active.
  - `developers.openai.com`, 200: GPT-6.3 Astra `$8/$40`, 6.2 Sol `$2/$10`, 6.1 Terra `$1/$5`,
    6 Luna `$0.10/$0.50`, unchanged.
  - `cloud.google.com` (model-garden pricing), 200: Neon `$3/$15`, 3.8 Flash's intro
    `$0.75/$3.75` still through 2026-12-31, 3.5 Flash-Lite `$0.30/$2.50`,
    Hydrogen and Helium `$1.50/$7.50`.
  - `api-docs.deepseek.com`, 200: prices unchanged; the change log's 12-14 entry says
    `deepseek-flash` now serves V4.1-Flash-1214.
  - `docs.mistral.ai`, 200: Large 4 `$0.70/$2.10`, Small 4 `$0.15/$0.60`, both GA.
  - `www.alibabacloud.com`, 200: Qwen4 Max `$1.50/$4.50` International. Qwen3.7 Plus
    `$0.40/$1.60`, still with a "limited-time 20% discount" that states no end, so the list
    price stays bundled as before.
  - `platform.minimax.io` and `docs.z.ai`, 200: M4 `$0.80/$3.10`, M3.1 Flash `$0.15/$0.60`,
    GLM-5.4 and 5.3 `$1.40/$4.40`, 5.3 Flash `$0.15/$0.50`, unchanged.
  - `platform.kimi.ai`, 200: Kimi K3 `$3/$15` (cache `$0.30`). The tables are now filled in by
    script, so read the figures in the page's source. K3.1 Pro was read off Moonshot's own
    OpenRouter host.
  - Refused by the proxy: `docs.grok.com` (where `docs.x.ai` redirects), `aistudio.google.com`,
    Meta's `dev.meta.ai`, `llama.developer.meta.com` and `ai.meta.com`, and Tencent's
    `www.tencentcloud.com`, `cloud.tencent.com` and `hunyuan.tencent.com`.

  **Roster** (OpenRouter `/activity`, prompt plus completion tokens a day; the page now holds
  two rows a day, and these are the larger one, whose weekly sum is the rankings' figure).
  - **Opus 5.6 and Sonnet 5.6** are the mechanical generation roll: 292–337B and 127–174B a
    day since 12-22, the day after release, against 5.5's 595–1,044B and 238–400B. The
    5.5 pair stays as the previous generation. Settings are 5.5's: adaptive thinking that
    cannot be turned off, no forced tool choice, no sampling parameters, five effort levels.
    Two differences: Sonnet 5.6's API default effort is `medium` where 5.5's is `high`, which
    only a caller that names no effort sees; and Opus 5.6 needs 30-day data retention unless
    the organization qualifies for zero retention, noted beside its entry.
  - **Preserved thinking.** The 5.6 models answer a changed prefix with a 400 where 5.5 only
    might. `models/preserved_thinking.py` already matched both ids by family, and its retry
    still uses the current beta header and error text; both ids are now pinned by its test.
  - **DeepSeek V4.1 Flash 1214** replaces 1017 as the routed snapshot, because DeepSeek's own id
    now serves it. It is #1 this week (124T tokens).
  - **Muse Ember 1.1 replaces Llama 4 Maverick**, the Meta change owed since 2026-11-13. It is
    #8 on the weekly board (6.14T, new there) and #6 today, at 780–972B a day since 12-17;
    Maverick does about 1B. Every
    host, Meta's own included, charges `$0.07/$0.35` at discount 0. Meta's frontier Muse Wonder
    (`$4/$20`, 9–25B a day) and Spark 1.3 (4–10B) are on no board. OpenRouter's catalog says it
    always reasons, at `max` unless told otherwise, so the entry declares its effort values with
    `medium` as the default. No home block: Meta's own docs were out of reach.
  - **Declined, with the condition to look again:**
    - Mistral 5 Flash (`$0.21/$0.60`) and 5 Nano (`$0.105/$0.30`), 12-17: well used (210–455B
      and 158–347B a day, at a 50% launch discount) against Small 4's 2B, but Mistral labels both
      Public Preview. Large 4 waited for general availability too; then 5 Flash replaces Small 4
      at home and is weighed against Large 4 for the routed slot.
    - Gemini Helium (12-18, "successor to Hydrogen"): 108B a day and rising, still under 3.8
      Flash's 167–259B at half its price. Both cost `$1.50/$7.50` from 2027-01-01; re-judge then.
      This replaces the open question about Hydrogen, now at 53–76B.
    - Tencent Hy4.1 flash: released today, and Tencent's own pages are out of reach.
    - Not chat models or not for general use: Nano Banana 3, Lyria 4, GPT-6.2 Cyber (`$40/$200`).
    - No new evidence: Pixtral Large 2502, Qwen4 35B A3B. Nemotron 3.5 Super VL is #10 this week
      only as its free variant; the paid one does 7–12B a day, like the bundled 3 Ultra's 5–8B.
  - GLM-5.3 keeps its previous-generation slot (253–443B a day since 12-19 against 5.4's 143–251B).

  **Context windows**, by the 12-11 rule (the smallest among a slug's hosts): Kimi K3.1 Pro
  770,000 → 262,144 (Featherless), GLM-5.4 1,048,576 → 262,144 (Wafer), DeepSeek V4.1 Flash
  262,144 → 524,288 (Inworld), Muse Ember 1.1 1,048,576. The other routed windows still hold.

  **Settings that need a live key to confirm:** Muse Ember's `reasoning_effort` values (from
  OpenRouter's catalog), and the ones the 12-11 pass listed.

  **Also corrected:** FORK.md's discount paragraph still named the routed Gemini 3.8 Flash,
  which left on 12-11.

  **Step 8.** `python3 scripts/sync-api-key-models.py --dry-run` exits 0, the step 8 suites and
  the preset, upgrade and preserved-thinking tests pass, and `scripts/check_config_version.sh`
  is OK at 83. A second `audit_models.py` run reports nothing for the four rolled slugs beyond
  the V4.1 Flash headline artifact.

- **2026-12-11 (branch `claude/model-audit-1797014535`) — tier 1 for every price except
  xAI's home block, which was left as shipped because its docs could not be reached. No
  bundled list price changed. Four roster rolls, the ones the 2026-12-05 pass left owed plus
  GPT-6.3 Astra, released today: GPT-6.3 Astra replaces GPT-6.2 Astra, MiniMax M4 replaces M3,
  GLM-5.4 joins z.ai's home block first and takes the routed slot from GLM-5.3, which keeps a
  home slot, and Gemini 4 Neon replaces Carbon at home and 3.8 Flash as Google's routed entry.
  Context windows are now declared for 29 more entries (A1). No `config_version` bump.** The
  repository owner asked for this pass in words, as part of a change-cycle level 1 run.

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter (466 models) and
  reported seven price findings and 12 `new_candidate` rows; no retired slug, no promo change,
  no price in a display name, and the two synced sources agree. Every price finding is a
  catalog-headline artifact: each lab's own endpoint on `/endpoints` matches the bundle at
  discount 0 — Fable 5.2 `$8/$40`, Opus 5.5 `$4/$20`, GPT-6.2 Astra `$8/$40`, Sol `$2/$10`,
  Grok 4.7 `$2/$6`, Kimi K3.1 Pro `$2/$10` (cache `$0.20`), GLM-5.3 `$1.40/$4.40` (Z.AI fp8),
  MiniMax M3 `$0.30/$1.20`, Mistral Large 4 `$0.70/$2.10`, Llama 4 Maverick `$0.35/$1.00`
  (Parasail), DeepSeek V4 Pro 0813 `$0.66/$1.98` off-peak with the `$1.32/$3.96` peak override,
  V4.1 Flash 1017 `$0.15/$0.60` with `$0.30/$1.20` at peak. Qwen4 Max is still 5% off
  (`$1.425/$4.275`), and every Google endpoint still shows 3.8 Flash at 50% off. Nemotron 3
  Ultra still has no NVIDIA host; Fireworks added a `$0.30/$1.20` spot host, so the bundled
  `$0.50/$2.20` (DeepInfra) stays a host price, not a floor.

  **What the network reached.**
  - `openrouter.ai`, 200: the catalog, `/endpoints` for all 15 routed slugs and the four new
    ones, `/activity` for each model weighed below, and `/rankings`.
  - `platform.claude.com`, 200: pricing, models overview, deprecations, release notes (12-08,
    12-09 and 12-10 are platform-only). Fable 5.2 `$8/$40`, Opus 5.5 `$4/$20`, Sonnet 5.5
    `$2/$10`, Haiku 5.5 `$0.10/$0.50` (≤100K), Opus 5 `$5/$25`, Sonnet 5 `$2/$10`; all active.
  - `developers.openai.com`, 200: pricing, models, deprecations and the GPT-6.2 and 6.3 Astra
    pages. The models page lists GPT-6.3 Astra, 6.2 Sol, 6.1 Terra and 6 Luna; 6.2 Astra is
    gone from it. GPT-6.3 Astra: `$8/$40` (cached `$0.40`), 1,050,000 context, 922K max input,
    128K max output, text, image and audio in, reasoning.
  - `cloud.google.com` (model-garden pricing), 200: Neon `$3/$15` (cache `$0.15`), Hydrogen
    `$1.50/$7.50`, Carbon `$4/$20` from 12-01, 3.8 Flash intro `$0.75/$3.75` through
    2026-12-31 (standard `$1.50/$7.50`), 3.5 Flash-Lite `$0.30/$2.50`.
  - `api-docs.deepseek.com`, 200: unchanged prices; change log newest 2026-11-13; 1M context.
  - `platform.kimi.ai`, 200: K3.1 Pro `$2/$10`, K3 `$3/$15`, unchanged.
  - `www.alibabacloud.com`, 200 ("Last Updated: Dec 11, 2026"): Qwen4 Max `$1.50/$4.50`
    International, 1M; Qwen3.7 Plus `$0.40/$1.60` with a limited-time 20% discount, not shipped
    (the home entry carries no discount block, and the page gives no end date).
  - `docs.mistral.ai`, 200: Large 4 `$0.70/$2.10`, Small 4 `$0.15/$0.60`. `mistral.ai/pricing`
    gave no figures.
  - `platform.minimax.io`, 200: M4 `$0.80/$3.10` (cache `$0.05`), M3.1 Flash `$0.15/$0.60`, M3
    under Legacy; models intro gives both current models a 1M window.
  - `docs.z.ai`, 200: pricing, the GLM-5.4 page, thinking mode, release notes. GLM-5.4
    `$1.40/$4.40` (cached `$0.26`), the same as 5.3; 1M context, 128K output; temperature 1 and
    top_p 0.95 recommended; "thinking.type only supports enabled"; from GLM-5.4
    `clear_thinking` defaults to false.
  - Refused by the proxy: `docs.x.ai` (it redirects to `docs.grok.com`) and
    `aistudio.google.com`. xAI's home prices stay as shipped.

  **Roster** (OpenRouter `/activity`, prompt plus completion tokens a day, 12-01..12-11).
  - **GPT-6.3 Astra replaces 6.2 Astra**, at home and as the dearer half of the routed pair.
    The mechanical roll-forward: OpenAI's models page no longer lists 6.2 Astra, whose usage
    fell from 269B to 69B a day over the period. 6.3 Astra is OpenAI-only on OpenRouter at
    `$8/$40` (fast `$16/$80`). It joins the `openai` preset's always-reasoning set and
    `config_upgrade.py`'s, by family: no live key confirmed that it rejects `none`.
  - **MiniMax M4 replaces M3**, at home and routed: 64–451B a day against M3's 126–177B, priced
    `$0.80/$3.10` on MiniMax's page and its only OpenRouter host. Its entries keep M3's
    `temperature: 1.0`; MiniMax's text-generation guide speaks of an effort setting but states
    no temperature rule, and no M4 preset was added to Settings → Models, whose wire format
    for M4 is unverified.
  - **GLM-5.4 joins z.ai's home block first and takes the routed slot**: 143–569B a day. GLM-5.3
    keeps its home slot under the previous-generation rule: it did 377–839B a day and still
    out-used 5.4 on most days. The 2026-12-05 settings trap is handled: the home entry uses the
    GLM-5.3 Flash shape (required thinking, `openai_extra_body`, history `preserve`, effort
    `low`/`high`/`max`, default `high`, `tool_stream`), and the `zai`/`zhipu-cn` presets
    recognize `glm-5.4` the same way. Its effort values are 5.3 Flash's: the GLM-5.4 page
    names `max` and gives no full list.
  - **Gemini 4 Neon replaces Carbon at home, first, and 3.8 Flash as the routed entry**: 346B
    to 1,114B a day, against Carbon's 83–210B at `$4/$20` and 3.8 Flash's 210–305B. It has an
    11.4% share on the rankings page's weekly board. 3.8 Flash stays at home with its intro
    discount; the one routed discount left is Qwen4 Max's.
  - Declined or watched: Gemini 4 Hydrogen (re-judge when 3.8 Flash's intro ends on
    2026-12-31), Nano Banana 3 (an image model), MiniMax M3.1 Flash (already home), Pixtral
    Large 2502, Nemotron 3.5 Super VL, GPT-6.2 Astra Pro, Qwen4 35B A3B and GLM 5.3 FlashX
    Legal, with no new evidence for any of them.

  **Context windows (A1 of `docs/cad-parity-fixes.md`).** Each routed entry declares the
  smallest `context_length` among its slug's OpenRouter hosts, since OpenRouter can send a
  request to any of them: Fable 5.2 1,000,000; GPT-6.3 Astra and 6.2 Sol 1,050,000; Neon,
  Mistral Large 4 and GLM-5.4 1,048,576; M4, Qwen4 Max and DeepSeek V4 Pro 0813 1,000,000;
  Kimi K3.1 Pro 770,000 (Wafer); Llama 4 Maverick 524,288; DeepSeek V4.1 Flash 262,144
  (Featherless); Nemotron 3 Ultra 202,800 (BaseTen). Home entries take the lab's own page:
  Anthropic's overview for Fable 5.2, Opus 5 and Sonnet 5 (1M), OpenAI's GPT-6.3 Astra page
  (1,050,000), DeepSeek's pricing page for both models (1M), Alibaba's for Qwen4 Max (1M) and
  MiniMax's models intro for M4 and M3.1 Flash (1M). Where the page gives none, the lab's own
  host on OpenRouter: GPT-6.2 Sol 1,050,000; Neon, 3.8 Flash, Mistral Large 4, Kimi K3.1 Pro
  and GLM-5.3 1,048,576. Still undeclared, with no source this pass: Haiku 5.5 (on purpose),
  GPT-6.1 Terra, GPT-6 Luna, Gemini 3.5 Flash-Lite, Mistral Small 4, Kimi K3 and Qwen3.7 Plus.
  Existing installs get the windows by re-installing the bundle or by hand, as with #191.

  **Settings that need a live key to confirm:** GPT-6.3 Astra's required reasoning (inferred
  from its family), GLM-5.4's effort values (borrowed from 5.3 Flash) and MiniMax M4's
  temperature and effort wire format.

  **Step 8.** `python3 scripts/sync-api-key-models.py --dry-run` exits 0. The step 8 suites
  plus the preset, price, upgrade and factory tests pass (853), and so do the critical checks
  (635); `scripts/check_config_version.sh` is OK at 82. A second `audit_models.py` run after the
  edits reports no finding for the four new routed slugs; its five price findings are the
  headline artifacts above, the catalog having moved its cheapest hosts during the day (Kimi
  `$0.253/$8.10`, DeepSeek V4 Pro `$0.55/$2.00`, V4.1 Flash `$0.045/$0.25`, Nemotron Fireworks
  `$0.30/$1.20`) and Qwen4 Max's shipped discount.

- **2026-12-05 (branch `claude/determined-tesla-kmxs33`) — tier 1 for every price except
  xAI's home block, which was left as shipped because its docs could not be reached. No list
  price changed. One discount was added: the routed Qwen4 Max, 5% off. No roster change in
  this pass and no `config_version` bump. Three roster changes are now warranted and owed to
  one dedicated change: MiniMax M4 replaces M3, GLM-5.4 replaces GLM-5.3, and Gemini 4 Neon
  has met the trigger the 2026-11-29 pass set.** The repository owner asked for this pass in
  words, six days after the 2026-11-29 pass, alongside the subagent-kinds change. The three
  rolls were not made here. Each one edits files this change could not touch: the
  roster-pinning tests (`test_sync_api_key_models.py`'s exact routed set and
  `test_setup_wizard.py`'s doubled-flagship list) and FORK.md's key table, which another part
  of this change is editing. GLM-5.4 also needs a settings change (below).

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter (472 models) and
  reported 18 findings: seven price findings and 11 `new_candidate` rows. There was no retired
  slug, no promo change and no price in any display name, and the two synced sources agree. The
  ten catalog-less providers were skipped. Six of the seven price findings are catalog-headline
  artifacts; each lab's own endpoint matches the bundle:
  - Kimi K3.1 Pro: `$0.253/$8.80` is Wafer's mxfp4 `/us` host. Moonshot's own host charges
    `$2/$10` (cache `$0.20`).
  - GLM-5.3: `$0.0697/$1.40` is Wafer's fp4 `/us` host. Z.AI's own host charges `$1.40/$4.40`.
  - Gemini 3.8 Flash: `$0.825/$4.125` is the regional list at 50% off. Every routed Google
    endpoint shows 50% off, so the standard host charges `$0.75/$3.75` against a `$1.50/$7.50`
    list.
  - DeepSeek V4 Pro 0813: `$0.1307/$4.40` is Relace's fp4 host. DeepSeek's own host has the
    off-peak base `$0.66/$1.98` and the weekday peak override `$1.32/$3.96`, which the bundle
    carries.
  - DeepSeek V4.1 Flash 1017: `$0.02/$0.20` is Sail Research's fp4 host (status -5).
    DeepSeek's own host has the off-peak base `$0.15/$0.60` and the peak override `$0.30/$1.20`,
    which the bundle carries.
  - Nemotron 3 Ultra: `$0.50/$2.15` is CoreWeave's bf16 host, the same headline as last pass.
    No host moved its price (see below).

  The seventh is real: Qwen4 Max's `$1.425/$4.275` is the 5% discount, now shipped (below).
  After the edit the audit still reports it as `price_changed`, because the live parser reads
  only the catalog headline. That is the same gap that makes the Gemini 3.8 Flash row appear.

  **What the network reached.**
  - `openrouter.ai`, 200: the catalog, and `/endpoints` for all 15 routed slugs and for Gemini 4
    Neon, Carbon and Hydrogen, MiniMax M4, GLM-5.4 and Qwen4 35B A3B. The bundled slug
    `mistralai/mistral-large-4-0` answers; the bare `mistral-large-4` returns 404, as expected.
    Also read: the model pages of Qwen4 Max and the candidates; the `/activity` pages, which
    carry the daily-token data, of Neon, Carbon, Hydrogen, 3.8 Flash, MiniMax M3 and M4, GLM-5.3
    and 5.4, Qwen4 Max and 35B A3B and Tencent Hy4 flash; `/rankings`, "Usage data through Dec
    4, 2026".
  - `platform.claude.com`, 200: pricing, models overview, deprecations, release notes.
  - `openai.com`, 200: `/api/pricing`, which redirects to `/business/pricing/#api`.
  - `developers.openai.com`, 200: `/api/docs/pricing`, `/models` and `/deprecations`.
  - `cloud.google.com`, 200, redirected to `/model-garden/pricing`. Google's home block was read
    there again.
  - `api-docs.deepseek.com`, 200: pricing and the change log (newest entry still 2026-11-13).
  - `platform.kimi.ai`, 200: pricing, in a page script.
  - `www.alibabacloud.com`, 200: Model Studio pricing ("Last Updated: Dec 05, 2026") and the
    models page.
  - `docs.mistral.ai`, 200: the models overview, with prices in its page data. `mistral.ai/pricing`
    answered too.
  - `platform.minimax.io`, 200: the pricing overview, the models intro and the model release notes.
  - `docs.z.ai`, 200: pricing, the GLM-5.4 page and release notes.
  - **Refused by the proxy:**
    - `docs.x.ai`, new this pass. Every page now answers 301 to `docs.grok.com`, and the proxy
      refused that host, so xAI's own models and pricing pages could not be read.
    - `aistudio.google.com`, where `ai.google.dev` redirects.
    - `www.tencentcloud.com`, `cloud.tencent.com` and `hunyuan.tencent.com`.

  **Prices: tier 1 and unchanged, except where noted.**
  - Anthropic: Fable 5.2 `$8/$40` (cache `$0.20`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
    (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5
    `$0.10/$0.50` (`$0.01`, prompts up to 100K). No introductory window. All six are Active,
    with the same earliest retirements as last pass.
    - Sonnet 4.5 retired on 11-30, and fast mode on Opus 4.8 was removed the same day. Neither
      is bundled.
    - Claude Mythos 5.2 is listed under "Additional models" at Fable 5.2's price. Access requires
      verification through the Cyber Verification Program, so it is not a candidate.
    - The newest release notes (12-01, 12-03, 12-04) are about platform features, not models.
  - OpenAI (developer pricing table, Standard tier): GPT-6.2 Astra `$8/$40`, GPT-6.2 Sol
    `$2/$10`, GPT-6.1 Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`. The `openai.com` price cards
    agree. Nothing newer than GPT-6.2 is listed. The promotional pricing on the page covers only
    the Healthcare and Law variants, which are not bundled.
  - **xAI: tier 3, left as shipped.** The home entries Grok 4.7 `$2/$6` and Grok 4.3
    `$1.25/$2.50` were not re-read, because `docs.x.ai` now redirects to the refused
    `docs.grok.com`. The routed Grok 4.7 is still tier 1: xAI's own OpenRouter endpoint charges
    `$2/$6` (`$4/$12` above 200K).
  - Google (Cloud page): 3.8 Flash `$1.50/$7.50`, with the introductory `$0.75/$3.75` through
    2026-12-31. 3.5 Flash-Lite `$0.30/$2.50`. 4 Carbon now bills `$4/$20` ("Starting December 1,
    2026"), which is what the bundle has always carried, so its promotion ended with no edit
    needed. 4 Neon `$3/$15` (cache `$0.15`), 4 Hydrogen `$1.50/$7.50`.
  - DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`, both peak rates, still
    serving V4-Pro-0813 and V4.1-Flash-1017. Peak hours are 01:00–04:00 and 06:00–10:00 UTC on
    weekdays.
  - Moonshot: K3.1 Pro `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`).
  - Qwen: Qwen4 Max `$1.50/$4.50` (International). Qwen3.7 Plus `$0.40/$1.60`; its "20% off for
    a limited time" still has no end date and is still not shipped.
  - Mistral: Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`. Both pinned ids,
    `mistral-large-4-0` and `mistral-small-2603`, are listed.
  - MiniMax: M3 `$0.30/$1.20` ("Permanent 50% off", prompts up to 512K), M3.1 Flash
    `$0.15/$0.60` (`$0.015`). **M3 is now under "Legacy Models"** on both the pricing page and
    the models intro (see the roll below).
  - z.ai: GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`.

  Routed entries, read off each `/endpoints`:
  - These match their lab's own OpenRouter endpoint at discount 0: Fable 5.2, Opus 5.5, Grok
    4.7, GPT-6.2 Astra, GPT-6.2 Sol, Kimi K3.1 Pro, Mistral Large 4 and GLM-5.3. DeepSeek V4 Pro
    0813 and V4.1 Flash 1017 match too, read with the peak-hour overrides.
  - Llama 4 Maverick: `$0.35/$1.00` on Parasail, its only host.
  - MiniMax M3: MiniMax's own host is back, at `$0.30/$1.20`, as are Parasail and Venice.
  - Nemotron 3 Ultra: NVIDIA still has no paid host.
    - Unchanged since last pass: KT `$0.25/$2.00`, DeepInfra fp4 flex `$0.40/$1.76`, CoreWeave
      bf16 `$0.50/$2.15`, DeepInfra fp4 and Venice fp8 `$0.50/$2.20`, Fireworks and Baseten
      `$0.60/$2.40`, DeepInfra priority `$0.75/$3.30`.
    - The bundle keeps `$0.50/$2.20`, on the same reasoning as the 2026-11-29 pass.
  - Gemini 3.8 Flash: 50% off on all six Google endpoints, so its `discount:` and inherited
    `until: 2026-12-31` stay.
  - **Qwen4 Max: discount added (tier 1).** The model page now shows a "5% off" badge in its
    header, `$1.425/$4.275`.
    - The page now splits its endpoints in two. Under "Standard routing", the one Alibaba Cloud
      Int. endpoint is 5% off. Under "Regional endpoints", the `alibaba/us-east-1` endpoint
      charges `$1.50/$4.50`, and only requests that opt into in-region routing reach it.
    - `/endpoints` agrees: one endpoint, discount 0.05.
    - The three earlier passes withheld this discount because the two readings disagreed and the
      page carried no badge. Both now agree, and the discount covers every endpoint a request
      with default routing can reach.
    - `list = 1.425 / 0.95 = 1.50` and `4.275 / 0.95 = 4.50`, the price already shipped.
    - OpenRouter states no end date, so there is no `until:`.

  **Edits, and step 8.**
  - `config.example.yaml`: the routed Qwen4 Max gained `discount: {input: 1.425, output:
    4.275}`, and its comment was rewritten. The OpenRouter header's promo paragraph now names
    two live promos instead of one.
  - `scripts/wizard/providers.py::MODEL_PRICES`: the same discount, with its comment.
  - `scripts/fixtures/model_audit_stale_catalog.json`: the fixture's deliberate "promo started"
    drift was Qwen4 Max, so carrying the discount in the config erased it, and
    `TestStaleFixture` dropped to three findings. Qwen4 Max now matches the config (1.425/4.275).
    The drift moved to `moonshotai/kimi-k3.1-pro` (promo 1.0/5.0), and the `_comment` says so.
    The fixture again yields exactly four findings, one per kind.
  - Not edited: `.env.example`, the sync script, README and the chart, because the roster did
    not change. FORK.md's "Two entries are currently discounted" sentence and its list of
    OpenRouter promotions still name only Gemini 3.8 Flash. That prose is owed to the next
    change that may edit FORK.md.
  - `bash scripts/check_config_version.sh`: OK, current at 80. The edit is inside a commented
    block and adds no key, so `config_version` stays.
  - `sync-api-key-models.py --dry-run` exits 0. It was also run against a scratch copy of the
    example with all eleven keys set to dummy values: 42 active models, all 42 priced. The three
    discounted entries are the routed Qwen4 Max and both copies of Gemini 3.8 Flash.
  - `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py` and
    `test_audit_models.py`: 227 passed. Before the fixture edit, the same run had 1 failure
    (`TestStaleFixture::test_the_fixture_reports_one_finding_per_deliberate_drift`).
  - `test_model_price_fields.py` and `test_pricing.py`: 83 passed.
  - The tests ran under `uv run --no-sync`.

  **Left alone (published, not shipped, or unknown).**
  - xAI's home prices, unread this pass (above).
  - Qwen3.7 Plus's 20% off.
  - KT's `$0.25/$2.00` and DeepInfra flex's `$0.40/$1.76` on Nemotron 3 Ultra.
  - The published cache-read rates the earlier entries listed, kept off as the conservative
    upper bound.
  - OpenAI's rates above 272K tokens and xAI's above 200K.

  **Settings findings, carried and not edited** (each needs a live key): Mistral Large 4's
  reasoning flag; the MiniMax home entries on plain `ChatOpenAI`; vision under-claimed by
  `deepseek-flash` (DeepSeek's page still marks it ✓) and by Qwen3.7 Plus; the adaptive
  Claudes' forced-tool-use and sampling-parameter limits.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Dec 4, 2026", read
  2026-12-05; daily tokens from each model's `/activity` page).
  - Weekly board: DeepSeek V4.1 Flash 1017 (107T), Hy4 flash (13.7T, asterisked, −65%),
    DeepSeek V4.1 Flash, GLM-5.3 Flash, Claude Opus 5.5, GPT-6 Luna, MiniMax M3.1 Flash, Kimi
    K3.1 Pro, **Gemini 4 Neon (#9, 4.61T, +158%)** and the free Nemotron 3 Ultra. The routed V4.1
    Flash is #1 in every window again.
  - Share of implementation spend: Opus 5.5 19.5%, **Gemini 4 Neon 12.4%**, Kimi K3.1 Pro 9.8%,
    DeepSeek V4.1 Flash 6.3%, Fable 5.2 5.9%, Gemini 4 Carbon 4.7%, Sonnet 5.5 3.8%, GLM-5.3
    3.5%, GPT-6.2 Astra 2.9%, GPT-6.1 Sol 2.7%.
  - New & Trending: Amazon Ergo (#1, 1.47T, new), **GLM 5.4 (#2, 567B, new)**, **MiniMax M4
    (#3, 340B, new)**, scaledown Toolcall (free) (#4), StepFun Step 5 (#5, 85.8B, new).
  - **MiniMax M4: warranted, owed.**
    - MiniMax released it on 12-03 as "New Open-Weight Flagship". Its pricing page and models
      intro list M4 and M3.1 Flash as current, and M3 under "Legacy Models".
    - This is the mechanical flagship roll-forward that _Which models to keep_ makes the
      default: M4 in, M3 out, in the home block and the routed slot.
    - Price, tier 1 on both: `$0.80/$3.10` (cache `$0.05`) on MiniMax's page and on MiniMax's
      own OpenRouter endpoint (its only host, discount 0).
    - Usage: 68B on 12-03, 272B on 12-04, against M3's 83–88B a day.
  - **GLM-5.4: warranted, owed.** The 2026-11-29 condition is met: both the API and the price
    are published.
    - `docs.z.ai` now gives model code `glm-5.4` under "Model API". z.ai's pricing table lists
      GLM-5.4 at `$1.40/$4.40` (cached `$0.26`), the same as GLM-5.3.
    - On OpenRouter, `z-ai/glm-5.4` was created on 12-02, and Z.AI's own fp8 host charges
      `$1.40/$4.40` at discount 0.
    - Usage: 129–227B a day from 12-02, against GLM-5.3's 504–689B.
    - **Settings trap:** z.ai says "thinking.type only supports enabled" and recommends
      `clear_thinking: false`. GLM-5.4 therefore needs the same no-disable handling GLM-5.3
      Flash gets: `providers.py`'s `extra_config_for` and `managed_model_providers.py`, with
      tests. That code is not in this change's scope.
  - **Gemini 4 Neon: the 2026-11-29 trigger is met on both counts, owed.**
    - Neon out-used Carbon on every weekday since Carbon began billing `$4/$20`: 504B, 960B, 578B
      and 479B on 12-01..12-04, against Carbon's 109B, 104B, 95B and 94B.
    - It also reached the weekly board, at #9. 3.8 Flash is absent from that board and did
      265–268B a day.
    - So Neon is the candidate both for Carbon's home slot and for Google's routed slot (3.8
      Flash's intro ends 2026-12-31), with its home entry as the doubling.
    - Price, tier 1: `$3/$15` (cache `$0.15`) on Google's Cloud page and on every standard
      Google endpoint on OpenRouter, at discount 0.
    - The dedicated change has to weigh dropping Carbon, Google's frontier tier, against Neon's
      usage. The routed swap also edits the `google/gemini-3.8-flash` pins in both tests and the
      FORK.md prose about the 3.8 Flash discount.
  - Declined:
    - Qwen4 35B A3B: a small open-weight MoE released on 12-04, with 48B and 76B on its first two
      days. It is on no board, and Qwen's routed slot is its flagship.
    - Gemini 4 Hydrogen: 94–125B a day on 12-01..12-04, still below 3.8 Flash. Re-judge when 3.8
      Flash's intro ends.
    - Carbon as a `new_candidate`: it is the home flagship.
    - No new evidence for Pixtral Large 2502, GPT-6.2 Astra Pro, Nemotron 3.5 Super VL, GLM-5.3
      FlashX Legal or MiniMax M3.1 Flash (already in its home block).
    - GPT-6.2 still leaves no room for a previous-generation slot: GPT-6.1 Sol has fallen to #10
      by share of implementation spend (2.7%).
  - Watch:
    - Further routed siblings: GLM-5.3 Flash (#4 weekly, #3 today, #4 monthly), GPT-6 Luna (#6,
      #5, #5) and MiniMax M3.1 Flash (#7, #9, #8). None is #1 in any window.
    - New labs, on New & Trending only: Amazon Ergo and StepFun Step 5. Neither is on the weekly,
      daily or monthly board.
  - No cloaked codename is in the catalog or on the boards read.

  **Still owed:**
  - One roster change covering MiniMax M4, GLM-5.4 and the Gemini 4 Neon decision, in both
    synced sources and every prose copy (QUICK START, `description=`, the sync docstring,
    `.env.example`, README's bullet and FORK.md's key table). It also needs the two
    roster-pinning tests, the stale fixture, GLM-5.4's thinking settings, and a check of
    MiniMax M4's settings (the M3 entries pin `temperature: 1.0`) against MiniMax's model page.
  - FORK.md's discount prose, which should name the routed Qwen4 Max beside Gemini 3.8 Flash.
  - xAI's home prices, once `docs.grok.com` is reachable.
  - Tencent Hy4 flash is fading:
    - Daily tokens fell to 1.1–1.7T from 12-01, down from 3.5–5.6T in the week before.
    - Tencent's share of requests is 3.4% (−72%).
    - It is still #2 weekly (asterisked), #6 today and #3 monthly.
    - Tencent's pages were refused again. Re-judge it before building the home block the
      earlier entries planned.
  - Meta's Muse line under the `meta/` prefix (not on the boards read this pass).
  - The Mistral Large 4 thinking flag and the MiniMax adapter.
  - Fable 5.2's preserved-thinking guard, checked with a live key (none was provided).
  - Audit-script gaps, reported only. The live parser still reads only the catalog headline.
    Six of the seven price findings are artifacts of that, and the seventh, Qwen4 Max, keeps
    appearing after its discount is shipped.

- **2026-11-29 (branch `feat/sidebar-subagent-threads`) — tier 1 for every price. No price
  edits, no roster change, no `config_version` bump. Gemini 4 Neon has out-used both Gemini 4
  Carbon and Gemini 3.8 Flash on OpenRouter since 11-25 but is on neither the weekly nor the
  monthly board; it is re-judged on the first pass after Carbon's promotion ends. GLM-5.4 still
  has no API.** The repository owner asked for this pass in words, one day after the 2026-11-28
  pass, alongside the sidebar and design-thumbnail change. Nothing in either synced source
  needed to change.

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter (475 models) and
  reported 15 findings: seven price findings and eight `new_candidate` rows, the same eight as
  last pass. There was no retired slug, no promo change and no price in any display name, and
  the two synced sources agree. The ten catalog-less providers were skipped. All seven price
  findings are catalog-headline artifacts; each lab's own endpoint matches the bundle:
  - Kimi K3.1 Pro: `$0.253/$8.80` is Wafer's mxfp4 `/us` host (the headline was Relace's last
    pass). Moonshot's own host charges `$2/$10` (cache `$0.20`).
  - GLM-5.3: `$0.0699/$1.40` is Wafer's fp4 `/us` host. Z.AI's own host charges `$1.40/$4.40`.
  - Gemini 3.8 Flash: `$0.825/$4.125` is the regional list at 50% off. Every routed Google
    endpoint shows 50% off, so the standard host charges `$0.75/$3.75` against a `$1.50/$7.50`
    list.
  - DeepSeek V4 Pro 0813: `$0.0999/$5.00` is Relace's fp4 host. DeepSeek's own host has the
    off-peak base `$0.66/$1.98` and the weekday peak override `$1.32/$3.96`, which the bundle
    carries.
  - DeepSeek V4.1 Flash 1017: the off-peak base `$0.15/$0.60`. DeepSeek's own host has the peak
    override `$0.30/$1.20`, which the bundle carries.
  - Nemotron 3 Ultra, new this pass: `$0.50/$2.15` is CoreWeave's bf16 host, whose price has not
    moved; only the headline moved to it, from `$0.50/$2.20`. It did not follow KT (see below).
  - Qwen4 Max: the endpoint running 5% off (see below).

  **What the network reached.**
  - `openrouter.ai`, 200: the catalog; `/endpoints` for all 15 routed slugs and for Gemini 4
    Neon, Hydrogen and Carbon, GLM-5.3 Flash, GPT-6 Luna, MiniMax M3.1 Flash and Tencent Hy4
    flash; the model pages of Qwen4 Max and Nemotron 3 Ultra; the daily-token data on the model
    pages of Gemini 4 Neon, Carbon and Hydrogen, Gemini 3.8 Flash and 3.5 Flash-Lite, GPT-6.2
    Sol, GPT-6.1 Sol and Hy4 flash; `/rankings`, "Usage data through Nov 28, 2026".
  - `platform.claude.com`, 200: pricing, models overview, deprecations, release notes.
  - `openai.com`, 200: `/api/pricing`, which redirects to `/business/pricing/#api` and carries
    the API price cards in its page data.
  - `developers.openai.com`, 200: `/api/docs/pricing`, `/models`, `/guides/latest-model` and
    `/deprecations`.
  - `docs.x.ai`, 200: models and pricing, now served under `/developers/`, and the release
    notes ("Last updated: November 24, 2026", unchanged).
  - `cloud.google.com`, 200, redirected to `/model-garden/pricing`. Google's home block was read
    there again: `ai.google.dev` still redirects to `aistudio.google.com`, which the proxy
    refused. `generativelanguage.googleapis.com` now opens through the proxy, but the API
    answers 403 without a key, so Google's own model list is still unread.
  - `api-docs.deepseek.com`, 200: pricing and the change log (newest entry 2026-11-13).
  - `platform.kimi.ai`, 200: pricing, in a page script.
  - `www.alibabacloud.com`, 200: Model Studio pricing and models, both still "Last Updated: Nov
    27, 2026".
  - `docs.mistral.ai`, 200: the models overview and the Large 4 and Small 4 model pages.
    `mistral.ai/pricing` answered too.
  - `platform.minimax.io`, 200: the pricing overview.
  - `docs.z.ai`, 200: pricing, the GLM-5.4 page, release notes.
  - Refused by the proxy: `aistudio.google.com`; `docs.cloud.google.com`, `deepmind.google` and
    `blog.google`, tried this pass for Google's own description of Neon; `www.tencentcloud.com`,
    `cloud.tencent.com` and `hunyuan.tencent.com`.

  **Prices — tier 1, unchanged on every entry.**
  - Anthropic: Fable 5.2 `$8/$40` (cache `$0.20`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
    (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5
    `$0.10/$0.50` (`$0.01`, prompts up to 100K). No introductory window. All six are Active,
    with the same earliest retirements as last pass. Sonnet 4.5 retires 2026-11-30 and Opus 4.5
    on 2027-01-22; a grep finds neither in either source, `.env.example` or the sync script.
    The newest release-note entries (11-23, 11-24) are Enterprise Analytics fixes.
  - OpenAI, on both the `openai.com` price cards and the developer pricing table: GPT-6.2 Astra
    `$8/$40`, GPT-6.2 Sol `$2/$10`, GPT-6.1 Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`. No card
    carries a promotion. Terra and Luna still appear on the deprecations page only as
    replacements. Nothing newer than GPT-6.2 is listed.
  - xAI (models page and pricing table): Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50` (prompts under
    200K). Nothing newer than 4.7 is listed.
  - Google (Cloud page): 3.8 Flash `$1.50/$7.50`, with the introductory `$0.75/$3.75` through
    2026-12-31. 3.5 Flash-Lite `$0.30/$2.50`. 4 Carbon `$2/$10` "through November 30, 2026" (a
    50%-credits-back promotion) and `$4/$20` "Starting December 1, 2026". The bundle has shipped
    `$4/$20` with no `discount:` since Carbon joined, so the rise needs no edit. A `discount:`
    with `until: 2026-11-30` would expire within a day of this pass, and the Gemini API's own
    pricing page, which is what the home block bills through, is still refused. 4 Neon `$3/$15`
    (cache `$0.15`), 4 Hydrogen `$1.50/$7.50`.
  - DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`, both peak rates, still
    serving V4-Pro-0813 and V4.1-Flash-1017.
  - Moonshot: K3.1 Pro `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`).
  - Qwen: Qwen4 Max `$1.50/$4.50`. Qwen3.7 Plus `$0.40/$1.60`; its "20% off for a limited time"
    still has no end date and is still not shipped.
  - Mistral: Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`. Both pinned ids,
    `mistral-large-4-0` and `mistral-small-2603`, are on their model pages.
  - MiniMax: M3 `$0.30/$1.20` ("Permanent 50% off", prompts up to 512K), M3.1 Flash
    `$0.15/$0.60` (`$0.015`).
  - z.ai: GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`.

  Routed entries, read off each `/endpoints`:
  - Fable 5.2, Opus 5.5, Grok 4.7, GPT-6.2 Astra, GPT-6.2 Sol, Kimi K3.1 Pro, Mistral Large 4
    and GLM-5.3 match their lab's own OpenRouter endpoint at discount 0. DeepSeek V4 Pro 0813
    and V4.1 Flash 1017 match it too, read with the endpoint's peak-hour overrides.
  - Llama 4 Maverick: `$0.35/$1.00` on Parasail, its only host.
  - Nemotron 3 Ultra: NVIDIA still has no paid host. KT charges `$0.25/$2.00`, DeepInfra fp4 and
    Venice fp8 `$0.50/$2.20`, CoreWeave bf16 `$0.50/$2.15`. Hosts the last pass did not list:
    DeepInfra fp4 flex `$0.40/$1.76`, Fireworks and Baseten `$0.60/$2.40`, and DeepInfra's
    priority tier `$0.75/$3.30`. The catalog headline moved to CoreWeave's `$0.50/$2.15`, not to
    KT. The bundle keeps `$0.50/$2.20`: it is still the rate on the two hosts it was read from,
    no host moved its price, and the headline differs from it by $0.05 on output only.
  - MiniMax M3: MiniMax's own host is still absent. Parasail and Venice charge `$0.30/$1.20`,
    which is MiniMax's list.
  - Gemini 3.8 Flash: 50% off on all six Google endpoints, so its `discount:` and inherited
    `until: 2026-12-31` stay.
  - Qwen4 Max: unchanged since the last three passes. `/endpoints` lists only the `alibaba`
    endpoint at `$1.425/$4.275`, discount 0.05. The model page lists two "Alibaba Cloud Int."
    entries, `$1.425/$4.275` and `$1.50/$4.50`, with no badge. The two readings still disagree,
    so the 5% is again **not shipped**, and the standard `$1.50/$4.50` stays.

  **Synced, and step 8.**
  - Nothing was edited in `config.example.yaml`, `providers.py`, the sync script,
    `.env.example`, README or the stale fixture. `scripts/config_upgrade.py`, run with
    `git show HEAD:config.example.yaml` against the working copy, reports "already up to date
    (version 80)", and `scripts/check_config_version.sh` reports the chart current at 80, so
    `config_version` stays.
  - Prose copies read by eye: QUICK START, every `description=`, the sync script's docstring,
    `.env.example`, and README's leading bullet and wizard paragraph name the current roster.
  - Every routed name ends `(OpenRouter) (p)`, no direct name carries `(p)`, and all 42 entries
    carry a `price:` block. The doubling, both routed pairs and the routed-only set
    (`meta-llama` + `nvidia`) hold; `TestFirstPartyKeyCoverage` passed.
  - `sync-api-key-models.py --dry-run` exits 0. This checkout has no `config.yaml` or `.env`, so
    it was also run against a scratch copy of the example with all eleven keys set to dummy
    values: all eleven blocks were enabled, with 42 active models, all 42 priced.
  - `test_sync_api_key_models.py`, `test_setup_wizard.py` and `test_config_integrity.py`: 172
    passed. `test_model_price_fields.py`, `test_config_integrity.py`, `test_pricing.py` and
    `test_audit_models.py`: 158 passed. The six files in one run: 310 passed (306 last pass).
  - The price-snapshot row (`test_run_pricing_snapshot.py`, `test_thread_token_usage.py`,
    `test_run_repository.py`): 138 passed, 7 skipped.
  - The tests ran under `uv run --no-sync`, so the shared environment was not re-synced.
  - The stale fixture yields exactly four findings, one per kind. The price-in-name grep prints
    nothing. The discount grep shows only the header's example and the two Gemini 3.8 Flash
    discounts.

  **Left alone (published, not shipped, or unknown).**
  - Carbon's `$2/$10` promotion (it ends 11-30), Qwen3.7 Plus's 20% off and the routed Qwen4
    Max's 5%.
  - KT's `$0.25/$2.00` and DeepInfra flex's `$0.40/$1.76` on Nemotron 3 Ultra, above.
  - The published cache-read rates the earlier entries listed, kept off as the conservative
    upper bound.
  - OpenAI's rates above 272K tokens and xAI's above 200K.

  **Settings findings, carried and not edited** (each needs a live key): Mistral Large 4's
  reasoning flag; the MiniMax home entries on plain `ChatOpenAI`; vision under-claimed by
  `deepseek-flash` (DeepSeek's page still marks it ✓) and by Qwen3.7 Plus; the adaptive
  Claudes' forced-tool-use and sampling-parameter limits.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Nov 28, 2026", read
  2026-11-29).
  - Weekly board: DeepSeek V4.1 Flash 1017 (90.6T), Tencent Hy4 flash (30.8T), DeepSeek V4.1
    Flash, GLM-5.3 Flash, GPT-6 Luna, Claude Opus 5.5, MiniMax M3.1 Flash, Kimi K3.1 Pro, the
    free Nemotron 3 Ultra and GLM-5.3. The routed V4.1 Flash is #1 in every window again.
  - Share of implementation spend: Opus 5.5 20.4%, Kimi K3.1 Pro 9.2%, Gemini 4 Neon 8.3%,
    DeepSeek V4.1 Flash 6.0%, Fable 5.2 5.8%, Gemini 4 Carbon 5.6%, Sonnet 5.5 4.2%, GLM-5.3
    3.7%, GPT-6.1 Sol 3.7%, Kimi K3 2.3%.
  - **Gemini 4 Neon: declined this pass, with a trigger.** The catalog's description calls it "a
    fast, mid-priced model in the Gemini 4 family" and Carbon "a frontier Gemini 4 model";
    Google's own model docs were refused. Its daily tokens passed Carbon's on every weekday from
    11-24 (234.5B against 129.9B) and 3.8 Flash's from 11-25 (297.6B against 249.9B). On 11-28
    it did 910.4B, against Carbon's 146.9B and 3.8 Flash's 181.4B. It is #5 on today's board
    (829B) and #3 by share of implementation spend (8.3%, up from #6 at 4.9%), but on neither
    the weekly nor the monthly board.
    - The Google home block is already flagship + 2. Neon has no slot without displacing Carbon
      (the frontier tier), 3.8 Flash (the routed, doubled entry) or 3.5 Flash-Lite (the cheap
      pick). One strong week is short of what earlier roster changes waited for.
    - Carbon was at half price for the whole window. That makes Neon's lead more telling, but it
      leaves Carbon's demand at `$4/$20` unknown.
    - **Trigger:** on the first pass after 2026-12-01, if Neon still out-uses Carbon on weekdays
      once Carbon bills `$4/$20`, it is the candidate for Carbon's slot in the home block.
      Carbon took Argon's slot on that evidence on 2026-11-16; weigh it against Carbon being
      Google's frontier tier. If Neon also reaches the weekly board above 3.8 Flash, it is the
      candidate for Google's routed slot as well, with its home entry as the doubling. Either is
      a roster change in both synced sources and every prose copy.
  - GPT-6.2 still leaves no room for a previous-generation slot. GPT-6.1 Sol is #9 by share of
    implementation spend (3.7%), and on 11-28 it edged GPT-6.2 Sol again (223B against 195B).
    But its daily tokens have halved since 11-17 (491B) and are still falling, and the rule asks
    for a previous generation that holds its share.
  - Declined with no new evidence: Gemini 4 Carbon as a `new_candidate` (it is the Google home
    flagship, and only routed entries count), Pixtral Large 2502, GPT-6.2 Astra Pro, Nemotron
    3.5 Super VL and GLM-5.3 FlashX Legal. MiniMax M3.1 Flash is already in its home block; as a
    routed sibling it is under Watch.
  - Watch:
    - Gemini 4 Hydrogen: 48–111B a day from 11-22 to 11-28, below 3.8 Flash's 176–263B.
      Re-judge when 3.8 Flash's intro ends on 2026-12-31.
    - Further routed siblings: GLM-5.3 Flash (#4 weekly, #4 today, #3 monthly), GPT-6 Luna (#5,
      #6, #5) and MiniMax M3.1 Flash (#7, #9, #7). None is #1 in any window, and the DeepSeek
      precedent was #1 for three passes.
    - GLM-5.4: unchanged. z.ai's docs list it as "New" and as Z.ai's latest flagship, for Coding
      Plan users only: "The Model API will be made available upon completion of the security
      assessment." It is not on z.ai's pricing page or in OpenRouter's catalog. Once both exist,
      it is the roll candidate for GLM-5.3, home and routed.
    - New labs, on New & Trending only: Upstage Solar Mini 4.5 (#1, 93.4B, new, labelled
      Preview), Xiaomi MiMo-V2.6-Flash-MOPD (#2, 5.01B, new), Upstage Solar Pro 4 Contributor
      (#3, 4.24B, new), inclusionAI LingSante 3.1 Air VL (#4, 2.67B, new) and Thinking Machines
      Inkling 2 Mini (#10, 562B). None is on the weekly, daily or monthly board.
  - No cloaked codename is in the catalog or on the boards read.

  **Still owed:**
  - Tencent Hy4 flash: #2 weekly (30.8T, asterisked), #2 today (2.66T) and #4 monthly (42.4T).
    Tencent is #4 by share of requests (11.7%). Its daily tokens have held at 3.5–5.6T since
    11-23 (4.0T on 11-28). Tencent's own OpenRouter host charges `$0.035/$0.1405` at 50% off,
    Pearl Research `$0.05/$0.20` (new this pass), and Fireworks and DeepInfra `$0.07/$0.281`.
    Tencent's own pages were refused again. The home block, the routed entry, `.env.example`,
    README, FORK.md and the routed-only pin in `TestFirstPartyKeyCoverage` still need a
    dedicated change on a network that reaches Tencent.
  - Gemini 4 Neon, on the trigger above.
  - GLM-5.4, once its API and price are published.
  - Meta's Muse line under the `meta/` prefix (not on the boards read this pass).
  - The Mistral Large 4 thinking flag and the MiniMax adapter.
  - Fable 5.2's preserved-thinking guard, checked with a live key (none was provided).
  - Audit-script gaps, reported only: the live parser still reads only the catalog headline, and
    all seven price findings this pass are artifacts of that.

- **2026-11-28 (branch `claude/jolly-wright-ilzpcx`) — tier 1 for every price. No price edits,
  no roster change, no `config_version` bump. Tencent Hy4 flash, now #2 on OpenRouter's weekly
  board, is still owed to a dedicated change. GLM-5.4 is out on z.ai's Coding Plan but has no
  API yet.** The repository owner asked for this pass in words, five days after the 2026-11-23
  pass and the Fable 5.2 roll that followed it. Nothing in either synced source needed to change.

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter (476 models) and
  reported 14 findings: six price findings and eight `new_candidate` rows. There was no retired
  slug, no promo change and no price in any display name, and the two synced sources agree. The
  ten catalog-less providers were skipped. No Claude is a candidate any more, because the bundled
  `anthropic/claude-fable-5.2` is newer than every Claude in the catalog. All six price findings
  are catalog-headline artifacts; each lab's own endpoint matches the bundle:
  - Kimi K3.1 Pro: `$0.2403/$8.4023` is Relace's fp4 host. Moonshot's own host charges `$2/$10`
    (cache `$0.20`).
  - GLM-5.3: `$0.0699/$1.40` is Wafer's fp4 `/us` host. Z.AI's own host charges `$1.40/$4.40`.
  - Gemini 3.8 Flash: `$0.825/$4.125` is the regional list at 50% off. Every routed Google
    endpoint shows 50% off, so the standard host charges `$0.75/$3.75` against a `$1.50/$7.50`
    list.
  - DeepSeek V4 Pro 0813: `$0.0999/$5.00` is Relace's fp4 host, back as the headline after two
    passes without it. DeepSeek's own host has the off-peak base `$0.66/$1.98` and the weekday
    peak override `$1.32/$3.96`, which the bundle carries.
  - DeepSeek V4.1 Flash 1017: the off-peak base `$0.15/$0.60`. DeepSeek's own host has the peak
    override `$0.30/$1.20`, which the bundle carries.
  - Qwen4 Max: the endpoint running 5% off (see below).

  **What the network reached.**
  - `openrouter.ai`, 200: the catalog; `/endpoints` for all 15 routed slugs, Tencent Hy4 flash
    and Gemini 4 Neon; the model pages of Qwen4 Max, Nemotron 3 Ultra, GPT-6.2 Sol, GPT-6.1 Sol,
    GPT-6.2 Astra, GPT-6 Astra, Gemini 4 Neon and Hy4 flash, with their daily-token data;
    `/rankings`, "Usage data through Nov 27, 2026".
  - `platform.claude.com`, 200: pricing, models overview, deprecations, release notes.
  - `openai.com`, 200: `/api/pricing`, which redirects to `/business/pricing/#api` and carries
    the API price cards in its page data.
  - `developers.openai.com`, 200 on every page tried this time: `/api/docs/pricing`, `/models`,
    `/guides/latest-model` and `/deprecations`. On 2026-11-21 most of them returned a 403.
  - `docs.x.ai`, 200: models, pricing, release notes ("Last updated: November 24, 2026").
  - `cloud.google.com`, 200, redirected to `/model-garden/pricing`. `ai.google.dev` still
    redirects every page to `aistudio.google.com`, which the proxy refused, so Google's home
    block was read off the Cloud page, as on every pass since 2026-11-13.
  - `api-docs.deepseek.com`, 200: pricing and the change log.
  - `platform.kimi.ai`, 200: pricing, in a page script.
  - `www.alibabacloud.com`, 200: Model Studio pricing and models, both "Last Updated: Nov 27,
    2026".
  - `docs.mistral.ai`, 200: the models overview and the Large 4 and Small 4 model pages.
    `mistral.ai/pricing` answered too.
  - `platform.minimax.io`, 200: the pricing overview.
  - `docs.z.ai`, 200: pricing, the GLM-5.4 and GLM-5.3 pages, release notes.
  - Refused by the proxy: `aistudio.google.com`, `generativelanguage.googleapis.com`,
    `www.tencentcloud.com`, `cloud.tencent.com` and `hunyuan.tencent.com`.

  **Prices — tier 1, unchanged on every entry.**
  - Anthropic: Fable 5.2 `$8/$40` (cache `$0.20`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
    (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5
    `$0.10/$0.50` (`$0.01`, prompts up to 100K). No introductory window. All six are Active.
    The earliest possible retirement is still Sonnet 5, not sooner than 2027-06-30, and Fable
    5.2 is not sooner than 2027-11-09. Anthropic deprecated Opus 4.5 on 11-23 (retiring
    2027-01-22), and Sonnet 4.5 retires 11-30; neither is bundled or named in either source.
  - OpenAI, on both the `openai.com` price cards and the developer pricing table: GPT-6.2 Astra
    `$8/$40`, GPT-6.2 Sol `$2/$10`, GPT-6.1 Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`. Terra and
    Luna appear on the deprecations page only as replacements, not as deprecated models.
  - xAI (models page and pricing table): Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50` (prompts under
    200K). Nothing newer than 4.7 is listed. OpenRouter now names the author "SpaceXSI"
    (`SpaceXSI: Grok 4.7`), and xAI's release notes use that name too. The slug, `api.x.ai` and
    `docs.x.ai` are unchanged, so nothing was edited.
  - Google (Cloud page): 3.8 Flash `$1.50/$7.50`, with the introductory `$0.75/$3.75` through
    2026-12-31. 3.5 Flash-Lite `$0.30/$2.50`. 4 Carbon `$4/$20` from 2026-12-01; its `$2/$10`
    promotion ends 2026-11-30 and was never shipped.
  - DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`, both peak rates, still
    serving V4-Pro-0813 and V4.1-Flash-1017.
  - Moonshot: K3.1 Pro `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`).
  - Qwen: Qwen4 Max `$1.50/$4.50`. Qwen3.7 Plus `$0.40/$1.60`; its "20% off for a limited time"
    still has no end date and is still not shipped.
  - Mistral: Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`.
  - MiniMax: M3 `$0.30/$1.20` ("Permanent 50% off", prompts up to 512K), M3.1 Flash
    `$0.15/$0.60` (`$0.015`).
  - z.ai: GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`.

  Routed entries, read off each `/endpoints`:
  - Fable 5.2, Opus 5.5, Grok 4.7, GPT-6.2 Astra, GPT-6.2 Sol, Kimi K3.1 Pro, Mistral Large 4
    and GLM-5.3 match their lab's own OpenRouter endpoint at discount 0. DeepSeek V4 Pro 0813
    and V4.1 Flash 1017 match it too, read with the endpoint's peak-hour overrides.
  - Llama 4 Maverick: `$0.35/$1.00` on Parasail, its only host.
  - Nemotron 3 Ultra: NVIDIA still has no paid host. KT has cut its price to `$0.25/$2.00` (it
    was `$0.50/$2.20`), and the model page's headline now shows KT's figure. DeepInfra fp4 and
    Venice fp8 still charge `$0.50/$2.20`, CoreWeave bf16 `$0.50/$2.15`, and the catalog headline
    is still `$0.50/$2.20`. The bundle keeps `$0.50/$2.20`: it is still the standard rate on most
    hosts and the conservative upper bound. Re-judge if the catalog headline follows KT.
  - MiniMax M3: MiniMax's own host is still absent. Parasail and Venice charge `$0.30/$1.20`,
    which is MiniMax's list.
  - Gemini 3.8 Flash: 50% off on all six Google endpoints, so its `discount:` and inherited
    `until: 2026-12-31` stay.
  - Qwen4 Max: unchanged since the last two passes. `/endpoints` lists only the `alibaba`
    endpoint at `$1.425/$4.275`, discount 0.05. The model page lists that one and
    `alibaba/us-east-1` at `$1.50/$4.50`, discount 0. The two readings still disagree, so the 5%
    is again **not shipped**, and the standard `$1.50/$4.50` stays.

  **Synced, and step 8.**
  - Nothing was edited in `config.example.yaml`, `providers.py`, the sync script or the stale
    fixture, so `config_version` stays where it is.
  - Prose copies read by eye: QUICK START, every `description=`, the sync script's docstring and
    `.env.example` name the current roster. So do README's leading bullet and wizard paragraph
    as they stand in this working tree.
  - Every routed name ends `(OpenRouter) (p)`, no direct name carries `(p)`, and all 42 entries
    carry a `price:` block. The doubling, both routed pairs and the routed-only set
    (`meta-llama` + `nvidia`) hold; `TestFirstPartyKeyCoverage` passed.
  - `sync-api-key-models.py --dry-run` exits 0.
  - `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
    `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py`: 306 passed.
  - The price-snapshot row (`test_run_pricing_snapshot.py`, `test_thread_token_usage.py`,
    `test_run_repository.py`): 138 passed, 7 skipped.
  - The stale fixture yields exactly four findings, one per kind. The price-in-name grep prints
    nothing.

  **Left alone (published, not shipped, or unknown).**
  - Carbon's `$2/$10` promotion (it ends 11-30), Qwen3.7 Plus's 20% off and the routed Qwen4
    Max's 5%.
  - KT's `$0.25/$2.00` on Nemotron 3 Ultra, above.
  - The published cache-read rates the earlier entries listed, kept off as the conservative upper
    bound.
  - OpenAI's rates above 272K tokens and xAI's above 200K.

  **Settings findings, carried and not edited** (each needs a live key): Mistral Large 4's
  reasoning flag; the MiniMax home entries on plain `ChatOpenAI`; vision under-claimed by
  `deepseek-flash` (DeepSeek's page still marks it ✓) and by Qwen3.7 Plus; the adaptive
  Claudes' forced-tool-use and sampling-parameter limits.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Nov 27, 2026", read
  2026-11-28).
  - Weekly board: DeepSeek V4.1 Flash 1017 (83.1T), Tencent Hy4 flash (38.7T), DeepSeek V4.1
    Flash, GLM-5.3 Flash, GPT-6 Luna, Claude Opus 5.5, Kimi K3.1 Pro, MiniMax M3.1 Flash, the
    free Nemotron 3 Ultra and GLM-5.3. The routed V4.1 Flash is #1 in every window again.
  - GPT-6.2 has not left room for a previous-generation slot. GPT-6.1 Sol is #8 by share of
    implementation spend (3.9%), but its daily tokens fell from 491B on 11-17 to 221B on 11-27,
    when GPT-6.2 Sol passed it at 239B. GPT-6.2 Astra did 123B on 11-27 against GPT-6 Astra's
    18B.
  - Declined with no new evidence: Gemini 4 Carbon as a `new_candidate` (it is the Google home
    flagship, and only routed entries count), Pixtral Large 2502, GPT-6.2 Astra Pro, Nemotron
    3.5 Super VL and GLM-5.3 FlashX Legal.
  - Watch:
    - Gemini 4 Neon: daily tokens rose from 130B on 11-19 to 437B on 11-26 and 407B on 11-27.
      It is #6 by share of implementation spend (4.9%) and absent from the weekly top 10.
      `$3/$15` on Google's Cloud page and on OpenRouter's Google endpoints.
    - Gemini 4 Hydrogen: re-judge when 3.8 Flash's intro ends on 2026-12-31.
    - Further routed siblings: GLM-5.3 Flash (#4 weekly, #4 today, #3 monthly), GPT-6 Luna (#5,
      #5, #5) and MiniMax M3.1 Flash (#8, #7, #7). None is #1 in any window, and the DeepSeek
      precedent was #1 for three passes.
    - GLM-5.4: z.ai's docs list it as "New" and as Z.ai's latest flagship, but only for Coding
      Plan users: "The Model API will be made available upon completion of the security
      assessment." It is not on z.ai's pricing page or in OpenRouter's catalog, so there is no
      slug and no price to bundle. Once both exist, it is the roll candidate for GLM-5.3, home
      and routed.
    - New labs: Thinking Machines Inkling 2 Mini (#1 on New & Trending, 552B, new), Upstage
      Solar Mini 4.5 (#2, labelled Preview), Xiaomi MiMo-V2.6-Flash-MOPD (#4).
  - No cloaked codename is in the catalog or on the boards read.

  **Still owed:**
  - Tencent Hy4 flash: #2 weekly (38.7T, asterisked because its BYOK traffic is capped), #2
    today and #4 monthly. Its daily tokens fell from 21–24T on 11-17..11-20 to 3.5–5.6T on
    11-23..11-27. Tencent's own OpenRouter host charges `$0.035/$0.1405` at 50% off; Fireworks
    and DeepInfra charge `$0.07/$0.281`. Tencent serves the model from its own host, so if its
    public API is confirmed on Tencent's own pages, it earns a home block and its own key as
    well as a routed entry (step 3; routed-only is reserved for labs with no such API). That
    touches `.env.example`, README, FORK.md and the routed-only pin in
    `TestFirstPartyKeyCoverage`, and Tencent's pages were refused here. It needs a dedicated
    change on a network that reaches Tencent.
  - GLM-5.4, once its API and price are published.
  - Meta's Muse line under the `meta/` prefix (not on the boards read this pass).
  - The Mistral Large 4 thinking flag and the MiniMax adapter.
  - Fable 5.2's preserved-thinking guard, checked with a live key (none was provided).
  - Audit-script gaps, reported only: the live parser still reads only the catalog headline, and
    all six price findings this pass are artifacts of that.

- **2026-11-23 (branch `claude/sweet-goodall-3ub6ri`) — tier 1 for every price, z.ai's home
  block included. No price edits, no roster change. Claude Fable 5.2 stays deferred. Step 8's
  regression tests were not run, by request.** The repository owner asked for this pass in
  words, two days after the 2026-11-21 pass, and asked for all checks to be skipped. Nothing in
  either synced source changed, so the step 8 suites have nothing new to read; they last ran
  green on 2026-11-21 against the same tree.

  **Machine half.** `python3 scripts/audit_models.py` reached OpenRouter and reported 17
  findings, the same set the 2026-11-21 pass closed on: five price findings and 12
  `new_candidate` rows. There was no retired slug, no promo change and no price in any display
  name, and the two synced sources agree. The ten catalog-less providers were skipped. All five
  price findings are catalog-headline artifacts; each lab's own endpoint matches the bundle:
  - Kimi K3.1 Pro: `$0.2403/$8.4023` is Relace's fp4 host. Moonshot's own host charges `$2/$10`.
  - GLM-5.3: `$0.0699/$1.40` is Wafer's fp4 `/us` host. Z.AI's own host charges `$1.40/$4.40`.
  - Gemini 3.8 Flash: `$0.825/$4.125` is the regional list at 50% off. Every routed Google
    endpoint shows 50% off, so the standard host charges `$0.75/$3.75`.
  - DeepSeek V4.1 Flash: the off-peak base `$0.15/$0.60`. DeepSeek's own host has the weekday
    peak override `$0.30/$1.20`, which the bundle carries.
  - Qwen4 Max: the endpoint running 5% off (see below).

  **What the network reached.** Every host this pass tried answered 200:
  - `openrouter.ai`: the catalog, `/endpoints` for all 15 routed slugs, the Qwen4 Max model page
    and `/rankings` ("Usage data through Nov 22, 2026").
  - `platform.claude.com`: pricing, models overview, deprecations, release notes.
  - `openai.com`: `/api/pricing`, which redirects to `/business/pricing/#api`.
  - `docs.x.ai`, `cloud.google.com` (redirected to `/model-garden/pricing`),
    `api-docs.deepseek.com`, `platform.kimi.ai`.
  - `docs.mistral.ai`: the Large 4 and Small 4 model pages.
  - `www.alibabacloud.com`: Model Studio pricing, "Last Updated: Nov 21, 2026".
  - `platform.minimax.io` and `docs.z.ai`. z.ai's docs returned 403 on the last pass, so its
    home block is back at tier 1.

  **Prices — tier 1, unchanged on every entry.**
  - Anthropic: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
    (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5
    `$0.10/$0.50` (`$0.01`, prompts up to 100K). No introductory window. All six are Active, and
    the earliest possible retirement is still Sonnet 5, not sooner than 2027-06-30.
  - OpenAI (its API price cards): GPT-6.2 Astra `$8/$40`, GPT-6.2 Sol `$2/$10`, GPT-6.1 Terra
    `$1/$5`, GPT-6 Luna `$0.10/$0.50`.
  - xAI (the models page's own price fields): Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50`. Nothing
    newer than 4.7 is listed.
  - Google (Cloud page): 3.8 Flash `$1.50/$7.50`, with the introductory `$0.75/$3.75` through
    2026-12-31. 3.5 Flash-Lite `$0.30/$2.50`. 4 Carbon `$4/$20` from 2026-12-01; its `$2/$10`
    promotion to 2026-11-30 is still not shipped.
  - DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`, both peak rates, still
    serving V4-Pro-0813 and V4.1-Flash-1017.
  - Moonshot: K3.1 Pro `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`).
  - Qwen: Qwen4 Max `$1.50/$4.50`. Qwen3.7 Plus `$0.40/$1.60`; its limited-time 20% off is still
    not shipped.
  - Mistral: Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`.
  - MiniMax: M3 `$0.30/$1.20` ("Permanent 50% off", prompts up to 512K), M3.1 Flash
    `$0.15/$0.60` (`$0.015`).
  - z.ai: GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`.

  Routed entries, read off each `/endpoints`:
  - Fable 5.1, Opus 5.5, Grok 4.7, GPT-6.2 Astra, GPT-6.2 Sol, Kimi K3.1 Pro, Mistral Large 4
    and GLM-5.3 match their lab's own OpenRouter endpoint at discount 0. DeepSeek V4 Pro 0813
    and V4.1 Flash 1017 match it too, read with the endpoint's peak-hour overrides.
  - Llama 4 Maverick: `$0.35/$1.00` on Parasail, its only host.
  - Nemotron 3 Ultra: `$0.50/$2.20` on KT and DeepInfra. NVIDIA has no host.
  - MiniMax M3: MiniMax's own host is still absent. Parasail and Venice give `$0.30/$1.20`,
    which is MiniMax's list.
  - Gemini 3.8 Flash: 50% off on all six Google endpoints, so its `discount:` and inherited
    `until: 2026-12-31` stay.
  - Qwen4 Max: `/endpoints` now lists only the Alibaba endpoint at `$1.425/$4.275`, discount
    0.05. The model page still lists two Alibaba endpoints, that one and one at `$1.50/$4.50`,
    discount 0. The two readings still disagree, so the 5% is again **not shipped**, and the
    standard `$1.50/$4.50` stays.

  **Synced, and step 8.** Nothing was edited in `config.example.yaml`, `providers.py`, the stale
  fixture or any prose copy, so QUICK START, every `description=`, the sync script's docstring,
  `.env.example` and the README bullet are as the 2026-11-21 pass left them. Step 8
  (`sync-api-key-models.py --dry-run` and the regression suites) **did not run**: the owner asked
  to skip all checks.

  **Left alone (published, not shipped, or unknown).**
  - Carbon's `$2/$10` promotion, Qwen3.7 Plus's 20% off and the routed Qwen4 Max's 5%.
  - The published cache-read rates the earlier entries listed, kept off as the conservative upper
    bound.
  - OpenAI's rates above 272K tokens and xAI's above 200K.

  **Settings findings, carried and not edited** (each needs a live key): Mistral Large 4's
  reasoning flag; the MiniMax home entries on plain `ChatOpenAI`; vision under-claimed by
  `deepseek-flash` (DeepSeek's page still marks it ✓) and by Qwen3.7 Plus; the adaptive
  Claudes' forced-tool-use and sampling-parameter limits.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Nov 22, 2026", read
  2026-11-23).
  - Claude Fable 5.2 stays deferred. Anthropic's release notes have no entry after 2026-11-17,
    the prefix check still applies to every account, and the repository still has no
    `block_binding`/`drop_block` handling. It is #1 on the intelligence board and #7 by share of
    implementation spend, which does not change the blocker.
  - Declined again, with no new evidence: Gemini 4 Carbon as a `new_candidate`, Pixtral Large
    2502, GPT-6.2 Astra Pro, the routed Haiku 5.5 and Sonnet 5.5, Nemotron 3.5 Super VL and
    GLM-5.3 FlashX Legal.
  - Watch:
    - Gemini 4 Neon: #4 on New & Trending, 505B (281B last pass).
    - Gemini 4 Hydrogen: re-judge when 3.8 Flash's intro ends.
    - Further routed siblings: GLM-5.3 Flash (#3 weekly, #4 today, #3 monthly), GPT-6 Luna (#5,
      #5, #4) and MiniMax M3.1 Flash (#7 weekly, +461%). Neither of the first two is #1 in any
      window, and the DeepSeek precedent was #1 for three passes.
    - New labs: Xiaomi MiMo-V2.6-Flash (#10 weekly, +381%), StepFun Step 5 Preview (#6 on New &
      Trending, still a preview id), Upstage Solar Mini 4 (#7), Thinking Machines Inkling 2 Mini
      (#5) and Baidu ERNIE-5.5-Flash-Preview (#8 today, a free preview).
  - No cloaked codename is on the boards read.

  **Still owed:**
  - Claude Fable 5.2 and the thinking-history fix.
  - Tencent Hy4 flash: #4 weekly (10.2T, new) and #1 on New & Trending. It needs its own change
    and Tencent's own page.
  - Meta's Muse line under the `meta/` prefix: Muse Spark 1.3 Contributor is #9 today (463B).
  - The Mistral Large 4 thinking flag and the MiniMax adapter.
  - Audit-script gaps, reported only: the live parser still reads only the catalog headline, and
    all five price findings this pass are artifacts of that.

  **Fable 5.2 roll and the thinking guard applied** (same day, branch
  `claude/sweet-goodall-3ub6ri`, approved by the owner). This clears the first "Still owed" item.
  - The blocker, re-read on Anthropic's preserved-thinking, prefix-check, what's-new and
    migration pages: a request that sends back a thinking block whose earlier content
    (`system`, `tools`, any earlier message) changed fails the prefix check. Fable 5.2 answers
    with a 400, and Fable 5.1 does so by default on accounts created from 2026-08-31. Leaving
    blocks out never errors, but the blocks that are sent must be one unbroken run.
  - The fix, `models/preserved_thinking.py`: each answer records a fingerprint of the request that
    produced it, thinking left out. A later request keeps the newest unbroken run of turns whose
    fingerprint still matches and leaves out the rest. A request still refused is retried once
    with `drop_block`. `create_chat_model` builds it for `langchain_anthropic:ChatAnthropic`, and
    `ClaudeChatModel` inherits it. The OpenRouter route needed nothing: `ChatOpenAI` never sends
    the thinking back.
  - Rolled in both synced sources: `claude-fable-5-2` `$8/$40` (cache `$0.20`) and
    `anthropic/claude-fable-5.2` `$8/$40`, settings copied from Fable 5.1, which Anthropic's
    migration guide calls drop-in apart from the prefix check. The routed pair is now `$8/$40`
    beside Opus 5.5's `$4/$20`, 2x apart, so the pair rule holds. Prose: QUICK START, both block
    comments, the wizard's comments and `description=` strings, the sync script's docstring,
    README's leading bullet and wizard paragraph (which still named GPT-6 Astra and GPT-6.1 Sol;
    fixed), FORK.md, `CHANGELOG.md`. The stale fixture's routed Fable entry moved with it.
  - Not verified with a live key: the owner did not provide one. The guard is tested offline
    against the request bodies it sends.

- **2026-11-21 (branch `worktree-agent-a1059069ff81fb4fa`) — tier 1 for every price with two
  exceptions. OpenAI's home GPT-6 Astra and GPT-6.1 Sol are corroborated, because they have left
  OpenAI's price cards. z.ai's home block is tier 3, because its docs answered with a 403.
  Google's home block was read off Google's Cloud pricing page again. One price edit: the routed Qwen4 Max goes from `$1.425/$4.275` up to its
  `$1.50/$4.50` list. One roster change, applied in a follow-up commit the same day: GPT-6.2
  Astra and Sol, read at tier 1, replace GPT-6 Astra and GPT-6.1 Sol in both blocks, after the
  harness's GPT-6 parameter filter, which matches exact ids, was extended to them. Claude Fable
  5.2 stays deferred.** The repository owner asked for this pass in words, five days after
  the 2026-11-16 pass. Each lab group was researched against its own pages. Every source behind
  an edit or a deferral was then fetched again and read a second time, looking for reasons it
  might be wrong, before anything was decided. Only changes that held up on the second read
  were applied.

  **Machine half.** `uv run --no-sync python ../scripts/audit_models.py` reached OpenRouter (476
  models). Before the edit it reported 18 findings: four list-price moves and 14 `new_candidate`
  rows. There was no retired slug, no promo change and no price in any display name, and the two
  synced sources agree. The ten catalog-less providers were skipped. All four price moves are
  catalog-headline artifacts:
  - Kimi K3.1 Pro: `$0.253/$8.80` is Wafer's mxfp4 `/us` host. Moonshot's own host charges `$2/$10`.
  - GLM-5.3: the headline is Wafer's fp4 `/us` host. Z.AI's own host charges `$1.40/$4.40`.
  - Gemini 3.8 Flash: `$0.825/$4.125` is the `google-vertex/us` regional list at 50% off.
  - DeepSeek V4.1 Flash: the standing off-peak base `$0.15/$0.60`. DeepSeek's own host has a
    weekday peak override of `$0.30/$1.20`.

  DeepSeek V4 Pro 0813 and Nemotron 3 Ultra no longer raise a finding, because their headlines
  now equal the bundle. After the edit there are 19 findings: the same four, a new standing one
  on Qwen4 Max (its headline is the endpoint running 5% off, see below), and the 14 candidates.
  The stale fixture yields exactly four findings, one per kind.

  **What the network reached.** These answered 200:
  - `openrouter.ai`: the catalog; `/endpoints` for all 15 routed slugs and 16 candidates; model
    pages with their pricing history and daily-token data; `/rankings`, "Usage data through Nov
    20, 2026".
  - `platform.claude.com`: pricing, models overview, deprecations, release notes.
  - `openai.com`: `/api/pricing`, which redirects to `/business/pricing/#api` and carries
    OpenAI's API price cards; the "Introducing GPT-6.2 Astra and Sol" post.
  - `docs.x.ai`: models, pricing, release notes.
  - `cloud.google.com`: Vertex pricing, redirected to `/model-garden/pricing`.
  - `api-docs.deepseek.com`.
  - `www.alibabacloud.com`: Model Studio pricing, models and release notes, all "Last Updated:
    Nov 21, 2026".
  - `platform.kimi.ai`: pricing, in a page script.
  - `docs.mistral.ai` and `mistral.ai/pricing`.
  - `platform.minimax.io`.
  - `raw.githubusercontent.com`: LiteLLM's model registry.

  `developers.openai.com` answered only some of the time. Its GPT-6.2 guide
  (`/api/docs/guides/latest-model`) returned 200 once. Its pricing, models, per-model and
  deprecations pages returned the site's own 403, a "Forbidden" body with a Vercel request id.
  `docs.z.ai` returned the same 403 on every try, so z.ai's home block is tier 3 this pass and
  stays as shipped. The proxy refused `docs.anthropic.com`, `platform.openai.com`,
  `help.openai.com`, `ai.google.dev` (which redirects to `aistudio.google.com`),
  `docs.cloud.google.com`, `developers.googleblog.com`, `blog.google`, `platform.moonshot.ai`,
  `z.ai`, `docs.bigmodel.cn` and `open.bigmodel.cn`.

  **Prices — tier 1, unchanged on every entry except one.**
  - Anthropic: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
    (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5
    `$0.10/$0.50` (`$0.01`, prompts up to 100K). No introductory window. All six are Active. The
    earliest possible retirement is still Sonnet 5, not sooner than 2027-06-30.
  - OpenAI (its API price cards): GPT-6.1 Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`.
  - OpenAI's GPT-6 Astra `$10/$50` and GPT-6.1 Sol `$2/$10` have left those cards, which GPT-6.2
    now leads. Their routed copies are tier 1: OpenRouter's OpenAI endpoints still charge exactly
    that. Their home copies are **corroborated**: the same OpenRouter endpoints and LiteLLM's
    registry agree. Re-check them if they are still bundled next pass.
  - xAI: Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50` (prompts under 200K).
  - Google (Cloud page): 3.8 Flash `$1.50/$7.50`, with the introductory `$0.75/$3.75` through
    2026-12-31. 3.5 Flash-Lite `$0.30/$2.50`. 4 Carbon `$4/$20` from 2026-12-01; its `$2/$10`
    promotion to 2026-11-30 is still not shipped.
  - DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`, both peak rates, still
    serving V4-Pro-0813 and V4.1-Flash-1017.
  - Moonshot: K3.1 Pro `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`).
  - Qwen: home Qwen4 Max `$1.50/$4.50`. Qwen3.7 Plus `$0.40/$1.60`; its limited-time 20% off is
    still not shipped.
  - Mistral: Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`.
  - MiniMax: M3 `$0.30/$1.20` ("Permanent 50% off", prompts up to 512K), M3.1 Flash
    `$0.15/$0.60` (`$0.015`).

  Routed entries:
  - Fable 5.1, Opus 5.5, Grok 4.7, GPT-6 Astra, GPT-6.1 Sol, Kimi K3.1 Pro, Mistral Large 4 and
    GLM-5.3 match their lab's own OpenRouter endpoint. DeepSeek V4 Pro 0813 and V4.1 Flash 1017
    match it too, read with the endpoint's peak-hour overrides.
  - Llama 4 Maverick: `$0.35/$1.00` on Parasail, its only host.
  - Nemotron 3 Ultra: `$0.50/$2.20` on KT and DeepInfra. NVIDIA has no host.
  - MiniMax M3: MiniMax's own host has **left OpenRouter** for both MiniMax models. The page
    headline, Parasail and Venice give `$0.30/$1.20`, which is MiniMax's list.
  - Gemini 3.8 Flash: still 50% off on all six Google endpoints, so its `discount:` and inherited
    `until: 2026-12-31` stay.

  **Price edit — the routed Qwen4 Max, `$1.425/$4.275` to `$1.50/$4.50`, tier 1.** The last
  entry asked for this figure to be re-read. OpenRouter's model page, fetched twice, now lists
  two Alibaba endpoints:
  - Endpoint (2) charges `$1.425/$4.275` at discount 0.05 and shows the badge "5% off $1.50".
    Its pricing history: `$1.50` when it was listed on 11-16, `$1.425` from 11-16 18:30 UTC,
    back to `$1.50`, then `$1.425` with the discount flagged from 11-17 21:58 UTC.
  - Endpoint (1) was added 2026-11-20 22:24 UTC, the day Alibaba lists Qwen4 Max in Virginia. It
    charges `$1.50/$4.50` at discount 0 and is carrying traffic.

  So the shipped figure was a discounted rate sitting in the `price:` slot. The standard rate is
  `$1.50/$4.50`, which is also Alibaba's own list. The 5% is **not shipped**. The model page
  shows it on only one endpoint of two, while `/endpoints` still lists only the discounted
  endpoint. Those two readings disagree, so the stop rule applies. Expect a standing
  `price_changed` finding while the 5% runs, because the catalog headline is the discounted
  endpoint. The stale fixture's Qwen4 Max entry moved to `$1.50/$4.50` and keeps its deliberate
  promo.

  **GPT-6.2 Astra and Sol (2026-11-17) — read at tier 1, deferred to a dedicated change.**
  - Prices: OpenAI's API price cards now lead with GPT-6.2 Astra `$8/$40` (cached `$0.40`) and
    GPT-6.2 Sol `$2/$10` (`$0.10`), followed by Terra and Luna. The launch post says both are in
    the API. Astra is 20% cheaper than GPT-6 Astra, and Sol keeps 6.1 Sol's rates.
  - OpenAI's GPT-6.2 guide gives the ids `gpt-6.2-astra` and `gpt-6.2-sol`. It also says:
    - tool calling needs the Responses API;
    - omit `temperature`, `top_p` and `top_logprobs`;
    - use `low` instead of `none` or `minimal`;
    - Flex processing is not supported;
    - prefix edits drop reasoning items, which costs quality and cache hits but is not an error;
    - top-level `instructions` are now appended after the input.
  - OpenRouter: `openai/gpt-6.2-astra` and `openai/gpt-6.2-sol`. The OpenAI host charges `$8/$40`
    and `$2/$10` at discount 0, and its `provider_model_id` is the bare id. LiteLLM's registry
    agrees on the ids, the prices and the capabilities.
  - Usage: #2 (Sol) and #5 (Astra) on New & Trending. Daily tokens on 11-18..11-20 were 6.2 Sol
    115–159B against 6.1 Sol 332–400B (down from about 650B before the release), and 6.2 Astra
    28–38B against 6 Astra 38–67B (down from 81B). The predecessors are falling, so they have
    not earned a previous-generation slot, and the default roll applies, as on 2026-09-30.
  - The Pro variants (`-pro`, `reasoning.mode: pro`) are declined, as before.

  **Why the roll was deferred:** `models/factory.py` strips `temperature`, `top_p` and
  `top_logprobs` only for ids in `OPENAI_GPT6_MODELS` (`config/managed_model_providers.py`), on
  the official endpoint with `use_responses_api`. That set holds the five GPT-6/6.1 ids. Rolling
  the home entries to `gpt-6.2-*` would drop that filter. A custom agent's `temperature` would
  then reach a model that OpenAI's guide says must not receive it, which is a request-time
  failure the current entries do not have. The same set drives the Settings OpenAI preset
  (Responses routing, required thinking), so a GPT-6.2 model added there today also falls
  outside it.

  **Recipe for the dedicated change:**
  1. Add both ids to `OPENAI_GPT6_MODELS` and to its `required` set. Update
     `test_managed_openai_gpt6.py`'s `MODELS`/`REQUIRED` and the three docs that list the preset's
     ids (`backend/docs/CONFIGURATION.md`, `README.md`, `docs/guide/configuration.md`).
  2. Roll both blocks with the figures above: `gpt-6.2-astra` `$8/$40`, `gpt-6.2-sol` `$2/$10`,
     `openai/gpt-6.2-astra`, `openai/gpt-6.2-sol`, with the same settings as their predecessors.
  3. Move the paired-lab pins and the stale fixture's price drift to `openai/gpt-6.2-sol`.

  After the roll the pair is Astra `$8/$40` beside Sol `$2/$10`, 4x apart, so the pair rule
  still holds.

  **Synced, and step 8.**
  - Edited: `config.example.yaml` (the routed Qwen4 Max price and its comment),
    `scripts/wizard/providers.py` (`MODEL_PRICES` and its comment) and the stale fixture.
  - No roster change, so QUICK START, every `description=`, the sync script's docstring,
    `.env.example` and the README bullet were read by eye and still match.
  - The doubling holds: all nine home flagships are doubled, both paired labs route both halves,
    and routed-only is exactly `meta-llama` + `nvidia`.
  - Every routed name ends `(OpenRouter) (p)` and no direct name carries `(p)`.
  - All 42 entries carry a `price:` block.
  - `sync-api-key-models.py --dry-run` exits 0. On a copy of the example with an
    `OPENROUTER_API_KEY`, it enables the OpenRouter block at the new price.
  - `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
    `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py`: 306 passed.
  - The price-snapshot row (`test_run_pricing_snapshot.py`, `test_thread_token_usage.py`,
    `test_run_repository.py`): 138 passed, 7 skipped.
  - The price-in-name grep prints nothing.

  **Left alone (published, not shipped, or unknown).**
  - Carbon's `$2/$10` promotion, Qwen3.7 Plus's 20% off and the routed Qwen4 Max's 5%.
  - The same published cache-read rates the last entry listed, kept off as the conservative
    upper bound. GPT-6.2's cache reads would join that list.
  - OpenAI's rates above 272K tokens.
  - z.ai's home GLM-5.3 `$1.40/$4.40` and GLM-5.3 Flash `$0.15/$0.50`, which are tier 3 this pass.

  **Settings findings, carried and not edited** (each needs a live key):
  - Mistral Large 4's reasoning flag.
  - The MiniMax home entries on plain `ChatOpenAI` rather than `PatchedChatMiniMax`.
  - Vision under-claimed by `deepseek-flash` and by Qwen3.7 Plus, which Alibaba now lists under
    visual understanding.
  - The adaptive Claudes' forced-tool-use and sampling-parameter limits.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Nov 20, 2026", read
  2026-11-21).
  - Claude Fable 5.2 stays deferred. Its prefix check is unchanged on Anthropic's release notes,
    and the repository has no `block_binding`/`drop_block` handling yet.
  - Declined:
    - Gemini 4 Carbon as a `new_candidate`: it is already the Google home flagship, and only
      routed entries count toward the finding.
    - Pixtral Large 2502: a February-2025 model listed on 11-20, while Mistral's docs give
      Pixtral Large dates of 2026-02-27 and 2026-05-31.
    - With no new evidence: the routed Haiku 5.5 and Sonnet 5.5, Nemotron 3.5 Super VL, and
      GLM-5.3 Prime and FlashX Legal.
  - Watch:
    - **Gemini 4 Neon** (2026-11-18, `$3/$15` on Google's Cloud page, "fast, mid-priced ...
      coding and agentic"). It is #4 on New & Trending (281B). Its #3 place on the intelligence
      board does not count.
    - Gemini 4 Hydrogen: re-judge when 3.8 Flash's intro ends.
    - Further routed siblings: GLM-5.3 Flash (#3 weekly, today and monthly), GPT-6 Luna (#4 in all
      three) and MiniMax M3.1 Flash (#7 weekly, +404%). The first two are now top-4 in every
      window, but the DeepSeek precedent was #1 for three passes.
    - New labs: StepFun Step 5 Preview (#6 weekly, still a preview id), Xiaomi MiMo-V2.6-Flash (#8
      weekly), Upstage Solar Mini 4 (#9 on New & Trending), Tencent Hy4 flash (#3 on New &
      Trending) and Thinking Machines Inkling 2 Mini (listed today).
  - No cloaked codename is on the boards.

  **Still owed:**
  - The GPT-6.2 roll and the preset-id extension it needs, as one change, per the recipe above.
  - Claude Fable 5.2 and the thinking-history fix.
  - Tencent Hy4: #6 today (821B). It needs its own change and Tencent's own page.
  - Meta's Muse line under the `meta/` prefix.
  - The Mistral Large 4 thinking flag and the MiniMax adapter.
  - Audit-script gaps, reported only. The live parser still reads only the catalog headline, and
    five of five price findings this pass are artifacts of that. Reading each lab's own endpoint,
    with its overrides and its `discount`, would end them.

  **GPT-6.2 roll applied** (same day, branch `claude/blissful-franklin-4qdr5u`). This is the
  recipe above, done as one change, and it clears the first "Still owed" item.
  - Preset: `gpt-6.2-astra` and `gpt-6.2-sol` joined `OPENAI_GPT6_MODELS` and its `required`
    set, so they get the Responses route, required thinking with default effort `medium`, and
    the factory's `temperature`/`top_p`/`top_logprobs` strip. The five GPT-6/6.1 ids stay,
    because existing configs still use them. `test_managed_openai_gpt6.py`'s `MODELS`/`REQUIRED`
    and the three docs that list the preset's ids follow. `TestBundledGpt6Routing` now also
    fails when a direct gpt-6 entry's id is outside that set, which is the gap that forced the
    deferral.
  - Both synced sources: the `config.example.yaml` marker blocks, and `providers.py`'s
    `MODEL_PRICES`, `HOME_API_BUNDLES`, `OPENROUTER_BUNDLE_MODELS` and both `description=`
    strings. Home `GPT-6.2 Astra (OpenAI)` `$8/$40` and `GPT-6.2 Sol (OpenAI)` `$2/$10`; routed
    `GPT-6.2 Astra (OpenRouter) (p)` and `GPT-6.2 Sol (OpenRouter) (p)` at the same prices. Every
    setting is copied from the predecessor, and no `cache_hit` is shipped. The catalog showed the
    same prices at roll time. The corroborated home GPT-6 Astra and GPT-6.1 Sol left with the
    roll, so there is nothing of theirs to re-check next pass.
  - Prose read and updated by eye: QUICK START, the OpenRouter and OpenAI block comments, the
    sync script's docstring (its `PROVIDERS` pair names no model), `.env.example`'s OpenAI line,
    README's leading bullet and wizard paragraph, FORK.md's roster mentions and §2 table, and
    `CHANGELOG.md`. The pair is now `$8/$40` beside `$2/$10`, 4x apart, so the pair rule holds.
  - Pins moved to GPT-6.2: `PAIRED_ROUTED_LABS`, the wizard's routed-pair and doubling lists,
    the sync tests' expected ids, and the stale fixture. The fixture carries GPT-6.2 Astra at
    `$8/$40` and its price drift on `openai/gpt-6.2-sol` (input 2.5).
  - Gates: `sync-api-key-models.py --dry-run` exits 0, and on a copy with both keys it enables
    the four GPT-6.2 entries at the new prices. The 11-file test gate, from
    `test_managed_openai_gpt6.py` to `test_model_factory.py`: 782 passed, 7 skipped. The
    managed-preset and catalog suites: 403 passed, 5 skipped. The live audit went from 19
    findings to 17: the same five price artifacts, and 12 candidates instead of 14, because the
    two rolled slugs and `gpt-6.2-sol-pro` no longer raise one. `gpt-6.2-astra-pro` still does,
    and the Pro variants stay declined. The stale fixture yields exactly four findings, one per
    kind. The price-in-name grep prints nothing. `make check-agent-guidance`: 0 errors and one
    warning, README over its soft size limit, which it already was before this change.

- **2026-11-16 (branch `claude/conversation-folder-management-ojsvgk`) — tier 1 for every price
  shipped, Google's home block again read off Google's Cloud pricing page. No price edits on any
  entry that stayed. Three roster changes: Gemini 4 Carbon replaces Argon in the Google home
  block, Qwen4 Max replaces Qwen3.8 Max (home and routed), and DeepSeek V4.1 Flash joins the
  OpenRouter block as an acclaimed smaller sibling (41 → 42 priced models). Claude Fable 5.2
  stays deferred.** Requested in words, with the conversation-folder change, three days after the
  2026-11-13 pass. Each lab group was researched and then checked by a second, adversarial read
  of every cited source; only changes that read confirmed were applied.

  **Machine half.** `uv run --no-sync python ../scripts/audit_models.py` reached OpenRouter (469
  models): 24 findings before the edits — five list-price moves, 19 `new_candidate` rows, no
  retired slug, no promo change, no price in any display name, the two synced sources agree; ten
  catalog-less providers skipped. All five price moves are catalog-headline artifacts, as on
  2026-11-13: Kimi K3.1 Pro (`$0.2403/$8.4023`, Relace fp4 — new this pass), DeepSeek V4 Pro 0813
  (Wafer mxfp4), GLM-5.3 (Wafer fp4 `/us`), Gemini 3.8 Flash (`google-vertex/us`, 50% off a
  regional list) and Nemotron 3 Ultra (Baseten fp4 `/us`; no NVIDIA host, the standard KT and
  DeepInfra hosts charge `$0.50/$2.20`). Each lab's own endpoint on `/endpoints` matches the
  bundle. After the edits: 21 findings — six headline artifacts (the five above plus the new
  routed V4.1 Flash, whose headline is DeepSeek's off-peak base, see below) and 15 `new_candidate`
  rows. The step-3 doubling holds (all nine home flagships doubled, both paired labs route both
  halves, routed-only is exactly `meta-llama` + `nvidia`, no lone-flagship home block).

  **What the network reached.** 200 from `openrouter.ai` (catalog, `/endpoints` for every routed
  slug and 17 candidates, model pages with their embedded daily-token charts, `/rankings` "Usage
  data through Nov 15, 2026", `/models?order=newest`), `platform.claude.com` (pricing, models
  overview, deprecations, per-model pages, the Fable 5.2 pages, preserved-thinking and its
  prefix-check pages), `claude.com/pricing` (via `www.anthropic.com/pricing`),
  `developers.openai.com` (pricing, models, deprecations), `docs.x.ai`, `cloud.google.com`
  (Vertex pricing, redirected to `/model-garden/pricing`), `api-docs.deepseek.com`,
  `www.alibabacloud.com` (Model Studio models, pricing, the `qwen4-max` page and release notes,
  all "Last Updated: Nov 16, 2026"), `platform.kimi.ai` (pricing in a page script, changelog),
  `docs.mistral.ai` (`mistral.ai/pricing` loads its table by script), `platform.minimax.io`,
  `docs.z.ai` and `raw.githubusercontent.com` (LiteLLM's model registry, for one slug).
  Refused by the proxy: `docs.anthropic.com`, `platform.openai.com`, `ai.google.dev` (301 to
  `aistudio.google.com`, refused), `docs.cloud.google.com`, `blog.google`, `deepmind.google`,
  `developers.googleblog.com`, `x.ai`, `platform.moonshot.ai`, `www.deepseek.com`, `qwen.ai`,
  `help.aliyun.com`, `qwenlm.github.io`, `moonshotai.github.io`, `dev.meta.ai`, `api.meta.ai`,
  `llama.developer.meta.com` and `ai.meta.com`. `openai.com/api/pricing` answered with its own
  403 bot block, `generativelanguage.googleapis.com` with Google's 403 (needs a key), and
  `www.llmreference.com`, `evolink.ai` and `www.layer3labs.io` did not resolve. WebSearch was
  used for pointers only; no figure was taken from it.

  **Prices — tier 1, unchanged on every entry that stayed.** Anthropic: Fable 5.1 `$10/$50`
  (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10`
  (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`), Haiku 5.5 `$0.10/$0.50` (`$0.01`, prompts up to 100K).
  OpenAI: GPT-6 Astra `$10/$50`, GPT-6.1 Sol `$2/$10`, GPT-6.1 Terra `$1/$5`, GPT-6 Luna
  `$0.10/$0.50`. xAI: Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50`. Google (Cloud page; OpenRouter's
  AI Studio host agrees): 3.8 Flash `$1.50/$7.50` with the intro `$0.75/$3.75` to 2026-12-31,
  3.5 Flash-Lite `$0.30/$2.50`. DeepSeek: V4 Pro `$1.32/$3.96` and `deepseek-flash` `$0.30/$1.20`
  (peak; off-peak half), still serving V4-Pro-0813 and V4.1-Flash-1017. Moonshot: K3.1 Pro
  `$2/$10` (`$0.20`), K3 `$3/$15` (`$0.30`). Qwen3.7 Plus `$0.40/$1.60` (its limited-time 20% off
  is still not shipped). Mistral Large 4 `$0.70/$2.10` (`$0.07`), Small 4 `$0.15/$0.60`. MiniMax
  M3 `$0.30/$1.20` (still "permanent 50% off"), M3.1 Flash `$0.15/$0.60` (`$0.015`). GLM-5.3
  `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`. All fourteen routed entries that stayed match
  their lab's own OpenRouter endpoint; the only all-endpoint discount is still Gemini 3.8 Flash
  (50% off on all seven Google endpoints, discount history from 2026-09-02, no end date stated,
  so the inherited `until: 2026-12-31` stands). Service tiers (OpenAI flex/fast, `anthropic/fast`,
  the 1.1x regional endpoints) report discount 0 and are not promotions.

  **Roster changes, each with its source.**
  - **Gemini 4 Carbon replaces Gemini 4 Argon in the Google home block** — the trigger the
    2026-11-13 entry set ("once its usage passes Argon's"). OpenRouter's daily-token charts:
    Carbon 146.0B vs Argon 90.9B on 11-14 and 162.6B vs 96.5B on 11-15, and 334.0B vs ~94B on
    the partial 11-16; Carbon #41 and Argon #45 by requests on `/rankings`, Carbon #4 on New &
    Trending (663B). 11-14 and 11-15 were a weekend, when Argon dips, but the Monday partial
    still shows Carbon ahead and Argon down from ~140B to ~93B a day. Google has named no
    successor on any reachable page. Price tier 1: the Cloud page lists "Gemini 4 Carbon
    (Starting December 1, 2026)" at `$4/$20` global, and OpenRouter's AI Studio host shows
    `$2/$10` at discount 0.5, so list `$4/$20`. The `$2/$10` promotion (to 2026-11-30, "50%
    credits back") is **not shipped**, as with Argon: the Gemini API's own page is refused. Slug
    `gemini-4-carbon`: OpenRouter's `provider_model_id` for the Google AI Studio host, matched by
    LiteLLM's `gemini/gemini-4-carbon`; Google's own model list was unreachable. Settings carry
    over from Argon. Argon takes no second slot (same generation and price; the block stays
    flagship + 2). If a later pass finds Argon back above Carbon on weekdays, it may return
    without re-litigating this.
  - **Qwen4 Max replaces Qwen3.8 Max, home and routed.** New evidence against the 2026-11-13
    watch note: Alibaba's release notes list `qwen4-max` as pay-as-you-go (International) on
    2026-11-16, distinct from the Token-Plan-only `qwen4-max-preview` of 2026-11-11, and the
    recommended-models list now reads `qwen4-max` / `qwen3.7-plus` / `qwen3.8-flash`.
    `qwen3.8-max` is still priced (`$2/$6`) with no deprecation notice, but it shows no acclaim
    signal (in no top-10 board; its only appearance is #8 on the benchmark board, which does not
    count), so the previous-generation slot is not earned and the roll is the default one. Home
    `qwen4-max` `$1.50/$4.50` (Alibaba International, prompts up to 1M, tier 1). Routed
    `qwen/qwen4-max` `$1.425/$4.275` (OpenRouter's single Alibaba endpoint, discount 0, no
    badge, tier 1) — exactly 0.95x Alibaba's list and read on release day, so **re-read it next
    pass**. The doubling is now exact (`qwen/qwen4-max` ↔ `qwen4-max`; no dated slug on
    OpenRouter). Vision on for both (Alibaba's page: text, image and video input; OpenRouter
    lists the same); thinking defaults on. One research group recommended watching instead
    because it had not seen the release note; the check that did confirmed the roll.
  - **DeepSeek V4.1 Flash joins the OpenRouter block** (`deepseek/deepseek-v4.1-flash-1017`) —
    the routed cheap-sibling question owed since 2026-11-10, settled by the acclaim rule: #1 on
    OpenRouter weekly (59.2T), today (7.2T) and this month (201T) for a third pass running.
    DeepSeek's pricing page maps `deepseek-flash` to V4.1-Flash-1017, the snapshot this slug
    names, and lists vision. Price tier 1 on both pages: peak `$0.30/$1.20`, off-peak
    `$0.15/$0.60` (weekdays 01:00-04:00 and 06:00-10:00 UTC are peak); the entry ships the peak
    rate, as V4 Pro does. Expect a **standing `price_changed` finding**: the catalog headline is
    the off-peak base `$0.15/$0.60`. `test_only_meta_and_nvidia_stay_openrouter_only` now
    judges coverage per lab, because the routed snapshot's spelling does not match the home id.

  **Synced in every copy, and step 8.** `config.example.yaml` (entries, QUICK START, block and
  OpenRouter-section comments), `scripts/wizard/providers.py` (bundles, `MODEL_PRICES`,
  `description=`, comments), the sync script's QUICK START docstring, `.env.example`, the
  README's opening bullet, FORK.md (key table, roster prose, the doubling example, the count
  in three places, and the routed-set sentence that still named the Codex double), the bundle
  test pins and the stale fixture (its promo-started drift moved to `qwen/qwen4-max` at the
  configured `$1.425/$4.275`, and a matching V4.1 Flash entry). `sync-api-key-models.py --dry-run`
  exits 0; `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py`: 306 passed; the
  stale fixture yields exactly four findings, one per kind.

  **Left alone (published, not shipped, or unknown).** Carbon's and Argon's `$2/$10` promotion;
  Qwen3.7 Plus's 20% off; published cache-read rates the bundle omits (Qwen4 Max `$0.075` /
  routed `$0.07125`, Grok 4.7 `$0.50`, Grok 4.3 `$0.20`, Gemini 3.8 Flash `$0.15`, Flash-Lite
  `$0.03`, Carbon `$0.20`, DeepSeek V4 Pro `$0.044`, `deepseek-flash` `$0.006`, Mistral Small 4
  `$0.015`, MiniMax M3 `$0.06`, GLM-5.3 `$0.26`, GLM-5.3 Flash `$0.03`), the conservative upper
  bound; OpenAI's over-272K rates for Astra and 6.1 Sol, seen only on OpenRouter.

  **Settings findings, not edited (each needs a live key).** Mistral now documents reasoning for
  Large 4 (always on; effort low, medium or high, default high), so the "lists no reasoning
  control" comment in both sources is stale; the flag waits on a live call, because the native
  API returns thinking as a nested chunk list the frontend reads as a string. The MiniMax home
  entries use plain `ChatOpenAI` where the repo's `PatchedChatMiniMax` strips the user-message
  `name` MiniMax rejects (error 2013) and keeps `reasoning_content`. The Qwen entries and
  `deepseek-flash` under-claim vision. On Anthropic, Fable 5.1, Opus 5.5 and Sonnet 5.5 return
  400 on forced tool use (LangChain's `with_structured_output` default), and API version
  2026-10-21 removes `temperature`/`top_p`/`top_k`, so a per-agent temperature on a bundled
  Claude would 400. GPT-6 Astra and 6.1 Sol accept no `none` effort.

  **Discovery and declines** (OpenRouter rankings, "Usage data through Nov 15, 2026", read
  2026-11-16). Claude Fable 5.2 stays deferred: Anthropic's prefix-check page confirms the
  blocker, and the fix-bound page now says not to leave `drop_block` on to hide a change the code
  keeps making, which weakens the stopgap the last entry named; no fix has landed. Fable 5.1's own
  page now says "Active (legacy)" (it retires no earlier than 2027-09-01), correcting the last
  entry. Declined: Claude Mythos 5.2 (verification-only, as Mythos 5 and 5.1); GPT-6 Cyber, GPT-6
  Rosalind, `gpt-6-astra-law` and `chat-latest`; and, with no new evidence, the routed Haiku 5.5
  and Sonnet 5.5, GPT-6.1 Terra / Terra Pro / Sol Pro, Gemini Omni 1.2 Flash, Nemotron 3.5 Super
  VL, NVIDIA Switchyard, Qwen3.8 Max Prime and Omni Flash, GLM-5.3 Prime / FlashX / FlashX Legal
  and GLM 5.2 (batch). Watch: Gemini 4 Hydrogen (re-judge when 3.8 Flash's intro ends); GLM-5.3
  Flash (#4 weekly), GPT-6 Luna (#5) and MiniMax M3.1 Flash as further routed siblings; Xiaomi
  MiMo-V2.6-Flash, StepFun Step 5 Preview, Thinking Machines Inkling 2 Small and Baidu
  ERNIE-5.5-Flash-Preview. No cloaked codename is on the boards. Nothing new from xAI, Moonshot,
  Mistral, MiniMax or z.ai; MiniMax M2.7 retires 2026-11-18 and is still named by commented
  examples outside the marker blocks.

  **Still owed**: Claude Fable 5.2 and the thinking-history fix (a dedicated change, verified
  with a live key); Tencent Hy4 (#2 weekly, 18.1T; its own change, Tencent's own page); Meta,
  whose current Muse line moved to an OpenRouter `meta/` prefix (Ember ~100B tokens a day, Wonder
  `$4/$20`) while the bundled Llama 4 Maverick does ~1.4B — a dedicated change that also moves the
  routed-only pin, and Meta's own hosts are refused; the Mistral Large 4 thinking flag and the
  MiniMax adapter, both after a live call. Audit-script gaps, reported only: the report footer
  still says to put the price back into the display name; `_suggested_pricing_diff` prints the
  legacy `pricing:` block; `_lab_of` cannot see a lab that renames its prefix (Meta); and the
  headline-only price read produced six artifact findings of six — reading the lab's own
  endpoint and its time-of-day `overrides` would end them.

- **2026-11-13 (branch `claude/bold-hopper-fgx0x5`) — tier 1 for every lab and for OpenRouter's
  pages; Google's home block read off Google's Cloud pricing page. No price edits. Two roster
  changes: GPT-5.3 Codex leaves both blocks (deprecated) and Kimi K3 replaces K2.6 (closed to new
  accounts). Claude Fable 5.2 stays deferred, and its blocker turned out wider.** Requested in
  words with the upstream sync of 42 commits, three days after the 2026-11-10 pass.

  **Machine half.** `uv run --no-sync python ../scripts/audit_models.py` reached OpenRouter: 22
  findings — four list-price moves and 18 `new_candidate` rows, no retired slug, no promo change;
  ten catalog-less providers skipped. All four price moves are headline artifacts, not drift:
  Gemini 3.8 Flash's `$0.825/$4.125` is the `google-vertex/us` endpoint (50% off Google's
  `$1.65/$8.25` regional list), which standard routing does not use — every routed endpoint still
  shows 50% off, `$0.75/$3.75`; DeepSeek V4 Pro (`-0813`) and GLM-5.3 headlines are fp4-class
  third-party hosts while each lab's own host matches the bundle; Nemotron 3 Ultra's `$0.60/$2.40`
  is Baseten (there is no NVIDIA host; the page headline `$0.50/$2.20` matches).

  **What the network reached.** 200 from `openrouter.ai` (catalog, model pages, `/endpoints`,
  `/rankings` and its trending, top-weekly and newest views), `platform.claude.com` (pricing,
  models overview, deprecations, the Fable 5.2 what's-new and migration guide, the
  preserved-thinking and thinking-troubleshooting pages), `developers.openai.com` (pricing,
  models, the GPT-5.3 Codex page, deprecations), `docs.x.ai`, `api-docs.deepseek.com`,
  `docs.mistral.ai` (`mistral.ai/pricing` loads its table by script), `platform.kimi.ai`,
  `alibabacloud.com` (Model Studio), `platform.minimax.io`, `docs.z.ai` and
  `cloud.google.com` (Vertex pricing, after redirects). Refused by the proxy: `ai.google.dev`
  (301, then 403), `developers.googleblog.com`, `blog.google`, `deepmind.google`,
  `platform.openai.com`, `platform.moonshot.ai` and `docs.anthropic.com`.

  **Anthropic — tier 1, unchanged.** Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20`
  (`$0.20`), Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10`
  (`$0.20`), Haiku 5.5 `$0.10/$0.50` (`$0.01`, prompts up to 100K); both routed copies match on
  OpenRouter with no discount. All six are Active — Fable 5.1 is not Legacy, as the last entry
  said, and retires no earlier than 2027-09-01; the earliest retirement in the bundle is Sonnet 5
  on 2027-06-30.

  **Claude Fable 5.2 — deferred again; the blocker is real and wider than the last pass said.**
  Anthropic's docs: Fable 5.2 returns 400 "bound to a different conversation" when anything before
  a returned thinking block has changed, retrying does not clear it, and thinking-troubleshooting
  names client-side compaction that keeps recent turns and their thinking verbatim as a cause. The
  remedy is to strip the kept turns' thinking or to send `drop_block` (beta
  `thinking-binding-controls-2026-08-01`, which the migration guide calls a stopgap). In this
  code, compaction keeps the recent AI messages and langchain-anthropic sends their `thinking` and
  `signature` back; `DurableContextMiddleware` puts `summary_text` at the front of every request
  and that block changes mid-run (a subagent delegation, a `SKILL.md` read, an artifact, a goal);
  and the system-message coalescing moves the midnight date update into `system`. So a Fable 5.2
  run would 400 in the first tool loop that reads a skill, not only after compaction. Smallest
  unblock, untested against the live API: `betas: [thinking-binding-controls-2026-08-01]` plus
  `thinking.block_binding.prefix_mismatch_behavior: drop_block` in both thinking states; the real
  fix is append-only requests. **Already affected:** Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5
  run the same check — a failed one may 400 or silently bill stale reasoning — and the docs no
  longer limit it to newer accounts; Opus 5 and Sonnet 5 do not run it. If rolled: `claude-fable-5-2`
  and `anthropic/claude-fable-5.2`, `$8/$40`, cache `$0.20`, both together.

  **OpenAI, xAI, DeepSeek, Mistral, Moonshot, Qwen, MiniMax, z.ai — tier 1, prices unchanged.**
  GPT-6 Astra `$10/$50`, GPT-6.1 Sol `$2/$10`, GPT-6.1 Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`;
  Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50`; DeepSeek V4 Pro `$1.32/$3.96` and `deepseek-flash`
  `$0.30/$1.20` (peak, serving V4-Pro-0813 and V4.1-Flash-1017); Mistral Large 4 `$0.70/$2.10`,
  Small 4 `$0.15/$0.60`; Kimi K3.1 Pro `$2/$10`; Qwen3.8 Max `$2/$6`, Qwen3.7 Plus `$0.40/$1.60`
  (the alias also carries a limited-time 20% off, not shipped); MiniMax M3 `$0.30/$1.20`
  ("permanent 50% off"), M3.1 Flash `$0.15/$0.60`; GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash
  `$0.15/$0.50`. No new flagship from these labs: nothing of theirs entered OpenRouter's catalog
  after 2026-11-02, and Alibaba's `qwen4-max-preview` exists only on its Token Plan subscription
  (credits, preview) — watch.

  **Google — tier 1 via Google's Cloud pricing page** (the Gemini API page is still refused, and
  OpenRouter's AI Studio host agrees exactly): 3.8 Flash `$1.50/$7.50` with the intro
  `$0.75/$3.75` to 2026-12-31, 3.5 Flash-Lite `$0.30/$2.50`, 4 Argon `$4/$20`. Argon's `$2/$10`
  promotion to 2026-11-30 appears on the Vertex page; it is **not shipped**, because the home
  block bills the Gemini API, whose own page could not be read, and a discount needs the
  provider's own page. Gemini 4 Carbon (2026-11-10, "a frontier Gemini 4 model", `$4/$20`, #5 on
  New & Trending, ~95B tokens a day against Argon's ~143B) and Gemini 4 Hydrogen (2026-11-12, the
  "workhorse", `$1.50/$7.50`, 12.8B tokens on its first day): watch both; Carbon takes Argon's slot
  once its usage passes Argon's or Google names it the successor.

  **Roster changes.**
  - **GPT-5.3 Codex leaves both blocks.** OpenAI deprecated it on 2026-10-01 (shutdown
    2027-04-01) and names `gpt-6-sol` as the replacement, whose successor GPT-6.1 Sol is already
    bundled twice; no GPT-6 Codex exists; and the acclaim that earned it a routed slot is gone —
    #227 on OpenRouter for 2026-11-06..12 (~0.008T tokens) against GPT-6.1 Sol at #9 (4.23T). The
    bundle drops from 43 to 41 priced models. An existing `config.yaml` keeps its entries until
    edited, and they answer until the shutdown.
  - **Kimi K3 replaces K2.6 in the Moonshot block.** K2.6 is closed to accounts registered after
    2026-11-01, with deprecation expected late December 2026, so it already fails for the new
    installs the example reaches. No cheaper K3-family model exists; `kimi-k3` (`$3/$15`, cache
    `$0.30`, configured like K3.1 Pro: always thinks, vision on) is still chosen — #29 on
    OpenRouter (1.13T) — which is the previous-generation rule. The cost: the Moonshot block loses
    its cheap pick; the cost spread holds through the other labs' cheap entries.

  **Synced in every copy, and step 8.** `config.example.yaml` (entries, QUICK START and block
  comments), `scripts/wizard/providers.py` (bundles, `MODEL_PRICES`, `description=`, and the
  Moonshot thinking override, which now covers both always-thinking Kimis), the sync script's
  QUICK START docstring, `.env.example`, FORK.md (roster prose, key table, the 41-model count), the
  bundle tests and the stale fixture (its Codex entry dropped). `sync-api-key-models.py --dry-run`
  exits 0; `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green (306
  passed); the stale fixture still yields exactly four findings, one per kind. The README names
  neither model.

  **Discovery** (OpenRouter rankings, "Usage data through Nov 12, 2026"). DeepSeek V4.1 Flash 1017
  is #1 in every window for a second pass; Tencent Hy4 is #2; Fable 5.2 is #2 on New & Trending;
  the 2026-11-10 declines hold.

  **Still owed**: Claude Fable 5.2, and the thinking-history fix for the bundled adaptive Claudes
  (a dedicated change, verified with a live key); Tencent Hy4 (its own change, Tencent's own page);
  Meta's flagship and API; Gemini 4 Carbon against Argon; the routed cheap-sibling question
  (DeepSeek V4.1 Flash first).

- **2026-11-10 (branch `claude/zealous-shannon-skhckw`) — tier 1 for every lab but Google, and
  for OpenRouter's pages. Three roll-forwards: Mistral Large 4 replaces Large 3 (home and routed)
  and Medium 3.5 leaves, MiniMax M3.1 Flash replaces M2.7, and the routed DeepSeek V4 Pro moves
  to the GA `-0813` slug. Three price edits: MiniMax M3 to `$0.30/$1.20` in both places (its
  routed discount deleted), Llama 4 Maverick to `$0.35/$1.00`, and the routed Gemini 3.8 Flash
  gains a 50% `discount:`. Claude Fable 5.2 deferred.** Requested in words with the upstream sync
  of 127 commits, three days after the 2026-11-07 pass.

  **Machine half.** `uv run --no-sync python ../scripts/audit_models.py` reached OpenRouter
  (469 models): 25 findings — six list-price moves and 19 `new_candidate` rows, no retired slug,
  no promo change; ten catalog-less providers skipped. Of the six price moves two were real drift
  (Llama 4 Maverick, MiniMax M3), one a slug problem (DeepSeek V4 Pro), one a live promotion read
  as a list move (Gemini 3.8 Flash), and two the cheapest third-party host rather than the
  standard rate (GLM-5.3 on Wafer fp4, Nemotron 3 Ultra on Baseten): the live parser reads only
  the catalog headline, and never a discount, so `promo_started`/`promo_ended` cannot fire against
  the live catalog. After the edits the stale fixture still yields exactly four findings, one per
  kind; its promo-ended case moved from MiniMax M3 to the routed Gemini 3.8 Flash, the only
  routed entry that now carries a discount. Step 8: `sync-api-key-models.py --dry-run` exits 0, and
  on a copy of the example with OpenRouter, Mistral and MiniMax keys it enables 19 models
  (15 + 2 + 2) at the new prices; `test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`, `test_model_price_fields.py` and
  `test_pricing.py` are green (306 passed).

  **What the network reached.** 200 from `openrouter.ai` (catalog, per-model pages and
  `/endpoints`, `/rankings`; `/promotions` and `/discounts` are 404 — OpenRouter has no promotions
  page, so discounts were read off each model page's "N% off" badge), `platform.claude.com`,
  `developers.openai.com` (pricing, models, deprecations), `docs.x.ai`, `api-docs.deepseek.com`,
  `mistral.ai` and `docs.mistral.ai`, `platform.kimi.ai`, `alibabacloud.com`, `platform.minimax.io`
  and `docs.z.ai`. Unreachable: `ai.google.dev` 301s to `aistudio.google.com`, which the proxy
  refuses, so the Google home block stays at tier 3.

  **How a routed price was read.** For a model several hosts serve, the standard rate is the lab's
  own endpoint on the OpenRouter page (it equalled the lab's own page every time), not the page
  headline, which is the cheapest host and often an fp4 quantisation. Kimi K3.1 Pro (`$2/$10`) and
  GLM-5.3 (`$1.40/$4.40`) match on that reading; Nemotron 3 Ultra (no NVIDIA host) matches the page
  headline `$0.50/$2.20` while the catalog says Baseten's `$0.60/$2.40` — left alone.

  **Anthropic — tier 1, prices unchanged; Fable 5.2 deferred.** All six bundled figures match the
  pricing page. Claude Fable 5.2 (`claude-fable-5-2`, released 2026-11-09, `$8/$40`, cache `$0.20`;
  OpenRouter's `anthropic/claude-fable-5.2` the same) is Active and Fable 5.1 is now Legacy, so
  "Fable keeps only the latest" would roll it — **deferred: blocked on the harness's keep-tail
  compaction vs Fable 5.2's every-account history check.** DeerFlow's summarization keeps the tail
  (older turns summarized, recent turns replayed with their thinking blocks), and Fable 5.2 applies
  the thinking-block prefix check on every account, so a compacted Fable conversation would 400;
  the fork has no `block_binding`/`drop_block` handling and it cannot be verified without a live
  key. Fable 5.1 is still served. **Follow-up, not a fix:** the same latent issue already exists
  for Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable 5.1 on accounts created on or after 2026-08-31,
  where the check also applies.

  **OpenAI, xAI, DeepSeek, Moonshot, Qwen, z.ai — tier 1, prices unchanged.** First tier-1 read of
  OpenAI's page: GPT-6 Astra `$10/$50`, GPT-6.1 Sol `$2/$10`, GPT-5.3 Codex `$1.75/$14`, GPT-6.1
  Terra `$1/$5`, GPT-6 Luna `$0.10/$0.50`. xAI: Grok 4.7 `$2/$6`, Grok 4.3 `$1.25/$2.50`. DeepSeek:
  V4 Pro `$1.32/$3.96` peak and `deepseek-flash` `$0.30/$1.20` peak — the owed question is closed at
  tier 1: `deepseek-flash` serves DeepSeek-V4.1-Flash-1017 and `deepseek-v4-pro` serves
  V4-Pro-0813. Moonshot: K3.1 Pro `$2/$10` (cache `$0.20`), K2.6 `$0.95/$4`. Qwen (International):
  3.8 Max `$2/$6`, 3.7 Plus `$0.40/$1.60`. z.ai: GLM-5.3 `$1.40/$4.40`, GLM-5.3 Flash `$0.15/$0.50`.

  **Mistral — tier 1; Large 4 rolls.** Owed "at GA": Large 4 went GA on 2026-11-05 (ids
  `mistral-large-4` / `mistral-large-4-0`; the versioned one is bundled), `$0.70/$2.10`, cached
  `$0.07`, on Mistral's model page and on OpenRouter's `mistralai/mistral-large-4-0` (Mistral's own
  host). Mistral deprecated Large 3 and Medium 3.5 on 2026-10-31 (retiring 2027-04-30) naming
  Large 4 the replacement for both, so the home block is now Large 4 + Small 4 (`$0.15/$0.60`,
  matches) and the bundle is 43 priced models. OpenRouter lists `reasoning` for Large 4 but
  Mistral's own feature list names no reasoning control; `supports_thinking` stays off pending a
  live call.

  **MiniMax — tier 1; M3 reprices, M3.1 Flash rolls.** MiniMax's page shows M3 at a "Permanent 50%
  off" — `$0.30/$1.20` up to 512K tokens (`$0.60/$2.40` above) — the Sonnet 5 case, so that is now
  its price in both places, and the routed `$0.24/$0.96` discount is deleted: OpenRouter shows no
  60%-off promotion, only per-host badges, and MiniMax's own host there charges `$0.30/$1.20`. M2.7
  closed to new users on 2026-10-19 and retires 2026-11-18; MiniMax-M3.1-Flash (`$0.15/$0.60`,
  cache `$0.015`, multimodal, same endpoint) replaces it — also #9 on OpenRouter's weekly token
  board.

  **OpenRouter-only changes — tier 1.** Llama 4 Maverick `$0.20/$0.80` → `$0.35/$1.00` (page
  headline, catalog, and Parasail, the only standard-routing host, agree). DeepSeek V4 Pro's routed
  slug `deepseek/deepseek-v4-pro` is the 0423 pre-GA build, hosted only by third parties at prices
  none of which is the shipped `$0.44/$0.87`; it moves to `deepseek/deepseek-v4-pro-0813`, where
  DeepSeek's own host bills `$1.32/$3.96` peak (`$0.66/$1.98` off-peak) — the home block's figure.
  Gemini 3.8 Flash's routed copy gains `discount: $0.75/$3.75` (OpenRouter shows 50% off on every
  endpoint; list `$1.50/$7.50` unchanged). OpenRouter states no end date: the `until: 2026-12-31` is
  inherited from the home entry's Google-announced window, since every OpenRouter host for this
  model is Google's own.

  **Discovery (step 2).** OpenRouter rankings, "usage data through Nov 9, 2026", read 2026-11-10.
  - **Claude Fable 5.2** — new on trending (#3) and #1 on OpenRouter's intelligence-index board;
    deferred as above.
  - **Tencent Hy4** — the owed new-lab test is now met: #1 New & Trending, #3 this week (16T), #2
    today. Not rolled: its only host is Tencent at a 50%-off promo in CNY-converted figures, Tencent's
    own pricing page was not reachable for the home-block question, and a third routed-only lab is a
    deliberate change to a pinned rule. Owed to a dedicated change.
  - **Meta** — Muse Wonder (`$4/$20`) and Muse Ember (`$0.10/$0.50`, #4 trending) are served by a
    first-party "Meta" host on OpenRouter; Llama 4 Maverick is 19 months old with one standard host.
    Whether Meta now has a consumer API (and a home block) needs Meta's own docs. Owed.
  - **Gemini 4 Carbon** (2026-11-10) — released the day of this pass, no usage history, Google's page
    unreachable (OpenRouter: `$4/$20` list at 50% off). Watch; it may take the Pro slot from Argon.
  - **GPT-5.3 Codex** — OpenAI deprecated it on 2026-10-01 (shutdown 2027-04-01, replacement
    `gpt-6-sol`). Owed: remove it from both blocks before 2027-04-01, in its own change.
  - **Kimi K2.6** — closed to new Moonshot accounts since 2026-10-31; the K2 series retires by the
    end of December 2026, and no cheaper K3 sibling exists (`kimi-k3` `$3/$15`, `-highspeed`
    `$4/$20`). Owed a decision before then.
  - Routed cheap siblings meeting the dated acclaim test — DeepSeek V4.1 Flash (#1 in all three
    windows), GLM-5.3 Flash, GPT-6 Luna, MiniMax M3.1 Flash — are a roster-shape question, not rolled.
  - Crouton Alpha (stealth, #2 trending) — a codename; note it and wait. Step 5 Preview (StepFun, #5
    weekly) — a preview id. MiMo-V2.6-Flash (Xiaomi) — watch.
  - Declined: Haiku/Sonnet 5.5 routed (home-only by rule), GPT-6.1 Terra/Terra Pro/Sol Pro, Gemini
    Omni 1.1/1.2 Flash, Nemotron 3.5 Super VL, Switchyard, Qwen3.8 Max Prime/Omni Flash, GLM-5.3
    Prime/FlashX/FlashX Legal.

  **Settings and markers (steps 5, 7).** Every routed name ends `(OpenRouter) (p)` and no direct name
  carries `(p)`, in both sources. `deepseek-flash` now lists vision on DeepSeek's page (the bundle
  says false — an under-claim, left for a live check). `qwen3.7-plus` is documented as an alias of
  `qwen3.7-plus-2026-05-26`; pinning it would forfeit the alias's live 20% discount, so it is left
  as a maintainer call.

  **Synced in every copy**: `config.example.yaml` (entries, prices, QUICK START and block comments),
  `scripts/wizard/providers.py` (bundles, `MODEL_PRICES`, `description=`), the sync script's QUICK
  START docstring, `.env.example`, FORK.md (§2's table and the pricing prose), the bundle tests
  (pins moved to `mistralai/mistral-large-4-0`, `mistral-large-4-0` and
  `deepseek/deepseek-v4-pro-0813`; the model count to 43), and the stale fixture. The README names
  none of the changed models. An existing `config.yaml` keeps its old entries until edited by hand;
  MiniMax M2.7 stops answering on 2026-11-18.

  **Still owed**: Claude Fable 5.2 (blocked on compaction vs the every-account prefix check — the
  same check already applies to the bundled adaptive Claudes on newer accounts); Tencent Hy4
  (dedicated change, Tencent's own page); Meta's flagship and API; Gemini 4 Carbon and the Google
  home block at tier 1; GPT-5.3 Codex removal (before 2027-04-01); Kimi K2.6's slot (before the end
  of December 2026); Large 4's thinking flag (live call).

- **2026-11-07 (branch `claude/preprompts-model-audit-phzeld`) — tier 1 for Anthropic only;
  discovery by web search. No roster, price or settings change.** Requested in words with the
  prompt and context-size work ("run change_cycle.md including the model audit"), four days after
  the 2026-11-03 pass.

  **Machine half.** `uv run --no-sync --project backend python scripts/audit_models.py` reports
  **no drift**; `openrouter` is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten
  catalog-less providers likewise. Step 8: `sync-api-key-models.py --dry-run` is a clean no-op with
  no keys, and on a copy of the example with Anthropic, OpenRouter, xAI and DeepSeek keys it
  enables exactly those four blocks; `test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`, `test_model_price_fields.py` and
  `test_pricing.py` are green (305 passed).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,model-deprecations}.md`,
  `.../models/overview.md` and `.../api/versioning.md` answer 200. Refused at the proxy
  (`http=000`): `openrouter.ai` (API and pages), `docs.x.ai`, `platform.kimi.ai`, `ai.google.dev`,
  `developers.openai.com`, `api-docs.deepseek.com`, `docs.mistral.ai`, `docs.z.ai`,
  `platform.minimax.io`, `alibabacloud.com`; the fetch tool cannot resolve `openrouter.ai` either
  (outside this session's allowed hosts). Web search was available.

  **Anthropic — tier 1, unchanged.** All six bundled ids are _Active_ on the deprecations page and
  the overview's latest four are still Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Every figure
  matches the pricing page and both synced sources: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5
  `$4/$20` (`$0.20`), Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10`
  (`$0.20`; the page still says the intro rate is the standard price), Haiku 5.5 `$0.10/$0.50`
  (`$0.01`) up to 100K-token prompts. Claude Mythos 5.1 is on the pricing table at Fable's rates but
  marked _limited availability_, so it is not a bundle candidate.

  **Discovery (step 2), by web search — nothing rolled.**
  - **xAI** — no Grok 5 in the API; Grok 4.7 stays the flagship. Several trackers (benchlm,
    geotoolbox, ai-toolbox) give `$2/$6`, matching the bundle; one (pricepertoken) says
    `$1.60/$4.80`, a disagreement, so nothing moves on that evidence either way.
  - **DeepSeek** — the owed question is answered: `deepseek-flash` has served V4.1-Flash-1017 since
    2026-10-17 at unchanged prices (DeepSeek's change log as surfaced by search, SiliconANGLE,
    MindStudio). The bundle's alias entry needs no edit. An aggregator's "`deepseek-v4-flash-0731`,
    2026-11-05" was not corroborated anywhere else.
  - **Mistral Large 4** — still a public preview (no GA found); `$0.70/$2.10`, cache `$0.07` is
    reported after the 2026-10-29 open-weights cut. Still owed, at GA.
  - **OpenAI** — only image models since the last pass (GPT Image 2.6 Flare / Sunburst, 2026-11-04);
    the chat bundle is unaffected. **Google** — Gemini 4 Argon's intro `$2/$10` through 2026-11-30 is
    still reported; the bundle ships the standard `$4/$20` as decided on 2026-10-29.
  - **Tencent Hy4** (2026-11-04, a lab not in the bundle) — OpenRouter's trending surfaces could not
    be read, which is the test step 2 uses for a new lab, so it is not rolled. Look again when
    OpenRouter is reachable.
  - A vendor study (digitalapplied, 2026-11-05) counts 35 OpenRouter price moves and 27 delistings
    between 2026-10-28 and 11-05 without naming which in anything search surfaced. The weekly
    `model-audit` job, which reads the catalog itself, is the check for those.

  **Still owed to a pass that can reach OpenRouter and the labs' own pages**: everything the
  2026-11-03 entry left alone (MiniMax M3, Gemini 3.8 Flash, GLM-5.3, Nemotron 3 Ultra, Llama 4
  Maverick, DeepSeek V4 Pro routed figures), Mistral Large 4 at GA, Meta's flagship under `meta/`,
  and Tencent Hy4.

- **2026-11-03 (upstream sync, branch `chore/upstream-sync-20261103`) — tier 1 for
  Anthropic, Moonshot, and the OpenRouter pages that were opened. Two roster edits:
  Kimi K3.1 Pro replaces Kimi K3, and the routed Qwen3.8 Max slug is pinned to
  `qwen/qwen3.8-max-0902`. No other price or settings change.** Requested in words
  with the upstream sync of 72 commits.

  **Machine half.** `uv run python scripts/audit_models.py` reached OpenRouter
  (`https://openrouter.ai/api/v1/models`, 451 models) and reported 25 findings:
  one retired slug, seven list-price mismatches, and new-candidate rows. The stale
  fixture still yields exactly four findings, one per drift kind. The script's
  price diffs are not applied on their own — several are a cheaper figure sitting
  beside the standard rate on the same page.

  **What the network reached.** Anthropic pricing
  (`platform.claude.com/docs/en/about-claude/pricing.md`) and Moonshot's pricing
  page (`platform.kimi.ai/docs/pricing/chat`, the table in the page source) answer
  200. OpenRouter model pages answer 200; `qwen/qwen3.8-max` returns **308** to
  `/qwen/qwen3.8-max-0902`. The other labs' own pricing pages were not opened.

  **Anthropic — tier 1, unchanged.** The model-pricing table still lists Fable 5.1
  `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`), Opus 5 `$5/$25`
  (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`, and the
  page now says the old intro rate is the standard price — the `$3/$15` increase
  will not happen), Haiku 5.5 `$0.10/$0.50` (`$0.01`) up to 100K tokens. The
  half-price table further down is Batch API, not the list. Fast mode (Opus 5.5
  `$8/$40`) is not bundled.

  **Kimi K3.1 Pro replaces Kimi K3 — tier 1.** Owed since 2026-10-29. Moonshot's
  own table: `kimi-k3.1-pro` `$2/$10`, cache `$0.20` (5m write `$2`, 1h write `$4`).
  OpenRouter's page and API for `moonshotai/kimi-k3.1-pro` state the same `$2/$10`
  and `$0.20`. `kimi-k3` is still `$3/$15` on Moonshot, so the routed catalog's
  `$0.192/$15` for `moonshotai/kimi-k3` was not adopted. The home entry keeps
  `supports_thinking: true` and ships no `when_thinking_*` block: K3.1 rejects the
  switch (the China endpoint already strips it; the international entry must not
  send it either). `kimi-k3.1-pro-highspeed` (`$4/$20`) is the speed tier, not the
  flagship. K2.6 stays the cheaper sibling.

  **Qwen3.8 Max routed slug — tier 1, price unchanged.** The catalog no longer
  lists `qwen/qwen3.8-max`, and OpenRouter 308s that URL to `qwen/qwen3.8-max-0902`
  at the same `$2/$6`. The home DashScope id stays `qwen3.8-max` (that API was not
  re-read). Qwen3.8 Max Prime (`$4/$12`) is a different, dearer model and was not
  rolled.

  **Left alone (catalog disagreed, the page did not settle on one standard rate).**
  MiniMax M3 still shows `$0.60/$2.40` beside `$0.30/$1.20` and the shipped
  discount `$0.24/$0.96`. Gemini 3.8 Flash still shows `$1.50/$7.50` beside
  `$0.825/$4.125`. GLM-5.3 shows `$1.40` and `$0.08/$3.60`. Nemotron 3 Ultra shows
  both `$0.50/$2.20` and `$0.60/$2.40`. Llama 4 Maverick's headline is
  `$0.1875/$0.6525` but that was not corroborated off Meta's own page. DeepSeek V4
  Pro's page is a provider mix, not one figure matching the catalog's `$1.60/$3.20`.
  Kimi K3's routed price is moot: the entry was replaced.

  **Discovery declined.** Haiku 5.5 and Sonnet 5.5 are already in the home block;
  the routed pair stays Fable 5.1 and Opus 5.5. Gemini 4 Argon is already the home
  Pro-tier entry; Flash stays the routed one. GPT-6.1 Terra is already home-only.
  GPT-6.1 Sol Pro, Nano Banana, GLM-5.3 FlashX / FlashX Legal, DeepSeek V4.1 Flash
  `1017` (a dated build of the alias already owed), MiniMax M3.1 Flash, Mistral
  Large 4 (still the preview id `mistral-large-4-0`, sale-looking `$0.70/$2.10`
  on the API only), and Nemotron 3.5 Super VL were not rolled. Mistral Large 4 and
  what `deepseek-flash` serves remain owed to a pass that can read those labs'
  own pages.

- **2026-10-29 (upstream sync `5c4ba4d2`) — partial: tier 1 for Anthropic, tier 2 for OpenAI's
  Terra and Google's Argon, tier 3 elsewhere. Two roll-forwards: GPT-6.1 Terra replaces GPT-5.6
  Terra, and Gemini 4 Argon replaces the Gemini 3.1 Pro preview. No other roster, price or settings
  change.** Requested in words with the upstream sync of 225 commits ("bring the repo up to date
  with upstream and do the change_cycle.md including the model audit"), seven days after the
  2026-10-22 pass.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture still yields exactly its four findings, one per drift kind. Step 8:
  `sync-api-key-models.py --dry-run` is a clean no-op on an empty env, and on a copy of the
  example with Anthropic, OpenAI, Gemini and OpenRouter keys it enables exactly 29 models
  (6 + 5 + 3 + 15), both new entries among them with their prices; `test_sync_api_key_models.py`,
  `test_setup_wizard.py`, `test_config_integrity.py`, `test_audit_models.py`,
  `test_model_price_fields.py` and `test_pricing.py` are green (305 passed).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,model-deprecations}.md`,
  `.../models/overview.md`, `.../models/sonnet-5-5/{overview,whats-new-sonnet-5-5}.md`,
  `.../build-with-claude/adaptive-thinking.md` and `.../api/versioning.md` answer 200. Refused at
  the proxy (`http=000`): `openrouter.ai`, `ai.google.dev`, `developers.openai.com`,
  `platform.openai.com`, `docs.x.ai`, `api-docs.deepseek.com`, `docs.z.ai`, `mistral.ai`,
  `docs.mistral.ai`, `platform.moonshot.ai`, `platform.minimax.io`, `alibabacloud.com`; the fetch
  tool cannot resolve `ai.google.dev` either. Web search was available.

  **Anthropic — tier 1, unchanged.** All six ids are _Active_ on the deprecations page, the
  overview's latest four are still Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, and every figure
  matches the pricing page: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`),
  Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`),
  Haiku 5.5 `$0.10/$0.50` (`$0.01`) up to 100K-token prompts. The newest API version is still
  `2026-10-21`. `claude-sonnet-4-5-20250929` is deprecated (retires 2026-11-30) and not bundled.
  "Claude Duet", which trackers list as a 2026-10-21 research preview, is on neither the pricing
  nor the models page, so it is not an API candidate.

  **Settings (step 5): Sonnet 5.5's `between_tools`, read at tier 1 and not adopted.** Owed since
  2026-10-10. `thinking: {type: disabled}` is a 400 on Sonnet 5.5 and `between_tools` is its lowest
  setting, but `between_tools` is itself a 400 at `xhigh`/`max` effort, rejects a per-message effort
  change, and takes no `display`, `budget_tokens` or `block_binding`. The bundle keeps the disabled
  state on adaptive (equivalent to omitting `thinking`), which is valid at every effort the composer
  can send. Upstream's wizard now also omits both thinking templates for Sonnet 5.5 on its
  non-bundle path (#7585); the fork's bundle already carried the always-on shape.

  **GPT-6.1 Terra replaces GPT-5.6 Terra — tier 2.** This settles "GPT-5.6 Terra's place", owed
  since 2026-10-02. It launched 2026-10-26 as GPT-5.6 Terra's successor; the id `gpt-6.1-terra` and
  `$1/$5` (cached input `$0.05`) agree between OpenAI's own announcement and OpenRouter's page for
  `openai/gpt-6.1-terra` (both as surfaced by search; neither readable here) and several
  independent write-ups (DataCamp, eesel, apidog, aicybr, elser). A prompt over 272K tokens bills
  2x input and 1.5x output for the whole request; the entry notes it, the price block does not
  model it. As a gpt-6 id on `api.openai.com` it carries `use_responses_api` + `output_version`
  like its siblings (`TestBundledGpt6Routing` covers it). No `cache_hit`: only one source states it.

  **Gemini 4 Argon replaces the Gemini 3.1 Pro preview — tier 2.** Owed since 2026-10-10. The
  disagreement that blocked it last pass is resolved: The Rundown's `$3.60/$18` → `$7.20/$36` are
  Argon's **Priority-tier** rates, which two trackers list beside the standard ones. The standard
  rate — `$2/$10` introductory through 2026-11-30, then `$4/$20` — agrees across Google's own docs
  (as surfaced by search), VentureBeat, LiteLLM's model catalog, SentiSight, aipricing.guru and
  eesel, and the id `gemini-4-argon` across Google's model page (surfaced) and several registries.
  Shipped at the standard `$4/$20` with **no** `discount:`, since the intro rate could not be read
  off Google's own page and tier 2 never ships a discount. Same native-SDK shape and 8192
  `max_tokens` as its siblings; Gemini 3.8 Flash stays the routed and the first home entry.

  **Discovery (step 2).**
  - **Kimi K3.1 Pro** (2026-10-23; `kimi-k3.1-pro` and `kimi-k3.1-pro-highspeed`, the ids
    upstream's managed Moonshot preset now recognizes, #7566) — `$2/$10` (cache `$0.20`) is widely
    reported, but no OpenRouter listing for a routed twin was found, and a home flagship must be
    doubled. **Not rolled; owed**: the routed slug, then K3.1 Pro replaces Kimi K3 in both places.
    Upstream's notes say the official endpoint rejects the thinking switch and fixed sampling
    parameters, so the home entry must not ship the `extra_body` toggle the K3 entry carries.
  - **Kimi K3's routed price** — OpenRouter's page (as surfaced) now shows `$2.60/$13`; other
    trackers say `$2.55/$12.75` and `$2.00/$11.20`. A disagreement: the shipped `$3/$15` stays.
  - **Mistral Large 4** — still _Public Preview_ on Mistral's model page (as surfaced), ids
    `mistral-large-4` / `mistral-large-4-0`, sale `$0.68/$2.09` against `$1.36/$4.18`. Still owed.
  - **Meta Muse Spark Open** (2026-10-15, `meta/muse-spark-open`, `$1.25/$4.25`, open weights under
    a custom license) — newer than Llama 4 Maverick, but under a new `meta/` prefix beside several
    closed `muse-spark*` entries, so which one is Meta's flagship is unclear, and OpenRouter's
    trending surfaces were unreadable. Not rolled. Note for the next pass: `audit_models.py`
    groups the catalog by lab prefix, so `new_candidate` never sees a `meta/` model while the
    bundle's Meta entry is `meta-llama/`.
  - Declined: **MiniMax M3.1 Flash** (still no API id; it ages out on its own), **Qwen3.6 27B** and
    **Qwen3 VL 32B** (small), **Nemotron 3.5 Rerank 8B** (a reranker). No Grok 5, GPT-6.2,
    GLM-5.4/GLM-6 or DeepSeek successor; trackers say `deepseek-flash` still serves V4.1 Flash (1017).

  **Synced in every copy**: `config.example.yaml` (both entries, its QUICK START and block
  comments), `scripts/wizard/providers.py` (bundles, `MODEL_PRICES`, `description=`), the sync
  script's QUICK START docstring, `.env.example`, and FORK.md §2's table; the README bullet names
  neither model. An existing `config.yaml` keeps its old entries until edited by hand.

  **Still owed to a pass with tier-1 access**, in order: Kimi K3.1 Pro (routed slug, price); Kimi
  K3's routed price; Mistral Large 4 (GA); Meta's flagship under `meta/`; what `deepseek-flash`
  serves; the remaining items the 2026-10-10 entry lists.

- **2026-10-22 (upstream sync `29ba806f`) — partial: tier 1 for Anthropic, tier 2 for
  DeepSeek's Flash, tier 3 elsewhere. No roster roll, no price change, no settings change.**
  Requested in words with the upstream sync of 163 commits ("bring the repo up to date with
  upstream and do the model audit"), five days after the 2026-10-17 pass.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture still yields exactly its four findings, one per drift kind. Step 8:
  `sync-api-key-models.py --dry-run` is a clean no-op on an empty env, and on a copy of the
  example with Anthropic, OpenRouter and Gemini keys it enables exactly 24 models (6 + 15 + 3);
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green
  (304 passed).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,model-deprecations}.md`,
  `.../models/overview.md` and `.../api/migration-2026-10-21.md` answer 200. Refused at the proxy
  (`http=000`): `openrouter.ai`, `developers.openai.com`, `platform.openai.com`, `docs.x.ai`,
  `ai.google.dev`, `api-docs.deepseek.com`, `docs.z.ai`, `mistral.ai`, `docs.mistral.ai`,
  `platform.moonshot.ai`, `platform.minimax.io`, `alibabacloud.com`; the fetch tool cannot resolve
  any third-party host either. Web search was available.

  **Anthropic — tier 1, unchanged.** All six ids are _Active_ on the deprecations page, the
  overview's latest four are still Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, and every figure
  matches the pricing page: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20` (`$0.20`),
  Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10` (`$0.20`),
  Haiku 5.5 `$0.10/$0.50` (`$0.01`) up to 100K-token prompts. Claude Mythos 5.1 is listed but
  _limited availability_, so not a bundle candidate.

  **Settings check (step 5): Anthropic API version `2026-10-21`.** It makes `temperature`,
  `top_p` and `top_k` a 400 on every model, even at their defaults, and rejects `document`
  blocks in assistant messages and `citations` on user text. It is opt-in through the
  `anthropic-version` header, which SDK majors released after it send by default. The pinned
  `anthropic` 0.97.0 still sends `2023-06-01`, and no bundled Claude entry carries a sampling
  parameter, so nothing changes today. **Recheck when `anthropic`/`langchain-anthropic` takes a
  new major**: anything that passes `temperature` to `ChatAnthropic` would then start failing.

  **Tier 2 re-read.** DeepSeek V4.1 Flash: `deepseek-flash` now serves the `1017` build (one
  source dates it 2026-10-17); `$0.30/$1.20` (peak, the conservative bound) agrees across two
  trackers, and two more state the same as off-peak `$0.15/$0.60` doubled at peak — the shipped
  figures. The alias moving under the entry is the `*-latest` shape step 4 warns about; it stays
  owed to a pass that can read DeepSeek's own model list.

  **Discovery (step 2).**
  - **Gemini 4 Argon** — general availability since 2026-10-13 and the id `gemini-4-argon` now
    agree across Google's own launch posts and docs (as surfaced by search; the pages themselves
    were unreadable) and several secondary sources. The standard rate after the introductory
    window is reported as `$4/$20` (intro `$2/$10` through 2026-11-30) by most sources, but one
    (The Rundown) states `$3.60/$18` intro and `$7.20/$36` after. That is a disagreement on both
    numbers, so tier 2 is not met and the price is unknown. **Not rolled; owed first**: one read
    of `ai.google.dev/gemini-api/docs/pricing` settles it, after which Argon replaces Gemini 3.1
    Pro (a preview id) at the top of Google's home block at the standard rate, with no discount.
  - **Mistral Large 4** — still a public preview, id still unsettled (`mistral-large-4` vs
    OpenRouter's `mistralai/mistral-large-4-0`). Still owed.
  - **MiniMax M3.1 Flash** (2026-10-19, the unmasked "Space Bunny Alpha") — `$0.15/$0.60`
    agrees widely, but no source gives its API id and OpenRouter's trending surfaces, the
    acclaim evidence a cheaper sibling needs, were unreadable. Declined for now; it ages out of
    `new_candidate` on its own if never taken.
  - **Qwen3.6 27B** (2026-10-21) — a small open model, not a flagship. Declined.
  - Nothing else from a bundled lab: no Grok 5 (Grok Voice 3.0 is not a chat model), no
    Kimi K3.1, Qwen 4, GLM-5.4/GLM-6 or GPT-6.2 — only tracker projections.

  **Still owed to a pass with tier-1 access**, in order: Gemini 4 Argon (standard price); Mistral
  Large 4 (id and GA); what `deepseek-flash` serves; the items the 2026-10-10 entry lists,
  unchanged.

- **2026-10-17 (upstream sync `169002a4`) — partial: tier 1 for Anthropic, tier 2 for OpenAI's
  Sol and DeepSeek's Flash, tier 3 elsewhere. No roster roll and no price change; one settings
  fix (the OpenAI home block's gpt-6 entries now reach the Responses API).** Requested in words
  with the upstream sync of 196 commits ("bring the repo up to date with upstream and do the
  model audit"), seven days after the 2026-10-10 pass.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture still yields exactly its four findings, one per drift kind.
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green
  (304 passed, one of them new — below).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,model-deprecations}.md`
  answer 200. Refused at the proxy (`http=000`): `openrouter.ai`, `developers.openai.com`,
  `docs.x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `docs.z.ai`, `mistral.ai`,
  `platform.moonshot.ai`, `platform.minimax.io`, `alibabacloud.com`. Web search was available.

  **Anthropic — tier 1, unchanged.** All six ids are _Active_ on the deprecations page and every
  figure matches the pricing page: Fable 5.1 `$10/$50` (cache `$0.25`), Opus 5.5 `$4/$20`
  (`$0.20`), Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10` (`$0.10`), Sonnet 5 `$2/$10`
  (`$0.20`, the former intro rate, still standard), Haiku 5.5 `$0.10/$0.50` (`$0.01`) for prompts
  up to 100K tokens. No new Claude since Haiku 5.5.

  **Settings fix (step 5): GPT-6 Astra, GPT-6.1 Sol and GPT-6 Luna on the OpenAI key.** This
  sync brought upstream #6863: OpenAI rejects function tools for the gpt-6 family on
  `/v1/chat/completions`, so the model factory now switches gpt-6 to the Responses API by
  itself — but skips any entry with a `base_url` as a custom gateway, and every home entry names
  `https://api.openai.com/v1`. Left alone, all three would load, chat, and 400 on their first
  tool call. They now carry `use_responses_api: true` and `output_version: responses/v1` in both
  synced sources (an explicit flag always wins in the factory), pinned by
  `test_config_integrity.py::TestBundledGpt6Routing`, which fails on the previous config. The
  OpenRouter copies stay on OpenRouter's endpoint, as upstream intends for gateways.

  **Tier 2 re-reads.** GPT-6.1 Sol: id `gpt-6.1-sol` and `$2/$10` agree across a launch report
  (propakistani, 2026-09-30) and a dated tracker (anotherwrapper, 2026-10-11) — the shipped
  figures; the `gpt-6-sol` id one tracker gave last pass did not reappear. DeepSeek V4.1 Flash:
  `deepseek-flash` as the API id and `$0.30/$1.20` peak agree across two trackers — the shipped
  figures.

  **Discovery (step 2).**
  - **Gemini 4 Argon** is reported generally available to paid API users since 2026-10-13, at an
    introductory `$2/$10` through 2026-11-30 and `$4/$20` after. No source gives a public model
    id (two from early October report `models/gemini-4-argon` as 404), the standard rate rests on
    one report, and an introductory rate never ships from secondary sources. **Not rolled; owed
    first** — it would replace Gemini 3.1 Pro (still a preview id) at the top of Google's home
    block once Google's own model list names it.
  - **Mistral Large 4** is still a public preview with an unsettled id (`mistral-large-4` vs
    OpenRouter's `mistralai/mistral-large-4-0`). Still owed.
  - Nothing else from a bundled lab: Grok's latest is Grok 4.7 (Grok Voice 3.0 is not a chat
    model), no Kimi K3.1, Qwen 4, GLM-6 or MiniMax M3.1. OpenRouter's rankings were not readable
    (the last cached snapshot is from 2026-09-08).

  **Still owed to a pass with tier-1 access**, in order: Gemini 4 Argon (id, standard price);
  Mistral Large 4 (id and GA); the items the 2026-10-10 entry lists, unchanged.

- **2026-10-10 (upstream sync `cd15687`) — partial: tier 1 for Anthropic, tier 2 for OpenAI's
  Astra and Sol, tier 3 elsewhere. One roster roll (Claude Haiku 5.5) and one price corrected
  (Sonnet 5.5's cache read).** Requested in words with the upstream sync of 171 commits ("bring
  the repo up to date with upstream and run change_cycle.md including the model audit"), five
  days after the 2026-10-05 pass.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture still yields exactly its four findings, one per drift kind. Step 8:
  `sync-api-key-models.py --dry-run` is a clean no-op on an empty env, and on a copy of the
  example with Anthropic, OpenRouter and xAI keys it enables exactly 23 models (6 + 15 + 2), with
  `claude-haiku-5-5` among them; `test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`, `test_model_price_fields.py` and
  `test_pricing.py` are green (303 passed).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,model-deprecations}.md`,
  `.../models/overview.md`, `.../models/haiku-5-5/{overview,migration-guide}.md` and
  `.../build-with-claude/thinking.md` answer 200. Refused at the proxy (`http=000`; the fetch
  tool cannot resolve `openrouter.ai`): `openrouter.ai`, `developers.openai.com`, `docs.x.ai`,
  `ai.google.dev`, `api-docs.deepseek.com`, `docs.z.ai`, `mistral.ai`, `platform.moonshot.ai`,
  `platform.minimax.io`, `alibabacloud.com`. Web search was available.

  **Anthropic — tier 1; it moved twice.**
  - **Roll: Claude Haiku 5.5 in, Haiku 4.5 out.** Released 2026-10-07, id `claude-haiku-5-5`
    (overview, model page and deprecations table agree), 1M context, 128K output, text + image
    in. The Haiku tier keeps only its latest, so 4.5 leaves the bundle; it is still _Active_ on
    the API ("not sooner than October 15, 2026", no deprecation notice yet). Haiku 5.5 is
    **priced by prompt length**: `$0.10 / $0.50` (cache read `$0.01`) for prompts up to 100K
    tokens, `$0.50 / $2.50` (cache `$0.05`) above. The bundle ships the lower tier, the precedent
    Grok 4.7's `<200K` rate set; a long-prompt run on it is under-reported by up to 5x, and the
    entry's comment says so. Thinking, per the thinking page's per-model table: adaptive by
    default, `budget_tokens` is a 400 (so Haiku 4.5's budget form could not carry over), and
    `type: disabled` is accepted at effort `high` or below — the same shape as Opus 5, so the
    disabled state stays `type: disabled`. Sampling parameters other than the defaults are a 400;
    the entry carries none. `max_tokens` follows the other 5.x entries (32000), since thinking
    tokens now count toward it.
  - **Sonnet 5.5's cache read is `$0.10`, not `$0.20`.** Pricing and overview pages both state
    0.05x input for Opus 5.5 and Sonnet 5.5. The 2026-10-05 pass recorded `$0.20` for Sonnet 5.5;
    whether that was a misread or a change since, the page is unambiguous today. The other five
    are unchanged: Fable 5.1 `$10/$50` at `$0.25`, Opus 5.5 `$4/$20` at `$0.20`, Opus 5 `$5/$25`
    at `$0.50`, Sonnet 5 `$2/$10` at `$0.20`.

  **Tier 2 re-reads.** GPT-6 Astra `$10/$50` and GPT-6.1 Sol `$2/$10` again agree across two
  independent trackers (cloudzero, aipricing.guru); one tracker files Sol's API id as
  `gpt-6-sol`, which disagrees with the shipped `gpt-6.1-sol` that OpenAI's own docs gave on
  2026-09-30 — not acted on, owed to tier 1. Everything else was re-read five days ago at tier 2
  and was not re-read here.

  **Discovery (step 2).**
  - **Mistral Large 4** (2026-10-06, public preview) is Mistral's next flagship, but its API id
    is not settled across sources (`mistral-large-4`, `mistral-large-2610`, OpenRouter's
    `mistralai/mistral-large-4-0`) and nothing reachable is Mistral's own page. Its list price
    (`$1.36 / $4.18`, preview rate half that) agrees across trackers, but a slug no source
    settles cannot ship, and the model is a preview. **Not rolled; owed** to a pass that can read
    Mistral's model list.
  - **GLM-5.3 Fast** (2026-10-07) appears only on one aggregator, at a price another attributes
    to GLM-5.1 Fast; a speed variant at about twice the price, the Grok 4.7 Fast precedent.
    Declined.
  - Nothing else from a bundled lab: no Gemini 3.5 Pro API (Gemini 4 "Argon" is reportedly
    limited to a trusted-tester programme), no Grok 5, no DeepSeek V4.1 Pro, no Kimi K3.1, no
    Qwen 4, no MiniMax M3.1. OpenRouter's rankings were not readable this pass.

  **Still owed to a pass with tier-1 access**, in order: Mistral Large 4 (slug and GA);
  Haiku 4.5's API retirement (it no longer matters to the bundle); Grok 4.7, DeepSeek V4.1 Flash
  and GLM-5.3 Flash off their labs' own pages; GPT-6.1 Sol's id and GPT-6 Luna; what
  `deepseek-flash` serves; Xiaomi and Tencent as new labs; a routed V4.1 Flash; MiniMax M3's
  routed discount; Gemini 3.8 Flash's routed discount; Astra's `cache_hit`; Sonnet 5.5's
  `between_tools`; GPT-5.6 Terra's place.

- **2026-10-05 (upstream sync `5872d07`) — partial: tier 1 for Anthropic, tier 2 for OpenAI,
  xAI, DeepSeek, z.ai, Google and OpenRouter's Qwen page, tier 3 elsewhere. No roster change
  and no price changed.** Requested in words with the upstream sync of 146 commits ("bring the
  repo up to date with upstream and do a model audit"), three days after the 2026-10-02 pass.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture still yields exactly its four findings, one per drift kind.
  Step 8: `sync-api-key-models.py --dry-run` is a clean no-op on an empty env, and on a copy of
  the example with Anthropic, OpenRouter and xAI keys it enables exactly 23 models (6 + 15 + 2);
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green (303
  passed).

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,models/overview,model-deprecations}.md`
  answer 200. Refused at the proxy (`http=000`): `openrouter.ai`, `developers.openai.com`,
  `docs.x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `docs.z.ai`, `mistral.ai`,
  `platform.moonshot.ai`, `platform.minimax.io`. Web search was available; tier 2 below is
  domain-scoped searches whose summaries quote the lab's (or OpenRouter's) own page, paired with
  independent trackers where the figure had no fresh corroboration already.

  **Anthropic — tier 1, all six verified, unchanged.** Ids, prices and cache-read rates match the
  overview and pricing pages exactly (Fable 5.1 `$10/$50` at `$0.25`, Opus 5.5 `$4/$20` at
  `$0.20`, Opus 5 `$5/$25`, Sonnet 5.5 and Sonnet 5 `$2/$10` at `$0.20`, Haiku 4.5 `$1/$5`).
  **Haiku 4.5** is still _Active_ with a retirement floor of "not sooner than October 15, 2026"
  and **no deprecation notice**; the newest notice is still Sonnet 4.5 (2026-09-30). With at
  least 60 days' notice it cannot retire before December, but the floor is ten days out, so the
  next pass should read the deprecations page first.

  **Tier 2 re-reads — every figure unchanged:**

  | Model | Shipped | Read this pass | Source |
  | ----- | ------- | -------------- | ------ |
  | GPT-6.1 Sol (home + routed) | $2/$10 | $2/$10 | OpenAI pricing (domain-scoped), OpenRouter's model page (domain-scoped), lmmarketcap |
  | GPT-6 Luna | $0.10/$0.50 | $0.10/$0.50 | eesel, llmgateway, computeprices |
  | Grok 4.7 (home + routed) | $2/$6 | $2/$6 (<200K) | docs.x.ai pricing (domain-scoped) |
  | DeepSeek V4.1 Flash | $0.30/$1.20 peak | $0.30/$1.20 peak | api-docs.deepseek.com pricing (domain-scoped) |
  | GLM-5.3 Flash | $0.15/$0.50 | $0.15/$0.50 | docs.z.ai pricing (domain-scoped) |
  | Gemini 3.8 Flash (home) | $1.50/$7.50, intro $0.75/$3.75 `until: 2026-12-31` | same | blog.google + ai.google.dev (domain-scoped) |
  | Qwen3.8 Max (routed) | $2/$6 | $2/$6, no promotion | OpenRouter's model page (domain-scoped) |
  | Kimi K3 (home + routed) | $3/$15 | $3/$15 | eesel, pricepertoken |

  The stale fixture's Qwen3.8 Max promotion is fixture data, not a real one: OpenRouter shows
  none. **MiniMax M3's routed discount** reads `$0.23 / $0.96` against the shipped
  `$0.24 / $0.96`, as on 2026-10-02; a discount never qualifies for tier 2, so it stays and is
  still owed.

  **Discovery (step 2) — nothing new from a bundled lab since 2026-10-02.** No Grok after 4.7
  (Grok 5 exists only as a prediction market); Gemini 3.5 Pro still has no API id or price, so
  Gemini 3.1 Pro stays Google's flagship; DeepSeek V4.1 Pro is unreleased; Qwen 4 is "in
  training"; no API id yet for GLM-5.4, MiniMax M3.1 or Kimi K3.1; no Llama 5; no Mistral
  Large 4. OpenRouter's weekly ranking as of 2026-10-04 (tokenmaxxing.com's summary of
  `openrouter.ai/rankings`): Space Bunny Alpha 6.73T, DeepSeek V4.1 Flash 3.42T,
  MiMo-V2.6-Flash 1.32T, GLM 5.3 Flash 1.19T, **Hy4 preview** 968B (+26%).
  - **Tencent Hy4-preview** (`tencent/hy4-preview`, 770B MoE, open weights, released
    2026-08-28) is the second lab the bundle does not carry to reach that board, after Xiaomi on
    2026-10-02. Same verdict: a new lab is a provider integration (a new key across step 3's
    seven copies, plus an OpenRouter entry), recommended as its own change — and its name says
    preview, so waiting for the GA id costs little. OpenRouter's summary gives `$0.834 / $2.501`;
    unverified.
  - **Space Bunny Alpha** is still cloaked (a fingerprint reportedly points at MiniMax) — note
    and wait.

  **Still owed to a pass with tier-1 access**, unchanged in order from 2026-10-02: Grok 4.7,
  DeepSeek V4.1 Flash and GLM-5.3 Flash off their labs' own pages; GPT-6.1 Sol and GPT-6 Luna;
  what `deepseek-flash` serves, and whether V4.1 Flash should advertise vision; Xiaomi and now
  Tencent as new labs; a routed V4.1 Flash; MiniMax M3's routed discount; Gemini 3.8 Flash's
  routed discount; Astra's `cache_hit`; Sonnet 5.5's `between_tools`; GPT-5.6 Terra's place;
  Haiku 4.5's retirement.

- **2026-10-02 — partial: tier 1 for Anthropic, tier 2 for xAI, DeepSeek, z.ai, MiniMax and
  Qwen, tier 3 elsewhere. Three roster rolls (Grok 4.7, DeepSeek V4.1 Flash, GLM-5.3 Flash);
  no Anthropic price changed.** Requested in words as a standalone audit ("run just the model
  audit … add new models to the config"), with no other change in the cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. **Step 8 was not run**: the request said not to run any tests, so neither
  `sync-api-key-models.py --dry-run` nor the regression suites ran in this session — CI on the
  PR is the first execution of the edited blocks. The round-trip pairs (`config.example.yaml` ↔
  `HOME_API_BUNDLES` / `MODEL_PRICES`) were compared by eye, field by field.

  **What the network reached.** `platform.claude.com/docs/en/about-claude/{pricing,models/overview,model-deprecations}.md`
  answer 200. Refused at the proxy (`http=000`; fetch tool `EGRESS_BLOCKED`): `openrouter.ai`,
  `developers.openai.com`, `platform.openai.com`, `docs.x.ai`, `ai.google.dev`,
  `api-docs.deepseek.com`, `mistral.ai`, `docs.z.ai`, `platform.moonshot.ai`,
  `alibabacloud.com`, `platform.minimax.io`. Web search was available; tier 2 below is
  domain-scoped searches whose summaries quote the lab's own page, paired with an independent
  tracker or OpenRouter's page.

  **Anthropic — tier 1, all six verified, unchanged.** Ids, prices and cache rates match the
  overview and pricing pages exactly as on 2026-09-30. **Haiku 4.5** (the item this pass was
  told to check first) is still _Active_, "not sooner than October 15, 2026", with **no
  deprecation notice** on the deprecations page; the newest notice (2026-09-30) is Sonnet 4.5,
  which the bundle does not carry. Re-check on the next pass — Anthropic gives at least 60 days'
  notice, so nothing can retire it before December.

  **xAI — roll: Grok 4.7 in, Grok 4.6 out (home block and routed flagship).** The 2026-09-30
  disagreement is resolved: xAI's pricing page (`docs.x.ai/developers/pricing`, domain-scoped
  search) gives `grok-4.7` at **`$2 / $6`** (<200K; `$4 / $12` above, cached `$0.50`), and the
  `$2.20 / $6.60` the last pass read is xAI's **US regional endpoint**, not the default.
  `openrouter.ai/x-ai/grok-4.7` states the same `$2 / $6` list — **corroborated**, slug
  included (`docs.x.ai/developers/grok-4-7`: model name `grok-4.7`, 500K context, text + image
  in). OpenRouter's summary also shows `$1.60 / $4.80`, 20% under list — a discount, which tier
  2 may not ship, so the routed entry bills at list, the conservative bound. Price is unchanged
  from 4.6, so this is a slug-and-label roll. Declined: Grok 4.7 Fast (same model, 2x price) and
  `~x-ai/grok-latest` (alias).

  **DeepSeek — roll: V4.1 Flash in, V4 Flash out (home block only).** DeepSeek's docs (pricing
  page and the 2026-09-10 release note, domain-scoped) say V4 Flash is **retired**, its id
  `deepseek-v4-flash` is only "temporarily routed" to V4.1 Flash, and V4.1 Flash's id is
  **`deepseek-flash`**. Its peak price is **`$0.30 / $1.20`** (off-peak `$0.15 / $0.60`),
  matched by independent trackers in a separate search (computeprices, benchlm) — **corroborated**. The bundled
  `$0.44 / $1.32` was therefore over-reporting what the old id is now billed at. Judgement call:
  `deepseek-flash` is unversioned, which FORK.md step 4 normally forbids, but DeepSeek publishes
  no pinned V4.1 id and the versioned one is the one being retired; the entry's comment tells the
  next pass to re-read what it serves. `supports_vision` stays `false` although V4.1 Flash is
  natively multimodal: nothing here has sent it an image. **V4 Pro re-corroborated** at
  `$1.32 / $3.96` peak; DeepSeek's plan to route `deepseek-v4-pro` to Flash from 2026-09-14 was
  **cancelled on 2026-09-11**, so the flagship entry is still V4 Pro.

  **z.ai — roll: GLM-5.3 Flash in, GLM-4.5 Air out (home block only).** Both blockers earlier
  passes recorded are gone. The slug is read off z.ai's own docs (`docs.z.ai/guides/vlm/glm-5.3-flash`,
  "GLM-5.3-Flash/FlashX") rather than derived; and the `$0.075 / $0.25` launch promo ended on
  2026-09-09, so the standard **`$0.15 / $0.50`** (cached `$0.03`) is what z.ai's pricing page
  states, matched by mercatus-ai and neomanex (which also dates the promo's end) — **corroborated**. Acclaim, per
  _What "critically acclaimed" means here_: OpenRouter's rankings this week put GLM 5.3 Flash
  **#3 by token share** (10.6T), the same surface 2026-09-30 noted it trending on. The cheap
  tier keeps only its latest, and GLM-4.5 Air was two generations behind its own block's
  flagship, so this is a replacement, not an addition. The entry carries the declarative
  reasoning contract (thinking required; effort low/high/max with minimal→low and
  medium→high; `clear_thinking`) copied from the repo's existing GLM-5.3-Flash example and the
  wizard's standalone `zai` provider, because the model rejects disabled thinking and the
  plain OpenAI-compatible shape GLM-5.3 uses would not say so. OpenRouter's own routed price for
  it reads `$0.02 / $0.30` — a different provider's rate, irrelevant to a home entry.

  **Re-checked, unchanged.** MiniMax M3 `$0.60 / $2.40` (MiniMax's pricing overview,
  domain-scoped; ≤512K tier) — the `$0.30 / $1.20` one tracker quoted is OpenRouter's
  **batch** variant. The routed promo summary reads `$0.23 / $0.96` against the shipped
  `$0.24 / $0.96` discount; a discount cannot be edited from tier 2, so it is left and owed.
  Qwen3.8 Max `$2 / $6` (tracker search; the `qwen3.8-max-0902` snapshot is the same model).
  GLM-5.3 `$1.40 / $4.40`.

  **Discovery (step 2) — found, logged, not rolled.**
  - **Xiaomi MiMo-V2.6-Flash** (`xiaomi/mimo-v2.6-flash`, 2026-09-21, MIT weights) is **#4 by
    weekly token share** on OpenRouter (9.1T). Xiaomi is a lab the bundle does not carry, so
    step 2 makes it the trigger for a new OpenRouter entry **and** a home block — a new key
    across the seven copies of step 3, and `test_only_meta_and_nvidia_stay_openrouter_only`
    would fail on a routed-only Xiaomi. That is a provider integration, not a roster roll, so it
    is recommended as its own change. OpenRouter's summary gives `$0.14 / $0.28`; unverified.
  - **DeepSeek V4.1 Flash on OpenRouter** is **#2 by token share** (22.7T) — an acclaimed
    smaller sibling that could ride beside the routed V4 Pro the way Codex rides beside the
    OpenAI pair. Not added: OpenRouter's input price reads `$0.02` on 2026-09-30 and `$0.0243`
    today, so the routed figure is not settled.
  - **Declined:** GLM 5.3 Prime (`z-ai/glm-5.3-prime`, 2026-09-23 — GLM-5.3 on faster serving
    at 2x, a speed tier); `~z-ai/glm-flash-latest` (alias).
  - **Nothing new:** Google (no Gemini 3.8 Pro; 3.1 Pro is still the flagship), Moonshot (Kimi
    K3.1 is announced for October with no id or price), MiniMax (M3.1 still has no API id),
    Mistral, NVIDIA. A search summary claimed a Llama 5 in April 2026; a domain-scoped search of
    OpenRouter's catalog shows no `meta-llama/llama-5*` model, so Llama 4 Maverick stays.
  - **Pointer to watch:** Space Bunny Alpha is #1 by token share (28.4T), still cloaked — note
    and wait.

  **Still owed to a pass with tier-1 access**, in order: Grok 4.7, DeepSeek V4.1 Flash and
  GLM-5.3 Flash off their labs' own pages; GPT-6.1 Sol and GPT-6 Luna (owed since 2026-09-30);
  what `deepseek-flash` serves, and whether V4.1 Flash should advertise vision; Xiaomi as a
  new lab; a routed V4.1 Flash; MiniMax M3's routed discount; Gemini 3.8 Flash's routed
  discount; Astra's `cache_hit`; Sonnet 5.5's `between_tools`; GPT-5.6 Terra's place (still
  recommended to drop, still the user's call); Haiku 4.5's retirement. Also noticed, not
  changed: `scripts/wizard/providers.py` defines two `LLMProvider`s named `zai` (upstream's
  standalone GLM-5.3-Flash and the fork's home block), so any lookup keyed by name sees only
  the home block — which now carries GLM-5.3 Flash itself.

  **Prose copies no test reads** — `config.example.yaml`'s `QUICK START` comment and the xAI,
  DeepSeek and z.ai block comments, `sync-api-key-models.py`'s docstring, `providers.py`'s
  `description=` strings and comments, FORK.md's key table — updated for all three rolls.
  README names labs, not versions, for these three, and needed nothing. `.env.example`'s xAI,
  DeepSeek and z.ai lines are pinned and were updated. The stale fixture needed no
  regeneration: it never carried a Grok (its deliberate "retired" drift is the xAI flagship), so
  only `TestStaleFixture`'s pinned slug moved to `x-ai/grok-4.7`.

- **2026-09-30 — partial: tier 1 for Anthropic, tier 2 for OpenAI, tier 3 elsewhere. Two
  roster rolls (GPT-6.1 Sol in for GPT-5.6 Sol, GPT-6 Luna in for GPT-5.6 Luna); no Anthropic
  price changed.** Requested in words with the upstream sync of 37 commits, naming GPT-6 Astra
  and Claude Opus 5.5 ("make sure to add" them).

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture, with its price drift moved onto `openai/gpt-6.1-sol`, still
  yields exactly its four findings.

  **What the network reached.** `platform.claude.com/docs/en/about-claude/pricing.md`,
  `…/models/overview.md` and `…/models/sonnet-5-5/migration-guide.md` answer 200. Refused at
  the proxy (`http=000`): `openrouter.ai`, `developers.openai.com`, `platform.openai.com`,
  `openai.com`, `docs.x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `mistral.ai`,
  `docs.z.ai`. Web search was available and is how tier 2 was read.

  **GPT-6 Astra and Claude Opus 5.5 — present everywhere, as asked.** Both were already in
  every machine-read copy: the Anthropic block (`claude-opus-5-5`), the routed pairs
  (`anthropic/claude-opus-5.5`, `openai/gpt-6-astra`), the OpenAI home block (`gpt-6-astra`),
  `MODEL_PRICES`, `HOME_API_BUNDLES` and the stale fixture. Two prose copies no test reads were
  stale and are fixed: `providers.py`'s OpenRouter `description=` (what `make setup` prints)
  and its routed-pair comment both still said the Anthropic pair was "Fable 5.1 + **Opus 5**".
  FORK.md's roster prose had the same drift in three places ("Fable 5.1 is the one Claude that
  also gets an OpenRouter entry", "only Fable 5.1 is _also_ routed", the OpenRouter bullet
  omitting Opus 5.5 and Astra) and README's wizard line named neither half of either pair.

  **Anthropic — tier 1, all six verified, unchanged.** Fable 5.1 `$10/$50` (cache `$0.25`),
  Opus 5.5 `$4/$20` (`$0.20`, 0.05x), Opus 5 `$5/$25` (`$0.50`), Sonnet 5.5 `$2/$10`
  (`$0.20`), Sonnet 5 `$2/$10` (`$0.20`, footnote: the intro rate is now standard), Haiku 4.5
  `$1/$5` (`$0.10`). Ids match the overview. The overview labels Sonnet 5.5's thinking
  "Adaptive" rather than "Adaptive (always on)"; its migration guide still says
  `thinking.type.disabled` 400s and names `between_tools` as the lowest setting, so the
  bundle's always-on config stays correct. The routed `anthropic/claude-opus-5.5` is `$4/$20`
  on OpenRouter's page (search summary) — **corroborated**, unchanged.
  **Worth watching:** the overview gives Haiku 4.5's retirement as "not sooner than October 15,
  2026" and lists no successor. The bundle's only cheap Claude may go within weeks; the next
  pass should check the deprecations page before anything else.

  **GPT-6 Astra — tier 2, corroborated again, unchanged.** OpenAI's model and pricing pages
  (domain-scoped search) and `openrouter.ai/openai/gpt-6-astra` both state `$10 / $50`, cached
  input `$1.00`. `cache_hit: 1.0` is still not shipped, for the reason 2026-09-28 gave.

  **OpenAI — roster roll: GPT-6.1 Sol in, GPT-5.6 Sol out (home block and the routed pair).**
  `openai.com/index/introducing-gpt-6-1-sol` and `developers.openai.com/api/docs/models/gpt-6.1-sol`
  give the id `gpt-6.1-sol` at `$2 / $10` (cached `$0.10`); `openrouter.ai/openai/gpt-6.1-sol`
  gives `$2 / $10`, 1.05M context, 128K output. They agree exactly — **tier 2, corroborated**,
  slug included. This settles the 2026-09-28 queue's first item: GPT-6 Sol's disagreeing
  figures no longer matter, because 6.1 supersedes it. The roll is the mechanical one (new Sol
  in, previous Sol out); GPT-5.6 Sol's apparent `$4/$20` promotion leaves with it. The pair's
  reason is stronger, not weaker: Astra `$10/$50` beside Sol `$2/$10` is 5x apart.
  `TestFirstPartyKeyCoverage::test_the_paired_labs_route_both_halves` and the two wizard tests
  that name the doubled flagship now name `gpt-6.1-sol`.

  **OpenAI — roster roll: GPT-6 Luna in, GPT-5.6 Luna out (home block only).**
  `developers.openai.com/api/docs/models/gpt-6-luna` and `openrouter.ai/openai/gpt-6-luna` both
  state `$0.10 / $0.50` (cached `$0.01`) — **corroborated**. The cheap tier keeps only its
  latest, so this is mechanical. `max_tokens` stays at the bundle's 16000.
  **GPT-5.6 Terra stays** — there is no GPT-6 Terra (OpenAI's own community forum has a thread
  asking why). It is now dominated inside its own block: `$2 / $12` against GPT-6.1 Sol's
  `$2 / $10`, a generation older. Dropping it is a trim decision, not a roll, so it is left for
  the user; the recommendation is to drop it.

  **Discovery (step 2) — found, logged, not rolled.**
  - **Grok 4.7** (`x-ai/grok-4.7`, 2026-09-21): xAI's docs give `$2.20 / $6.60` (<200K), the
    OpenRouter summary `$2.00 / $6.00`. A disagreement is a stop. Still owed, third pass running.
  - **DeepSeek V4.1 Flash** (2026-09-10; #2 trending for coding on OpenRouter this week):
    DeepSeek's docs give `$0.14 / $0.28`, the OpenRouter summary `$0.02 / $0.60`. Stop. Note
    what DeepSeek's docs also say: the legacy id `deepseek-v4-flash` — the bundled home entry —
    is now **served by V4.1 Flash** and billed at the Flash price, which is the bundled
    `$0.14/$0.28`. The entry has become an alias in effect; its price is still right, its name
    is a version behind.
  - **Declined:** GPT-6.1 Sol Pro, GPT-6 Luna Pro, GPT-6 Astra Pro (reasoning-mode variants of
    bundled models); the `*-latest` aliases OpenRouter now lists for every OpenAI tier; Claude
    Mythos 5.1 (still limited availability); Solar Decide and Kev 4B (niche decision models).
  - **Pointers to watch:** Space Bunny Alpha tops OpenRouter's free and coding-trending boards —
    a cloaked codename, so note and wait. GLM 5.3 Flash trends for coding; a candidate cheaper
    z.ai sibling once it can be priced.

  **Still owed to a pass with tier-1 access**, in order: Haiku 4.5's retirement; GPT-6.1 Sol
  and GPT-6 Luna (read them off OpenAI's page); Grok 4.7; DeepSeek V4.1 Flash and the
  `deepseek-v4-flash` alias; DeepSeek V4 Pro's disagreeing entries; a routed discount for
  Gemini 3.8 Flash; Astra's `cache_hit`; Sonnet 5.5's `between_tools` as the disabled-state
  mapping; Terra's place in the OpenAI block.

  **Prose copies no test reads** — the `QUICK START` comment and OpenAI block comment in
  `config.example.yaml`, `sync-api-key-models.py`'s docstring, `providers.py`'s
  `description=` strings and comments, README (§2 bullet and wizard line) and FORK.md's roster
  prose — updated for both rolls and the Opus 5.5 drift. `.env.example`'s OpenAI line is
  pinned and was updated. Step 8 gates: `sync-api-key-models.py --dry-run` clean (with
  `OPENAI_API_KEY` + `OPENROUTER_API_KEY`: the rolled entries uncomment under their new names);
  `test_sync_api_key_models.py test_setup_wizard.py test_config_integrity.py
  test_audit_models.py test_model_price_fields.py test_pricing.py` — 303 passed.

- **2026-09-28 — partial: tier 1 for Anthropic, tier 2 for GPT-6 Astra, tier 3 elsewhere. One
  roster roll (Sonnet 5.5 in, Sonnet 4.6 out); no price changed.** Requested in words, naming
  Claude Opus 5.5, Claude Fable 5.1 and OpenAI's GPT-6 Astra, alongside the home-server repo
  fixes change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise.

  **What the network reached.** `platform.claude.com/docs/en/about-claude/pricing.md`,
  `…/models/overview.md` and `…/models/sonnet-5-5/{overview,migration-guide}.md` answer 200, as
  does `claude.com/pricing`. Refused at the proxy (`http=000`, fetch tool `EGRESS_BLOCKED`):
  `openrouter.ai`, `platform.openai.com`, `openai.com`, `developers.openai.com`, and the
  third-party pricing sites tried for corroboration (`yottalabs.ai`, `finout.io`,
  `aipricing.guru`). Web search was available and is how tier 2 was read.

  **Claude Fable 5.1 — tier 1, verified, unchanged.** Anthropic's pricing page: `$10 / $50`,
  cache hits `$0.25` ("priced at 0.025x the base input price"). Models overview: API id
  `claude-fable-5-1`, thinking "Adaptive (always on)", default effort `high`, 1M context, 128K
  output. The bundle's always-on config (adaptive + summarized in both toggle states) and its
  price block already match, in both synced sources. The routed slug
  `anthropic/claude-fable-5.1` was not re-read (OpenRouter unreachable); it was corroborated on
  2026-09-26.

  **Claude Opus 5.5 — tier 1, verified, unchanged.** `$4 / $20`, cache hits `$0.20` ("0.05x the
  base input price"); id `claude-opus-5-5`; thinking "Adaptive (always on)", default effort
  `medium`. Bundle matches, including the routed `anthropic/claude-opus-5.5` at `$4 / $20`.

  **GPT-6 Astra — tier 2, corroborated, unchanged.** Neither OpenAI's pages nor OpenRouter's could
  be loaded, so the figure was read through two domain-scoped searches whose summaries quote each
  page: `developers.openai.com` (model page `docs/models/gpt-6-astra`, pricing page) states
  "Standard pricing is $10 per million input tokens and $50 per million output tokens", cached
  input `$1.00`; `openrouter.ai/openai/gpt-6-astra` states `$10.00/M` input, `$50.00/M` output,
  cache read `$1.00/M`, 1.05M context, 128K output. They agree exactly, so the bundled
  `$10 / $50` on both `gpt-6-astra` (OpenAI home) and `openai/gpt-6-astra` (routed) stands.
  Neither entry carries a `cache_hit`, so Astra's cache reads are costed at the miss price, the
  documented conservative bound; adding `cache_hit: 1.0` is a candidate for a pass that can read
  the page directly. Long prompts (>272K input) bill at 2x input / 1.5x output for the whole
  request; the `price:` block carries the base tier, as for Grok.

  **Anthropic — roster roll: Claude Sonnet 5.5 in, Sonnet 4.6 out.** Released 2026-09-28 (its
  overview: "Latest. Released September 28, 2026"), id `claude-sonnet-5-5`, `$2 / $10`, cache
  hits `$0.20` (the usual 0.1x), 1M context, 128K output, retirement "not sooner than September
  28, 2027". The models overview now lists it as the current Sonnet. Per _Which models to keep_
  the roll is mechanical: Sonnet 5.5 joins, Sonnet 5 stays as the previous-generation pin, and
  Sonnet 4.6 leaves the bundle (it is still served; existing `config.yaml` files keep it). Its
  migration guide lists five breaking changes against Sonnet 5, and one decides the config:
  `thinking: {"type": "disabled"}` is **rejected** ("thinking.type.disabled is not supported for
  this model"). So it takes Fable 5.1's and Opus 5.5's always-on config (adaptive + summarized in
  both toggle states), not Sonnet 5's. Its new lowest setting, `thinking: {"type":
  "between_tools"}` (no up-front thinking; accepted at `high` effort or below), would be the
  closer match for the UI's "off" state, but nothing in this harness has been run against it —
  a follow-up, not shipped. The other four (forced `tool_choice` 400s, thinking blocks tied to
  the model and conversation, `computer_20251124` refused, advisor pairings) are the same
  exposure Opus 5.5 already carries in this bundle. Sampling parameters 400 on it; the entry sets
  none.

  **Discovery (step 2) — search-based, logged, not rolled.**
  - **GPT-6 Sol and GPT-6 Luna** (`gpt-6-sol`, `gpt-6-luna`; OpenAI post "Introducing GPT-6 Sol
    and Luna"; OpenRouter pages `openai/gpt-6-sol:batch`, `openai/gpt-6-sol-pro`). The bundled
    Sol is GPT-5.6. The evidence disagrees on price: one summary gives `$1.00 / $5.00`
    (apparently the `:batch` variant's page), the same summary says the price is 50% below
    GPT-5.6 Sol's promotional `$4 / $20`, which would be `$2 / $10`. A disagreement is a stop,
    so no roll; **needs a tier-1 read** before it replaces GPT-5.6 Sol in the OpenAI home block
    and the routed pair.
  - **GPT-6 Astra Pro / Sol Pro / Luna Pro** appear on OpenRouter; variants, not the flagship —
    declined, as `*-pro` tiers were before.
  - **Claude Mythos 5.1** is still "limited availability" (Project Glasswing) — declined, as on
    2026-09-26.

  **Still owed to a pass with tier-1 access**, in order: GPT-6 Sol/Luna above; Grok 4.7 and
  DeepSeek V4.1 Flash (2026-09-26); GPT-5.6 Sol's apparent `$4/$20` discount through 2026-11-21;
  DeepSeek V4 Pro's two disagreeing entries; a routed discount for Gemini 3.8 Flash; Astra's
  `cache_hit`; Sonnet 5.5's `between_tools` as the disabled-state mapping.

  **Prose copies no test reads** — `providers.py`'s `description=` and comments, the `QUICK START`
  comment and the Anthropic block comment in `config.example.yaml`, `sync-api-key-models.py`'s
  docstring, README's wizard line, and FORK.md's roster prose — updated for Sonnet 5.5.
  `.env.example`'s Anthropic line names families only and needed nothing. The stale fixture
  carries no direct Anthropic entry and was not touched. Step 8 gates:
  `sync-api-key-models.py --dry-run` clean (with a key: six Claudes, Sonnet 5.5 adaptive in both
  states); `test_sync_api_key_models.py test_setup_wizard.py test_config_integrity.py
  test_audit_models.py test_model_price_fields.py test_pricing.py` — 303 passed.

- **2026-09-26 — partial: tier 1 for Anthropic and Google, tier 2 for routed slugs, tier 3
  elsewhere. One uncallable slug fixed, two roster rolls, one discount added.** Requested in
  words alongside the scroll-back and cross-device-model change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**; `openrouter`
  is _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten catalog-less providers
  likewise. The stale fixture, regenerated for the new routed slugs, still yields exactly its
  four findings.

  **What the network reached.** New since the last three passes: `claude.com/pricing`,
  `platform.claude.com/docs/en/about-claude/pricing`, `…/models/overview` and
  `…/models/opus-5-5/{overview,migration-guide}` all answer 200, as does Google Cloud's
  `gemini-enterprise-agent-platform/generative-ai/pricing`. Still refused at the proxy
  (`http=000`, fetch tool `EGRESS_BLOCKED`): `openrouter.ai`, `platform.openai.com`,
  `openai.com`, `x.ai`, `docs.x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `mistral.ai`,
  `platform.moonshot.ai`, `alibabacloud.com`, `minimax.io`, `docs.z.ai`, `docs.bigmodel.cn`.
  Web search was available for tier 2.

  **Anthropic — tier 1, all six prices verified.** Fable 5.1 `$10/$50` (cache hit `$0.25`),
  Opus 5 `$5/$25` (`$0.50`), Opus 4.8 `$5/$25` (`$0.50`), Sonnet 5 `$2/$10` (`$0.20`),
  Sonnet 4.6 `$3/$15` (`$0.30`), Haiku 4.5 `$1/$5` (`$0.10`) — every figure, cache hits
  included, already matched the bundle.

  **Anthropic — roster roll: Claude Opus 5.5 in, Opus 4.8 out.** Anthropic's overview now
  leads with Opus 5.5 ("start with Claude Opus 5.5 for most workloads"): API id
  `claude-opus-5-5`, `$4/$20`, cache hit `$0.20` (0.05x), 1M context, 128K output, retirement
  "not sooner than September 22, 2027". Its migration guide says adaptive thinking is always
  on and `thinking: {"type": "disabled"}` is **rejected**, so it takes Fable 5.1's
  always-on config (adaptive + summarized in both toggle states), not Opus 5's. Per _Which
  models to keep_ the roll is mechanical: the new Opus joins, Opus 5 stays as the
  previous-generation pin, Opus 4.8 leaves. The wizard's Anthropic default moves to
  `claude-opus-5-5`. The routed half of Anthropic's pair moves with it — Fable 5.1 + Opus 5.5,
  `$10/$50` beside `$4/$20` — so the pair's reason (two tiers a factor of two or more apart)
  still holds.

  **Fixed — `anthropic/claude-fable-5-1` could not be called.** The 2026-09-02 pass flagged
  this slug as derived, not read, and asked for it to be re-checked first. OpenRouter spells
  Claude versions with a dot: its own `llms.txt` is titled "Anthropic: Claude Fable 5.1
  (anthropic/claude-fable-5.1)", its model page is `openrouter.ai/anthropic/claude-fable-5.1`,
  and the Respan gateway (`openrouter/anthropic/claude-fable-5.1`) and a public PR "read off the
  API" agree — **tier 2, corroborated**. Every other Claude on OpenRouter follows the same
  pattern (`claude-opus-4.8`, `claude-haiku-4.5`). Corrected to `anthropic/claude-fable-5.1`
  in both sources; `test_routed_claude_slugs_keep_openrouters_dotted_version` now pins the
  spelling, and the doubling checks compare `.` and `-` as equal instead of deriving one from
  the other. The routed Opus 5.5 is `anthropic/claude-opus-5.5` on the same evidence
  (OpenRouter's page URL, `$4/$20` there and on Anthropic's own list) — **corroborated**.

  **Google — tier 1 from Google Cloud's pricing page.** Gemini 3.6 Flash `$1.50/$7.50`,
  3.5 Flash-Lite `$0.30/$2.50`, 3.1 Pro Preview `$2/$12` (≤200K) all match. The page also
  lists **Gemini 3.7 Flash and 3.8 Flash**, both newer than the bundled 3.6. 3.8 Flash is GA
  since 2026-09-02, id `gemini-3.8-flash` per Google's own docs listing, OpenRouter slug
  `google/gemini-3.8-flash` (its page URL; **slug corroborated**). Rolled forward in both the
  Google home block and the routed slot; same `$1.50/$7.50` standard rate. The page states the
  introductory rate verbatim — "Gemini 3.8 Flash, Gemini 3.7 Flash, Gemini 3.6 Flash … are
  offered with introductory pricing of $0.75 / $3.75 … through December 31, 2026" — so the
  **home** entry carries `discount: {0.75, 3.75, until: 2026-12-31}`. The routed copy does
  **not**: a routed discount is read only off OpenRouter's promotions page, still
  unreachable. This closes the 2026-09-22 queue's item 2 by rolling past 3.6. Caveat worth
  one line: the page is Google Cloud's (Agent Platform), not `ai.google.dev`; global-endpoint
  list prices are the ones used, and they are the Gemini API's too as far as any source says.

  **Discovery (step 2) — search-based, logged, not rolled.** The catalog is unreachable, so
  these came from OpenRouter-scoped searches and **need a tier-1 read before they ship**:
  - **Grok 4.7** (`x-ai/grok-4.7`, released 2026-09-21, "succeeding Grok 4.6"). The xAI home
    block and routed slot are a generation behind until verified.
  - **DeepSeek V4.1 Flash** (`deepseek/deepseek-v4.1-flash`, 2026-09-10) — the home block's
    cheaper sibling is V4 Flash.
  - **Declined:** Qwen3.8 Max 0902 (a snapshot of the bundled model), Qwen3.8 Omni Flash and
    Max Prime (variants, not the flagship), GLM-5.3-Prime (a speed variant), Fireworks'
    Ember-1 (built on Kimi K3, not Moonshot's), the `*-latest` aliases (never bundled), and
    Anthropic's Claude Mythos 5 / 5.1 (listed under "Additional models", outside the Opus /
    Sonnet / Haiku / Fable lineup the roster rule names).
  Nothing newer surfaced for OpenAI, MiniMax, Mistral, Meta or NVIDIA.

  **Still owed to a pass with tier-1 access**, in order: Grok 4.7 and DeepSeek V4.1 Flash
  above; GPT-5.6 Sol's apparent `$4/$20` discount through 2026-11-21 (2026-09-22 item 1);
  DeepSeek V4 Pro's two disagreeing entries (item 3); a routed discount for Gemini 3.8 Flash
  if OpenRouter's promotions page shows one.

  **Prose copies no test reads** — `providers.py`'s `description=` strings, the `QUICK START`
  comment in `config.example.yaml`, `sync-api-key-models.py`'s docstring, and README §2 —
  updated for Opus 5.5 and Gemini 3.8 Flash, as is `.env.example`'s Gemini line. Step 8
  gates: `sync-api-key-models.py --dry-run` clean; `test_sync_api_key_models.py
  test_setup_wizard.py test_config_integrity.py test_audit_models.py test_model_price_fields.py
  test_pricing.py` — 302 passed.

- **2026-09-22 — partial, tier 2 for standard rates only. Provider pages still unreachable, so
  no `price:` or `discount:` block was edited. Machine half clean. Nine standard rates
  corroborated by search; three discount findings are owed to the next pass with egress.**
  Requested in words alongside the upstream sync (136 upstream commits, merge base 2026-09-15).

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**: every
  bundled slug it can check is still in its catalog and the two synced sources agree. It
  listed `openrouter` as _skipped_ (`Tunnel connection failed: 403 Forbidden`) and the ten
  catalog-less providers as skipped, which is the correct handling — unreachable is not drift.

  **Tier 1 unavailable, as on 2026-09-19 and 2026-09-20.** Every provider host is refused at
  the egress proxy rather than being slow: `curl` returns `http=000` for `openrouter.ai`,
  `www.anthropic.com`, `platform.openai.com`, `x.ai`, `ai.google.dev` and `api.deepseek.com`,
  the harness fetch tool returns `EGRESS_BLOCKED`, and `$HTTPS_PROXY/__agentproxy/status`
  shows `connect_rejected — gateway answered 403 to CONNECT (policy denial)` with a `noProxy`
  list carrying only package registries and the Anthropic API — no pricing or documentation
  host. **Unlike the previous two passes, web *search* was reachable**, so tier 2
  (corroboration) was available for standard rates where independent sources agreed exactly.

  **Standard rates corroborated — all nine agree with what the bundle already carries, so
  nothing was edited.** Claude Fable 5.1 `$10/$50`; Claude Opus 5 `$5/$25`; GPT-6 Astra
  `$10/$50`; Grok 4.6 `$2/$6` (the bundle carries the sub-200K rate, which is correct — the
  200K+ tier doubles and is a long-context surcharge, not a list price); Kimi K3 `$3/$15`;
  Qwen3.8 Max `$2/$6`; Gemini 3.6 Flash `$1.50/$7.50` **standard** (see the discount finding
  below); GPT-5.6 Sol `$5/$30` **standard** (likewise). Sources agreeing per model spanned
  independent domains (pricepertoken.com, benchlm.ai, cloudzero.com, layer3labs.io,
  costgoat.com, openrouter.ai listings among them).

  **Three findings, all owed to the next pass that has egress.** FORK.md is explicit that a
  discount never qualifies for the tier-2 fallback — only a standard rate does — so none of
  these was applied, and no `discount:` block was written from search results:

  1. **GPT-5.6 Sol looks discounted to `$4/$20` through at least 2026-11-21** and carries no
     `discount:` block in either synced source. If confirmed on OpenAI's own page, both the
     `openai-gpt-5.6-sol` home entry and `openrouter-gpt-5.6-sol` need a `discount:` with
     `until: 2026-11-21`; `price:` stays `$5/$30`, which is already correct.
  2. **Gemini 3.6 Flash looks to be on introductory pricing of `$0.75/$3.75` through
     2026-12-31**, reverting to the bundled `$1.50/$7.50` on 2027-01-01. Same treatment if
     confirmed: `price:` is already the standard rate, a `discount:` with
     `until: 2026-12-31` is what is missing.
  3. **DeepSeek V4 Pro's two entries disagree with each other and with every source read.**
     The home entry carries `$1.32/$3.96` and the routed entry `$0.44/$0.87`, while sources
     describe an off-peak/peak split (`$0.66/$1.98` off-peak, `$1.32/$3.96` peak) and an
     older flat `$0.435/$0.87`. The sources do **not** agree exactly, so tier 2 does not
     apply and nothing was changed. Resolve against DeepSeek's own page: decide whether the
     bundle prices peak (conservative, matches the `price:`-is-an-upper-bound rule) and make
     both entries say the same thing.

  **What was checked without network.** Step 1 roster/order: 44 priced entries, grouped
  Anthropic → OpenRouter → first-party home blocks → Ollama, unchanged by the sync. Step 7
  privacy markers: 16 OpenRouter entries, all carrying `(p)`; no home/Anthropic/Ollama entry
  wrongly carrying one; no price has reappeared in any `display_name`. Step 8 gates pass —
  `python3 scripts/sync-api-key-models.py --dry-run` is clean and
  `uv run pytest tests/test_sync_api_key_models.py tests/test_setup_wizard.py
  tests/test_config_integrity.py tests/test_audit_models.py` is 218 passed.

  **Not done, and owed to the next pass with egress:** step 2 (discovery — the OpenRouter
  catalog is the required starting point and it is unreachable), step 4 (slug verification
  against provider catalogs), and step 6's *verification* half. The three findings above are
  the concrete queue for that pass.

- **2026-09-20 — partial, tier 3. No provider page reachable, so no price was verified and
  none was edited. Machine half clean; roster and all four prose copies verified by eye.
  One documentation finding fixed: an OpenRouter example that told users to send their
  OpenAI key to OpenRouter.** Requested in words alongside the web_search/Camoufox change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift** — every
  bundled slug it can check is still in its catalog and the two synced sources agree. It
  listed `openrouter` as _skipped_ (`Tunnel connection failed: 403 Forbidden`), which is the
  correct handling: unreachable is not drift. The stale fixture still produces exactly its
  four findings (`--catalog scripts/fixtures/model_audit_stale_catalog.json`), so the audit
  tooling itself is still able to detect drift.

  **Tier 1 and tier 2 both unavailable — same wall as the 2026-09-19 pass, re-confirmed.**
  Every provider host is refused at the egress proxy rather than merely slow: `curl` returns
  `http=000` for `openrouter.ai`, `www.anthropic.com`, `platform.openai.com`, `x.ai` and
  `ai.google.dev`, and `$HTTPS_PROXY/__agentproxy/status` shows `connect_rejected — gateway
  answered 403 to CONNECT (policy denial)`. Its `noProxy` list carries only package registries
  and the Anthropic API — no documentation or pricing host. **Corroboration needs two
  independent sources reachable, so tier 2 is unavailable for the same reason tier 1 is.**
  No `price:` or `discount:` block was touched. Steps 2 (discovery), 4 (slug verification)
  and 6 (pricing) are **not done** and are owed to the next pass that has egress.

  **What was checked without network.** Step 1 roster/order and step 7 privacy markers: 16
  OpenRouter entries, all now carrying `(p)`, no home/Anthropic/Ollama entry wrongly carrying
  one. Step 3's machine half and the paired-lab rule (Anthropic Fable 5.1 + Opus 5, OpenAI
  GPT-6 Astra + GPT-5.6 Sol) pass. Step 8's gates pass:
  `python3 scripts/sync-api-key-models.py --dry-run` is clean and
  `tests/test_sync_api_key_models.py tests/test_setup_wizard.py tests/test_config_integrity.py tests/test_audit_models.py`
  is 218 passed.

  **The four prose copies no test reads — all four in sync, no drift.** Checked line by line
  against `HOME_API_BUNDLES`: `providers.py`'s `description=` strings, `config.example.yaml`'s
  `QUICK START` comment, `scripts/sync-api-key-models.py`'s `QUICK START` docstring, and
  `README.md`'s API-key auto-config bullet. All nine home lineups match
  (OpenAI Astra/Sol/Codex/Terra/Luna, xAI 4.6/4.3, Google 3.6 Flash/3.5 Flash-Lite/3.1 Pro,
  DeepSeek V4 Pro/Flash, Mistral Large 3/Medium 3.5/Small 4, Moonshot K3/K2.6,
  Qwen 3.8 Max/3.7 Plus, MiniMax M3/M2.7, z-ai GLM-5.3/GLM-4.5 Air).

  **One finding, fixed.** The `# Example: OpenRouter (OpenAI-compatible)` block near the
  bottom of `config.example.yaml` — a pattern illustration, outside the synced marker blocks
  and so invisible to every gate — carried three defects: `api_key: $OPENAI_API_KEY` against
  `base_url: https://openrouter.ai/api/v1`, a stale `google/gemini-2.5-flash-preview` slug,
  and no `(p)` marker. The key variable is the damaging one: a user copying the example sends
  an OpenAI key to OpenRouter and gets a 401 with nothing explaining it. Corrected to
  `openrouter-gemini-3.6-flash` / `$OPENROUTER_API_KEY` / `(p)`, matching the real routed
  entry. **No price was involved**, so this needed no provider page.

- **2026-09-19 — partial, tier 3. No provider page reachable, so no price was verified
  and none was edited. Machine half clean. One format finding fixed: the thinking-config
  example taught a form that 400s on every model in the bundle.** Requested in words
  alongside the large-PDF change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift** — every
  bundled slug it can check is still in its catalog and the two synced sources agree.
  It listed `openrouter` as _skipped_ (`Tunnel connection failed: 403 Forbidden`), which
  is the correct handling: unreachable is not drift.

  **Tier 1 and tier 2 both unavailable — recorded with evidence.** Every provider host
  is refused at the egress proxy, not merely slow: `curl -sS "$HTTPS_PROXY/__agentproxy/status"`
  reports `connect_rejected — gateway answered 403 to CONNECT (policy denial)` for
  `docs.anthropic.com:443`, `www.anthropic.com:443` and `openrouter.ai:443`, and the same
  403 came back for `platform.openai.com`, `x.ai`, `api-docs.deepseek.com` and `z.ai`.
  `WebFetch` is blocked on the same hosts (`EGRESS_BLOCKED`). The proxy's `noProxy` list
  carries only package registries and the Anthropic API — no documentation or pricing host.
  With no provider page **and** no secondary source reachable, tier 2 was unavailable too,
  so this pass is **tier 3 throughout: every price and every slug left exactly as shipped.**
  Nothing here is evidence that the roster is current — only that it is self-consistent.

  **The Anthropic block was cross-checked, but that is not a verification.** The six
  bundled entries agree exactly with a dated model table carried by the tooling in this
  environment (cached **2026-06-24**) — `claude-fable-5-1` $10/50, `claude-opus-5` $5/25,
  `claude-opus-4-8` $5/25, `claude-sonnet-5` $2/10, `claude-sonnet-4-6` $3/15,
  `claude-haiku-4-5` $1/5, with Fable 5.1's cache reads at $0.25 and the rest at 0.1x.
  The roster shape is also correct (Opus and Sonnet each keep last-4.x + current-5, Haiku
  and Fable latest only). That table is a **single cached source and is older than the
  tier-1 Anthropic verification already logged on 2026-08-20**, so it cannot upgrade
  anything — it is recorded only because agreement is worth knowing and disagreement
  would have been a finding.

  **Sonnet 5's introductory window is closed, and the bundle is already correct.** The
  2026-08-20 entry flagged the `$2/10` intro rate as running through **2026-08-31**; that
  date has passed. The entry carries `$2/10` as its standard `price:` with the comment
  "the launch 'introductory' rate is now the standard price" and no `until:`, so there is
  no expired `discount:` anywhere in the bundle — the only live discount (MiniMax M3)
  deliberately carries no end date. **No action owed**, but the next unrestricted pass
  should confirm $2/10 is still Anthropic's standard Sonnet 5 rate rather than an intro
  rate that quietly ended.

  **One finding, fixed.** The commented "Example: Anthropic Claude model (with extended
  thinking)" asserted that `budget_tokens` "is required by the Anthropic API when
  thinking.type=enabled" as a flat rule. It is required only on **pre-adaptive** models
  (the example names `claude-sonnet-4-20250514`, where it is correct); every Claude in the
  auto-model-config block is adaptive and **rejects that form with a 400**. A user copying
  the example onto a bundled model got a failure on the first request. The comment now
  names the boundary and points at `thinking: {type: adaptive}`. This is a format finding,
  which the audit owns independently of pricing — no page read was needed to establish it.

  **Still owed to the next unrestricted pass**, unchanged and now a month old: the four
  labs rolled forward on 2026-08-20 from corroborated secondary sources (Grok 4.6,
  Qwen3.8 Max, GLM-5.3, Mistral Medium 3.5) remain un-verified, with GLM-5.3's price the
  most provisional; and Sonnet 5's post-intro standard rate per the paragraph above.

- **2026-09-15 — partial. Anthropic re-verified at tier 1; every other provider's page
  still unreachable, nine standard rates corroborated unchanged, no price or roster
  edits. One prior log entry corrected, and the audit's own offline self-test found
  stale and fixed.** Requested in words alongside the upstream-sync change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**: every
  bundled slug it can check is still in its catalog and the two synced sources agree.
  `python3 scripts/sync-api-key-models.py --dry-run` uncomments the blocks cleanly
  (exit 0, no output), and `test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`, `test_model_price_fields.py` and
  `test_pricing.py` are green — **301 tests** (299 before, plus the two added below).
  No price sits in a `display_name` (`grep -nE 'display_name:.*\(\$[0-9]'` is empty on
  both synced sources), and every bundled `discount:` is a commented example only.

  **The stale fixture was itself stale, and nothing could fail for it.**
  `scripts/fixtures/model_audit_stale_catalog.json` is the whole offline proof that the
  audit still detects drift. Its `_comment` promises exactly four deliberate drifts with
  every other routed model matching `config.example.yaml`; in fact two routed models were
  missing — `anthropic/claude-opus-5` and `openai/gpt-6-astra`, i.e. the second half of
  each paired-lab routed entry — so the self-test emitted **6** findings, three of them
  `retired` for models nothing retired. `TestStaleFixture` asserted only that *some*
  finding appeared, so it stayed green. Both entries are restored at their configured
  prices ($5/$25 and $10/$50), the run is back to **4 findings, one per drift kind**, and
  two new asserts pin the shape: `test_the_fixture_drifts_from_the_config_only_where_it_means_to`
  (the only absent slug is `x-ai/grok-4.6`) and
  `test_the_fixture_reports_one_finding_per_deliberate_drift`. Both were confirmed red
  against the pre-fix fixture before the fix was kept.

  **Anthropic verified price by price (tier 1)** against
  `platform.claude.com/docs/en/about-claude/pricing`. All six bundled entries still match
  exactly, base *and* cache-read: Fable 5.1 $10/$50 (hit $0.25), Opus 5 $5/$25 (hit
  $0.50), Opus 4.8 $5/$25 (hit $0.50), Sonnet 5 $2/$10 (hit $0.20), Sonnet 4.6 $3/$15
  (hit $0.30), Haiku 4.5 $1/$5 (hit $0.10). The page still states in its own words that
  Sonnet 5's $2/$10 rate is the standard price and the September increase did not happen.
  Roster shape is unchanged and correct: Opus and Sonnet keep last-4.x + current-5 (Opus
  4.7 exists at $5/$25 and stays out as the third-oldest), Haiku and Fable keep only the
  latest, and **Mythos 5.1** is now on the page beside Mythos 5 — both still
  invitation-only (limited availability), so a plain `ANTHROPIC_API_KEY` cannot reach
  them and they stay out, same decision as 2026-08-20.

  **Every other provider's own page remains unreachable from this environment.** The
  egress proxy answers 403 on CONNECT for `openrouter.ai`, `platform.openai.com`,
  `ai.google.dev`, `docs.x.ai`, `api-docs.deepseek.com`, `mistral.ai`,
  `platform.moonshot.ai`, `platform.minimaxi.com` and `docs.z.ai`; `audit_models.py`
  lists openrouter as *skipped*, correctly and not as drift. This was re-checked through
  both available paths this pass — plain HTTPS and the fetch tool — and both are blocked
  identically, so tier 1 is genuinely unavailable rather than untried. Tier 2 was
  available, and **every standard rate it returned matches what is already shipped, so
  nothing was edited**:

  | Entry | Shipped | Corroborated |
  | ----- | ------- | ------------ |
  | GPT-6 Astra | $10 / $50 | $10 / $50 |
  | GPT-5.6 Sol | $5 / $30 | $5 / $30 standard |
  | Grok 4.6 | $2 / $6 | $2 / $6 base tier (2x above 200K) |
  | Kimi K3 | $3 / $15 | $3 / $15 |
  | Qwen3.8 Max | $2 / $6 | $2 / $6 |
  | GLM-5.3 | $1.4 / $4.4 | $1.4 / $4.4 |
  | Mistral Large 3 | $0.5 / $1.5 | $0.5 / $1.5 |
  | Nemotron 3 Ultra (OR) | $0.5 / $2.2 | $0.5 / $2.2 |
  | MiniMax M3 (list) | $0.6 / $2.4 | $0.6 / $2.4 |

  **GLM-5.3 is no longer the provisional one.** It was rolled forward on 2026-08-20 from
  trackers alone and flagged as the weakest figure in the bundle; a named trade outlet
  reporting the API launch at $1.4/$4.4 corroborates it independently at the shipped
  number for the second consecutive pass.

  **Correction to the 2026-09-12 entry.** That pass recorded a live promotion on
  **Gemini 3.6 Flash** — "$0.75/$3.75 through 2026-12-31, reverting to the shipped
  $1.5/$7.5 on 2027-01-01". That window belongs to **Gemini 3.8 Flash**, not 3.6: 3.8 is
  the model launched at an introductory $0.75/$3.75 through 2026-12-31 against a
  $1.50/$7.50 standard rate. The bundled Gemini 3.6 Flash entry has **no** live
  promotion, and the next unrestricted pass should not go looking for one on it. Nothing
  was shipped either way — a discount never qualifies for tier 2 — but the next pass
  would otherwise have spent its Google budget on the wrong model. The older entry is
  left as written, per *never rewrite an old entry*; this is the correction of record.

  **Two live promotions are still owed a tier-1 read, and one figure is still a stop.**
  - **GPT-5.6 Sol** — a 20% cut to $4/$20, reported as running at least through
    2026-11-21. Standard $5/$30 stays in `price:` either way (§17).
  - **Gemini 3.8 Flash** — $0.75/$3.75 through 2026-12-31 (see the correction above);
    it has an announced end date, so it is the strongest `discount:` + `until:`
    candidate the moment a provider page can be read.
  - **MiniMax M3 on OpenRouter is a stop for the second pass running.** The bundle
    carries $0.24/$0.96 against a $0.60/$2.40 list. One source again quoted $0.23/$0.96
    and another quoted $0.30/$1.20 ("permanent 50% off"). Three figures, no exact
    agreement, and a discount never qualifies for tier 2 regardless — the block was left
    exactly as shipped. This is still the first thing to check next pass.

  **Discovery (step 2) found the same four candidates and shipped none.** The reason is
  unchanged and is the reason of record from 2026-09-12: a new or rolled-forward entry
  needs a **verified** slug, and no provider catalog is reachable to confirm one.
  Shipping an id that 404s at runtime is worse than a roster a fortnight behind, and this
  pass deliberately did not overturn that three-day-old decision on evidence that has not
  improved. Owed to the next unrestricted pass, in priority order:
  - **Gemini 3.8 Flash** — now the best-evidenced of the four: slug `google/gemini-3.8-flash`
    (home id `gemini-3.8-flash`) appears on an OpenRouter model page, Google's own
    developer docs and Google's launch blog, and its **standard** rate $1.50/$7.50 is
    *identical* to the bundled Gemini 3.6 Flash's, so the roll-forward is a slug-and-label
    change with no price movement. Home block *and* the routed OpenRouter twin.
  - **DeepSeek V4.1 Flash** (2026-09-10) — rolls forward `deepseek-v4-flash`.
  - **GLM 5.3 Flash** (z-ai) — reported second most-used model on OpenRouter by weekly
    tokens; by the *acclaimed smaller sibling* rule a candidate beside GLM-5.3, not a
    replacement for it.
  - **Xiaomi MiMo-V2.5 and Tencent Hy3** — two labs the bundle does not carry at all.

  Nothing here is evidence that the roster is current — only that every figure it already
  ships is still the standard rate at least two independent sources state, that Anthropic
  is exactly right, and that the audit's own drift detector is honest again.

- **2026-09-12 — partial. Anthropic re-verified against the provider's own page;
  every other provider's page unreachable, ten labs' standard rates corroborated
  unchanged, no price or roster edits.** Requested in words alongside the
  upstream-sync change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**: every
  bundled slug it can check is still in its catalog and the two synced sources agree.
  The stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four
  drift kinds plus `new_candidate` — 6 findings. `python3
  scripts/sync-api-key-models.py --dry-run` uncomments the blocks cleanly, and
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green —
  **299 tests**. No price sits in a `display_name`
  (`grep -nE 'display_name:.*\(\$[0-9]'` is empty on both synced sources).

  **Anthropic verified price by price (tier 1)** against
  `platform.claude.com/docs/en/about-claude/pricing`. All six bundled entries still match
  exactly, base *and* cache-read: Fable 5.1 $10/$50 (hit $0.25), Opus 5 $5/$25 (hit
  $0.50), Opus 4.8 $5/$25 (hit $0.50), Sonnet 5 $2/$10 (hit $0.20), Sonnet 4.6 $3/$15
  (hit $0.30), Haiku 4.5 $1/$5 (hit $0.10). The page also now states in its own words
  that Sonnet 5's $2/$10 introductory rate **is** the standard price and the September
  increase will not happen — which is what `config.example.yaml`'s inline comment
  already says.

  **Every other provider's own page is unreachable from this environment** — the egress
  proxy answers 403 on CONNECT for `openrouter.ai`, `openai.com`,
  `platform.openai.com`, `ai.google.dev`, `x.ai`, `docs.x.ai`, `api-docs.deepseek.com`,
  `mistral.ai`, `platform.moonshot.ai`, `alibabacloud.com`, `platform.minimaxi.com` and
  `docs.z.ai`. `audit_models.py` therefore lists openrouter as *skipped*, correctly and
  not as drift. Tier 2 **was** available this time (web search reaches price trackers
  even where the provider host does not), and every standard rate it returned matches
  what is already shipped, so **nothing was edited**:

  | Entry | Shipped | Corroborated |
  | ----- | ------- | ------------ |
  | GPT-6 Astra | $10 / $50 | $10 / $50 |
  | GPT-5.6 Sol | $5 / $30 | $5 / $30 standard |
  | Grok 4.6 | $2 / $6 | $2 / $6 base tier |
  | Gemini 3.6 Flash | $1.5 / $7.5 | $1.5 / $7.5 standard |
  | DeepSeek V4 Pro | $1.32 / $3.96 | $1.32 / $3.96 peak |
  | Kimi K3 | $3 / $15 | $3 / $15 |
  | Qwen3.8 Max | $2 / $6 | $2 / $6 |
  | GLM-5.3 | $1.4 / $4.4 | $1.4 / $4.4 |
  | Mistral Large 3 | $0.5 / $1.5 | $0.5 / $1.5 |
  | MiniMax M3 | $0.6 / $2.4 | $0.6 / $2.4 standard |
  | Nemotron 3 Ultra (OR) | $0.5 / $2.2 | $0.5 / $2.2 |

  That closes the debt the 2026-08-22 pass left open: **Grok 4.6, Qwen3.8 Max, GLM-5.3
  and Mistral Medium 3.5 were all rolled forward on 2026-08-20 from corroborated
  sources and are now corroborated a second time, independently, at the same figures.**
  They are still not tier-1 verified; the labs' own pages remain unreachable.

  **Three live promotions were found and deliberately not shipped.** A discount never
  qualifies for tier 2 (*Where a price may come from*, condition 3), and spend bills at
  the standard rate either way (§17), so each is recorded here instead so the next
  unrestricted pass can read it off the provider's own promotions page:
  - **Gemini 3.6 Flash** — $0.75/$3.75 through 2026-12-31, reverting to the shipped
    $1.5/$7.5 on 2027-01-01. This one has an announced end date, so it is the strongest
    candidate for a `discount:` block **with** an `until:` once verified.
  - **GPT-5.6 Sol** — $4/$20, described as running at least through 2026-11-21.
  - **MiniMax M3** — a "permanent 50% off" taking $0.6/$2.4 to $0.3/$1.2 on MiniMax's
    own platform. Note this is *not* the OpenRouter promotion the bundle already carries
    on `openrouter-minimax-m3` ($0.24/$0.96, no `until:`); one tracker quoted
    OpenRouter's rate as $0.23/$0.96 rather than $0.24. A single disagreeing source is a
    stop, not an edit — the block was left exactly as shipped and this is the first
    thing to check next pass.

  **Discovery (step 2) found four candidates and shipped none**, for the same reason:
  a new entry needs a *verified* slug, and no provider catalog is reachable to confirm
  one. Shipping a model id that 404s at runtime is worse than a roster that is two weeks
  behind. Owed to the next unrestricted pass, in priority order:
  - **Gemini 3.8 Flash** (GA 2026-09-02) — a straight roll-forward of the bundled
    Gemini 3.6 Flash, home block *and* the routed OpenRouter twin.
  - **DeepSeek V4.1 Flash** (2026-09-10) — rolls forward `deepseek-v4-flash`.
  - **GLM 5.3 Flash** (z-ai) — reported as the **second** most-used model on
    OpenRouter by weekly tokens; by the *acclaimed smaller sibling* rule this is a
    candidate beside GLM-5.3, not a replacement for it.
  - **Xiaomi MiMo-V2.5 and Tencent Hy3** — two labs the bundle does not carry at all,
    both reported in OpenRouter's weekly top five. That is the trigger for an
    OpenRouter entry, and a home block if either ships a public API.

  Nothing here is evidence that the roster is current — only that every figure it
  already ships is still the standard rate at least two independent sources state.

- **2026-09-09 — partial. Anthropic fully verified against the provider's own page;
  every other provider unreachable and left exactly as shipped. Two prose fixes, no
  price or roster edits.** Requested in words alongside the upstream-sync change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**: every
  bundled slug it can check is still in its catalog and the two synced sources agree with
  each other. The stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four
  drift kinds plus the `new_candidate` shape — 6 findings. `python3
  scripts/sync-api-key-models.py --dry-run` uncomments the blocks cleanly, and
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`, `test_model_price_fields.py` and `test_pricing.py` are green —
  **299 tests**.

  **Anthropic block verified price by price (tier 1)** against
  `platform.claude.com/docs/en/about-claude/pricing` (the docs.claude.com URL now 302s
  there). All six bundled entries match exactly, base *and* cache-read:

  | Model | Config | Provider page |
  | ----- | ------ | ------------- |
  | Claude Fable 5.1 | $10 / $50, cache hit $0.25 | $10 / $50, cache hit $0.25 |
  | Claude Opus 5 | $5 / $25, cache hit $0.50 | $5 / $25, cache hit $0.50 |
  | Claude Opus 4.8 | $5 / $25, cache hit $0.50 | $5 / $25, cache hit $0.50 |
  | Claude Sonnet 5 | $2 / $10, cache hit $0.20 | $2 / $10, cache hit $0.20 |
  | Claude Sonnet 4.6 | $3 / $15, cache hit $0.30 | $3 / $15, cache hit $0.30 |
  | Claude Haiku 4.5 | $1 / $5, cache hit $0.10 | $1 / $5, cache hit $0.10 |

  All six slugs are current and none is on the deprecation list. Fable 5.1's 0.025x
  cache-read multiplier (the one model that does not use the standard 0.1x) is still the
  page's own footnote, and the config still carries the literal $0.25 rather than a derived
  one. Sonnet 5's window is settled, as recorded on 2026-09-07 — the page states the $2/$10
  launch rate "is now the standard price" and the September increase "will not occur".

  **Two roster decisions, both to change nothing.** The page now lists **Claude Opus 4.7**
  between the bundled 4.6-era and 4.8 entries; the bundle rule is *last 4.x + current 5*,
  which 4.8 already satisfies, so 4.7 stays out. **Claude Mythos 5.1** has appeared beside
  Mythos 5; both are marked limited availability (invitation-only via Glasswing), so a plain
  `ANTHROPIC_API_KEY` cannot reach either — the same reason Mythos 5 was declined on
  2026-08-20, recorded again here so the next pass does not re-litigate it.

  **Every other provider is tier 3: unreachable, so left exactly as shipped.** This
  environment's egress proxy refuses `openrouter.ai` (403 on CONNECT) and every first-party
  pricing page tried — x.ai, platform.openai.com, ai.google.dev, api-docs.deepseek.com,
  mistral.ai, platform.moonshot.ai, alibabacloud.com model-studio, platform.minimaxi.com,
  docs.z.ai. The audit correctly listed openrouter as *skipped* rather than as drift.

  **Tier 2 was unavailable, and that is the finding worth recording.** Exactly **one**
  secondary source was reachable (LiteLLM's `model_prices_and_context_window.json` on
  raw.githubusercontent.com), and tier 2 requires **two or more independent sources agreeing
  exactly**. One source cannot authorise a price, so nothing was changed from it. It is
  recorded here because a single source still **directs** the next pass: diffing the whole
  bundle against it flags **seven** entries, and these are where an unrestricted pass should
  start. Two have a plausible innocent explanation; the rest do not, and none was acted on.

  | Entry | Slug | Config | That one source | Note |
  | ----- | ---- | ------ | --------------- | ---- |
  | `openrouter-deepseek-v4-pro` | `deepseek/deepseek-v4-pro` | $0.44 / $0.87 | $1.32 / $3.96 | **Largest gap (~3x/4.5x).** Check first — if the source is right, this entry under-reports its spend badly. |
  | `openai-gpt-5.6-sol` | `gpt-5.6-sol` | $5.0 / $30.0 | $4.0 / $20.0 | Home block. Note the stale-catalog fixture deliberately drifts this same entry, so do not read the fixture as evidence either way. |
  | `openrouter-nemotron-3-ultra` | `nvidia/nemotron-3-ultra-550b-a55b` | $0.5 / $2.2 | $0.625 / $3.125 | |
  | `openrouter-llama-4-maverick` | `meta-llama/llama-4-maverick` | $0.2 / $0.8 | $0.2 / $0.696 | Output only; input agrees. |
  | `openrouter-minimax-m3` | `minimax/minimax-m3` | $0.6 / $2.4 | $0.3 / $1.2 | Probably the live promo rather than the list price — the config carries the standard rate with a separate `discount:` block, which is the correct shape. Confirm the promo is still running on OpenRouter's promotions page. |
  | `openrouter-gemini-3.6-flash` | `google/gemini-3.6-flash` | $1.5 / $7.5 | $0.75 / $3.75 | Same ratio as the Gemini intro window described in the 2026-09-02 entry; the config deliberately carries the post-window standard rate. |
  | `google-gemini-3.6-flash` | `gemini-3.6-flash` | $1.5 / $7.5 | $0.75 / $3.75 | The home half of the row above. |

  **Roster discovery (step 2) could not run for any lab but Anthropic** — it starts from the
  OpenRouter catalog, which is blocked. Nothing here is evidence that the non-Anthropic
  roster is current, only that it is self-consistent.

  **Two prose copies fixed — both in the set no test reads.**

  - `scripts/sync-api-key-models.py`'s `OPENROUTER_API_KEY` docstring line listed 13 of the
    15 routed models, missing **Claude Opus 5** and **GPT-6 Astra** — precisely the second
    half of each paired lab. `config.example.yaml`'s QUICK START comment had both, so the
    two prose copies had drifted apart, and the one that was wrong is the one a user reads
    while wondering what a key buys them. `TestFirstPartyKeyCoverage::test_the_paired_labs_route_both_halves`
    pins the *config*, which is why this stayed green while being wrong.
  - `README.md`'s §2 bullet still described OpenRouter as "a one-flagship-per-lab set",
    which has not been true since the paired-lab rule was written down. It now names both
    pairs.

  **Still owed to the next unrestricted pass**, in priority order: the seven rows in the
  table above, starting with DeepSeek V4 Pro; MiniMax M3's promo status; and the four labs
  rolled forward from corroborated sources on 2026-08-20 (Grok 4.6, Qwen3.8 Max, GLM-5.3,
  Mistral Medium 3.5), which remain un-verified against a provider page — GLM-5.3's price
  is still the most provisional of them.

- **2026-09-07 — partial. Anthropic fully verified against the provider's own page;
  every other provider unreachable. No roster or price edits.**
  Requested in words alongside a code change cycle.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift** — every
  bundled slug is still in the catalogs it can read, and the configured prices agree with
  themselves across the two synced sources. `python3 scripts/sync-api-key-models.py --dry-run`
  uncomments the blocks cleanly (exit 0), and the four regression suites
  (`test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_audit_models.py`) are green — 216 tests.

  **Anthropic block verified, price by price, against `docs.claude.com/en/docs/about-claude/pricing`
  (tier 1: the provider's own page).** All six bundled entries match exactly, base *and* cache:

  | Model | Config | Provider page |
  | ----- | ------ | ------------- |
  | Claude Fable 5.1 | $10 / $50, cache hit $0.25 | $10 / $50, cache hit $0.25 |
  | Claude Opus 5 | $5 / $25, cache hit $0.50 | $5 / $25, cache hit $0.50 |
  | Claude Opus 4.8 | $5 / $25, cache hit $0.50 | $5 / $25, cache hit $0.50 |
  | Claude Sonnet 5 | $2 / $10, cache hit $0.20 | $2 / $10, cache hit $0.20 |
  | Claude Sonnet 4.6 | $3 / $15, cache hit $0.30 | $3 / $15, cache hit $0.30 |
  | Claude Haiku 4.5 | $1 / $5, cache hit $0.10 | $1 / $5, cache hit $0.10 |

  Three things worth recording rather than just ticking:

  - **Sonnet 5's intro window is settled, and the config already says so.** The page now states
    that the $2/$10 launch rate "is now the standard price" and that "the previously scheduled
    increase to $3/$15 per million input/output tokens on September 1, 2026 will not occur."
    The bundle carries $2/$10 with no `discount:` block, which is the correct shape for a rate
    that became permanent — the 2026-08-10 pass made that edit and this pass confirms the
    provider followed through. **Nothing to do**, and specifically no discount to expire.
  - **Fable 5.1's cache-read multiplier is genuinely non-standard and is carried correctly.**
    The page footnotes it: Fable 5.1 and Mythos 5.1 cache at **0.025x** base input, "all other
    models use the standard 0.1x multiplier". The config's `cache_hit: 0.25` matches, and its
    inline comment already names the exception. This is the kind of entry a derived-from-the-rule
    edit would silently break by "correcting" it to $1.00.
  - **Mythos 5.1 has shipped and still stays out**, for the same reason Mythos 5 did: the page
    marks it *limited availability*, so an ordinary `ANTHROPIC_API_KEY` cannot reach it. Bundling
    it would put an entry in every install's picker that 404s for almost everyone.

  **Every other provider unverified — the network, not a judgement call.** Outbound HTTPS in this
  environment goes through an agent proxy that returns `403 Forbidden` on `CONNECT` for all of
  them: `openrouter.ai` (so `audit_models.py` reports its catalog unreachable, and it is *not*
  treated as drift), `api.openai.com`, `api.x.ai`, `api.deepseek.com`, `api.mistral.ai`,
  `api.moonshot.cn`, `dashscope.aliyuncs.com`, `api.minimax.chat` and `open.bigmodel.cn`.
  `api.anthropic.com` and `generativelanguage.googleapis.com` answer, but only with an
  authentication error — no key was used, and none should be.

  **Nothing was changed on the strength of a guess.** No provider figure could be read at tier 1,
  and a corroborating pass at tier 2 needs several independent sources this environment also
  cannot reach — so every non-Anthropic entry was **left alone**, per *Where a price may come
  from*, tier 3. A price that is wrong with confidence silences the next audit; a stale one does
  not.

  **Still owed to the next unrestricted pass**, carried forward from 2026-08-20 and unchanged by
  this one:
  - **Discovery (step 2) did not run at all.** It starts from the OpenRouter catalog, which was
    unreachable, so this pass cannot say whether any lab has shipped a new flagship since
    2026-09-06. That is the step no automated gate can substitute for — the 2026-08-20 pass found
    four labs a generation behind at once, by eye.
  - The four labs rolled forward on 2026-08-20 from corroborated sources (Grok 4.6, Qwen3.8 Max,
    GLM-5.3, Mistral Medium 3.5) remain **un-verified against a provider page**, with GLM-5.3's
    price still the most provisional of them.

- **2026-09-06 (second pass, same change-cycle run) — the doubling rule gains two named
  exceptions, and the roster grows by three: Opus 5 routed, GPT-6 Astra routed and direct.**
  Requested in words by the maintainer after reading the earlier pass. This one **changes both
  synced sources**, so it is a roster edit, not just a reading.

  **The rule that changed.** Step 3 used to say a lab is doubled by putting *its flagship* on
  OpenRouter. It now says that, plus: **Anthropic routes Fable 5.1 _and_ Opus 5, OpenAI routes
  GPT-6 Astra _and_ GPT-5.6 Sol.** The argument is the shape of those two labs' top tier — it is
  really two models a factor of two apart (`$10/$50` beside `$5/$25`, `$10/$50` beside `$5/$30`)
  — and either half alone fails an OpenRouter-only user invisibly: route only the dearer and
  every routed task bills at roughly twice what the cheaper sibling would have charged for most
  of it, route only the cheaper and the lab's best model is simply unreachable on that key. This
  is an exception about the *shape of a lab's top tier*, not a licence to route two of
  everything; a third entry in either pair needs the argument made again.
  `TestFirstPartyKeyCoverage::test_the_paired_labs_route_both_halves` and
  `test_a_paired_lab_routes_both_halves_from_its_own_home_block` pin both pairs by slug, so a
  roll-forward that upgrades one half and forgets the other fails loudly. The same edit records
  what was already true and undocumented: the routed slot need **not** be a flagship — Google
  routes Gemini 3.6 Flash and OpenAI also routes GPT-5.3 Codex under step 2's *acclaimed smaller
  sibling* rule, which stops being an anomaly the log keeps re-noting.

  **Claude Opus 5 on OpenRouter — price tier 1, slug tier 2.** `$5/$25` was read off Anthropic's
  own pricing table in the pass above, today, and OpenRouter passes the lab's list rate through
  (the existing Fable entry carries Anthropic's `$10/$50` unchanged). The slug
  `anthropic/claude-opus-5` is **corroborated, not verified**: OpenRouter is still refused at the
  egress proxy, so it comes from OpenRouter's own model page surfacing in search plus a second
  independent write-up. A wrong slug fails loudly at request time, which is why the weaker tier
  is acceptable here and would not be for the price.

  **GPT-6 Astra — added, which reverses the decline recorded twice, including in the pass
  directly above.** Both earlier passes declined it on **availability, not merit**: the rollout
  reaches a limited set of organizations, and sources today still say it is not generally
  available. That objection was raised in the report and the maintainer asked for it anyway, so
  it ships — but the reason it was declined has not gone away, and it is written here rather
  than lost: **an `OPENAI_API_KEY` whose organization is not yet in the rollout will fail at
  request time on `openai-gpt-6-astra`**, which reads as a broken config rather than a
  not-yet-enabled model. The routed copy (`openai/gpt-6-astra`) is the safer of the two, since
  OpenRouter brokers access. Price `$10/$50` corroborated from several independent sources that
  agree exactly on both numbers; the long-context tier above 272K input (`$20/$75`) is **not**
  modelled, consistent with how the bundle treats Grok 4.6's ≥200K tier — `price:` carries the
  base rate. The next pass that can reach OpenAI's own page should confirm both the rate and
  general availability, and drop the entry if GA has been abandoned.

  **Structure:** 41 → **44** bundled paid models, every one still carrying a `price:` block; 11
  marker blocks, unchanged. `scripts/audit_models.py` re-run after the edit — no drift, no price
  in any `display_name`, the two synced sources agree. `sync-api-key-models.py --dry-run` still
  a clean no-op. The five prose copies that no test reads were updated with the entries
  (`config.example.yaml`'s QUICK START, `providers.py`'s two `description=` strings, the sync
  script's docstring, `README.md`'s key bullet) and `.env.example`'s OpenAI comment, which
  `test_env_example_names_the_models_each_home_key_actually_enables` does read.

- **2026-09-06 (requested inside a change-cycle run that did not touch the bundle) — Anthropic
  re-verified at tier 1; no roster or price change; one genuinely new candidate (Gemini 3.8
  Flash) and two leads from 2026-09-05 re-checked and both still declined.** The pass was asked
  for in words, so it ran; the change it accompanied is a UI-visibility and upstream-sync
  change with no `price:`, `discount:` or provider-block edit in it. Nothing moved in either
  synced source. What the pass is worth is the three judgements below, each of which had a
  named condition attached to it yesterday and each of which was actually re-tested rather than
  assumed.

  **Reachability — unchanged and narrow.** `platform.claude.com` serves. `openrouter.ai`,
  `platform.openai.com`, `ai.google.dev`, `api-docs.deepseek.com`, `mistral.ai` and
  `docs.x.ai` are all refused at the egress proxy (`curl` returns 000; `WebFetch` returns
  `EGRESS_BLOCKED`), and `scripts/audit_models.py` reports the OpenRouter catalog as
  **skipped** (403 on CONNECT), correctly not as drift. Web search works, so tier 2 was
  available. Anthropic is therefore tier 1; every other lab is tier 2 or tier 3.

  **Machine half clean.** `scripts/audit_models.py` — no drift, no price in any `display_name`,
  the two synced sources agree. The stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift
  kinds (retired slug, moved list price, ended promo, started promo), so the audit itself is
  not silently broken. `sync-api-key-models.py --dry-run` is a clean no-op.

  **Anthropic — tier 1, all six entries re-read off the provider's own table today**, and all
  six match both synced sources: Fable 5.1 `$10/$50` (cache read `$0.25`), Opus 5 `$5/$25`
  (`$0.50`), Opus 4.8 `$5/$25` (`$0.50`), Sonnet 5 `$2/$10` (`$0.20`), Sonnet 4.6 `$3/$15`
  (`$0.30`), Haiku 4.5 `$1/$5` (`$0.10`). The `0.025x` cache-read exception is still stated on
  the page and still covers exactly Fable 5.1 and Mythos 5.1; the note making Sonnet 5's
  `$2/$10` permanent is still there. **Claude Mythos 5.1** stays out of the bundle for the
  unchanged reason: the page still marks it limited-availability, so a normal
  `ANTHROPIC_API_KEY` cannot reach it.

  **The offline steps were re-walked and the four prose copies still hold.** Step 3's copies
  that no test reads — `scripts/wizard/providers.py`'s `description=` strings,
  `config.example.yaml`'s `QUICK START` comment, `sync-api-key-models.py`'s docstring, and
  `README.md`'s _A big name's own key present_ bullet — all name exactly the lineups the
  provider blocks enable. This is the first pass since 2026-09-05 repaired them, so the value
  here is confirming they did not drift back rather than finding anything.

  **New candidate: Gemini 3.8 Flash (released 2026-09-02) — deferred, and it supersedes the
  3.7 Flash the last pass deferred.** Corroborated introductory `$0.75/$3.75` through
  2026-12-31, standard `$1.50/$7.50` from 2027-01-01. Deferred for exactly the reason 3.7 was:
  tier 2 forbids shipping a discount, so bundling it means carrying the post-window standard
  rate — which is **identical to the Gemini 3.6 Flash entry already shipped** — and
  over-reporting its real cost roughly 2x until 2027. Deferring costs one generation on the
  cheap tier and nothing else. Note for the next pass: the candidate to roll forward is now
  3.8, not 3.7; do not spend the pass re-litigating the older one.

  **GPT-6 Astra — re-checked against yesterday's named condition, decline stands.** The
  condition was confirmed general API access. It is still not met: sources today describe the
  rollout as reaching "a limited set of organizations", with Pro/Enterprise/Business Premium
  first and Plus and Business to follow, and one explicitly says Astra "is not yet generally
  available". Price re-corroborated unchanged at `$10/$50` (slug `gpt-6-astra`, long-context
  tier `$20/$75` above 272K input). A model a normal `OPENAI_API_KEY` cannot call fails at
  request time, which is worse than a generation-behind flagship, so the entry is not added.
  When general availability is confirmed this is a straight flagship roll-forward against
  GPT-5.6 Sol in both synced sources; it re-appears as a `new_candidate` until 2026-11-02 on
  its own.

  **GPT-5.6 Sol's discount lead — re-checked, still not shipped, and now with the reason
  sharper.** Sources today agree on the figure `$4/$20` and on its start date (2026-08-21) but
  **disagree on what it is**: one describes a permanent price cut, another a promotion running
  "at least through 2026-11-21". Corroboration requires agreement on the figure *and* leaves a
  discount out of tier 2 entirely, so both readings land in the same place — the entry keeps
  its verified-as-standard `$5/$30` in both copies, which is the conservative direction because
  spend is billed at the standard rate either way (§17). This is the same stop the DeepSeek V4
  Pro disagreement gets, for the same reason.

  **Still owed to the next unrestricted pass**, in priority order: whether GPT-5.6 Sol's
  `$4/$20` is a cut or a promo (it is the only one where a wrong call changes a shipped
  number), DeepSeek V4 Pro's peak rate, GPT-6 Astra's general availability, the Gemini 3.8
  Flash roster decision, and MiniMax M3's OpenRouter promo status — unchecked since 2026-08-22,
  because OpenRouter has been unreachable for every pass since. Google also remains the one lab
  whose OpenRouter double is a cheaper sibling rather than its flagship.

- **2026-09-05 (fourth pass, requested inside a change-cycle run) — Anthropic re-verified at
  tier 1; the four figures owed since 2026-08-20 finally corroborated and all four match what
  ships; no config change.** This is the first pass in this environment with a working **web
  search**, so tier 2 was actually available — the three earlier passes today had a reachable
  provider page for Anthropic and nothing else at all, which is why they could only leave every
  other lab alone. Nothing changed in either synced source; the value of the pass is that four
  entries stopped being provisional and two new flagships were judged rather than missed.

  **Reachability.** `platform.claude.com` serves (`docs.claude.com` 302s to it). `openrouter.ai`,
  `www.anthropic.com`, `ai.google.dev` and `developers.openai.com` are all refused at the egress
  proxy, and `scripts/audit_models.py` reports the OpenRouter catalog as **skipped** (403 on
  CONNECT), correctly not as drift. Anthropic is therefore tier 1; every other lab is tier 2
  (independent sources that agree exactly) or tier 3 (left alone).

  **Machine half clean.** `scripts/audit_models.py` — no drift, no price in any `display_name`,
  the two synced sources agree. The stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift
  kinds, so the audit itself is not silently broken. `sync-api-key-models.py --dry-run` is a
  clean no-op.

  **Anthropic — tier 1, all six entries re-read off the provider's own table today.** Fable 5.1
  `$10/$50` (cache read `$0.25`), Opus 5 `$5/$25` (`$0.50`), Opus 4.8 `$5/$25` (`$0.50`),
  Sonnet 5 `$2/$10` (`$0.20`), Sonnet 4.6 `$3/$15` (`$0.30`), Haiku 4.5 `$1/$5` (`$0.10`) —
  every figure matches both synced sources. Fable 5.1's `0.025x` cache-read exception is still
  stated as an exception on the page, and the note making Sonnet 5's `$2/10` permanent is still
  there. **Claude Mythos 5.1** now appears on that table and **stays out of the bundle** for the
  same reason Mythos 5 does: limited availability, so a normal `ANTHROPIC_API_KEY` cannot reach
  it.

  **The four corroborated-from-2026-08-20 figures are now corroborated a second time, by a
  different pass, from different sources — and all four match what ships.** Grok 4.6 `$2/$6`
  (base tier; the ≥200K-token tier is `$4/$12`, and the bundle deliberately carries the base
  rate), Qwen3.8 Max `$2/$6`, GLM-5.3 `$1.4/$4.4`, Mistral Medium 3.5 `$1.5/$7.5`. Also
  re-confirmed: Gemini 3.1 Pro `$2/$12` (the one figure the 2026-09-02 pass changed), Kimi K3
  `$3/$15`, GPT-5.6 Sol `$5/$30`. None of these is verified — the labs' own pages are still
  unreachable — but each is now two independent corroborations apart from the entry that shipped
  them, which is the strongest state this environment can reach.

  **One disagreement, so nothing moved: DeepSeek V4 Pro.** The bundle ships `$1.32/$3.96` (home,
  peak, with off-peak `$0.66/$1.98` noted in the comment) and `$0.44/$0.87` on OpenRouter. The
  sources read this pass do **not** agree with each other: one states `$1.74/$3.48` as the
  standard rate, another the off-peak `$0.66/$1.98` that matches the shipped comment exactly.
  Two sources that differ mean the price is unknown, which is a stop rather than a judgement
  call — entry left exactly as shipped, and named here so the next pass that can open DeepSeek's
  own page starts with it.

  **Two new candidates, both declined this pass, with the condition that would reverse each.**

  - **GPT-6 Astra (OpenAI, announced 2026-09-03, slug `gpt-6-astra`, `$10/$50` corroborated).**
    Declined **for now on availability, not on merit**: the rollout is staged — API access had
    not opened broadly at the time of this pass — which is the same rule that keeps Mythos out
    of the Anthropic block. A model a normal `OPENAI_API_KEY` cannot call is worse than a
    generation-behind flagship, because it fails at request time. When general API access is
    confirmed this is a straight flagship roll-forward against GPT-5.6 Sol in both synced
    sources, and it re-appears as a `new_candidate` until 2026-11-02 on its own.
  - **Gemini 3.7 Flash (released 2026-08-13, standard `$1.50/$7.50`, introductory `$0.75/$3.75`
    through 2026-12-31).** Deferred again, for the same reason the 2026-09-02 pass gave and now
    with the figures corroborated: tier 2 forbids shipping a discount, so bundling it would mean
    carrying the post-window standard rate and over-reporting its real cost roughly 2x until
    2027. Its standard price is identical to the Gemini 3.6 Flash entry already shipped, so the
    only thing deferring costs is a generation on the cheap tier. Still needs a pass that can
    read Google's own page.

  **A lead, deliberately not acted on: GPT-5.6 Sol may be discounted.** Secondary sources
  describe a promotional `$4/$20` through 2026-11-21 against the verified-as-standard `$5/$30`.
  A discount never qualifies for corroboration, so nothing was shipped; the entry keeps its
  standard rate, which is the conservative direction. Check it on the next pass that can reach
  OpenAI's page.

  **Still owed to the next unrestricted pass**, in priority order: DeepSeek V4 Pro's peak rate
  (the disagreement above), GPT-6 Astra's API availability, the GPT-5.6 Sol promo, the Gemini
  3.7 Flash roster decision, and MiniMax M3's OpenRouter promo status — still unchecked, since
  OpenRouter has now been unreachable for every pass since 2026-08-22. Google also remains the
  one lab whose OpenRouter double is a cheaper sibling rather than its flagship.

- **2026-09-05 (third pass, requested on its own) — Anthropic re-verified at tier 1; no roster
  or price change, but three documentation drifts found and fixed, one of them a real one.**
  Run because it was asked for. The two earlier passes today both concentrated on prices; this
  one worked the *offline* steps properly — roster and order (step 1), first-party key coverage
  (step 3), slugs (step 4) and the privacy marker (step 7) — which is where the findings were,
  because those steps need no network and had been the ones deferred whenever the egress proxy
  blocked a pass.

  **Reachability unchanged.** `docs.claude.com` serves; `openrouter.ai`, `platform.openai.com`,
  `api.x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `mistral.ai`, `platform.moonshot.ai`,
  `platform.minimaxi.com`, `docs.z.ai` and `www.alibabacloud.com` are all refused at the proxy.
  Anthropic verified at tier 1, every other lab **tier 3: left alone, logged unreachable**. No
  tier-2 corroboration was possible either — that needs two independent reachable sources and
  there were none.

  **Anthropic — all six entries still match, re-read today.** Fable 5.1 `$10/$50` (cache read
  `$0.25`), Opus 5 `$5/$25` (`$0.50`), Opus 4.8 `$5/$25` (`$0.50`), Sonnet 5 `$2/$10` (`$0.20`),
  Sonnet 4.6 `$3/$15` (`$0.30`), Haiku 4.5 `$1/$5` (`$0.10`), parsed from the provider's own
  table and compared field by field against both synced sources. Fable 5.1's `0.025x` cache-read
  exception and Sonnet 5's now-permanent `$2/10` both still hold.

  **Structural steps, all clean.** Provider order is Anthropic → OpenRouter → OpenAI, xAI,
  Google, DeepSeek, Mistral, Moonshot, Qwen, MiniMax, z-ai, exactly as step 1 requires. Every
  home flagship is doubled on OpenRouter (`minimax/minimax-m3` ↔ `MiniMax-M3` modulo case, as
  allowed). All 13 OpenRouter entries carry `(p)` and no direct or home entry does. The machine
  half reports no drift and no price in any `display_name`.

  **Three drifts in the prose, found by reading the seven coverage places against the roster.**

  1. **`.env.example` advertised a model the fork does not carry.** Its `MISTRAL_API_KEY` line
     read *Large 3 / Medium 3.5 / **Small 3***, while the bundle carries `mistral-small-2603`
     as **Mistral Small 4** — and `config.example.yaml`, `providers.py`, the sync script's
     docstring and the README all say Small 4. The 2026-08-20 roll-forward updated four places
     and missed the fifth. Nothing failed: the key worked, the block uncommented, and the only
     symptom was a user reading a name that does not exist here. **Now pinned** —
     `TestFirstPartyKeyCoverage::test_env_example_names_the_models_each_home_key_actually_enables`
     compares every home key's comment against the display names that key enables, allowing only
     a lab prefix every model in the block repeats to be abbreviated away.
  2. **The OpenRouter legend documented a display-name price marker that §17 deleted.** It
     described `($A/B → $C/D*)` as a marker on these names and told the reader the starred pair
     is the discounted price — but prices left display names entirely, which is what the machine
     audit's `price_in_display_name` check now enforces. A reader following that legend goes
     looking for a number that is not there. Replaced with a pointer to the `price:` /
     `discount:` blocks that actually carry it.
  3. **The same legend advertised a 76%-off promotion on a model that is no longer bundled.** It
     named *GLM-5.2 ($1.15/3.6 → $0.28/0.87\*, 76% off) as of 2026-08* — but the 2026-08-20 pass
     rolled GLM-5.2 out for GLM-5.3 and deliberately did **not** carry the discount across, since
     a promotion is quoted for a specific model. So the file promised a discount on a model it
     does not ship. The legend now names the one live promo in the bundle, MiniMax M3
     (`$0.6/2.4` standard, `$0.24/0.96` discounted), and says an ended promo means deleting the
     `discount:` block rather than editing a name.

  A fourth was noted and **left alone**: the Volcengine Coding Plan *example* block still shows
  `glm-5.2`. It is an illustration of configuring a third-party gateway rather than a bundled
  entry, and whether that plan now serves GLM-5.3 cannot be checked from here — changing it
  would be inventing a fact, which is the one thing this pass is not allowed to do.

  **Still outstanding for the next unrestricted pass**, unchanged from this morning: tier-1
  verification for the four labs rolled forward on 2026-08-20 from corroborated sources (xAI
  Grok 4.6, Qwen3.8 Max, GLM-5.3, Mistral Medium 3.5), discovery for every non-Anthropic lab,
  and — newly — **whether MiniMax M3's OpenRouter promotion is still running**. It carries no
  `until:` because none was announced, so nothing expires it on its own; if it has ended, the
  bundle is advertising a price nobody is being offered, which is the exact failure the other
  two legend drifts were.

  **Regression gate green.** `python3 scripts/sync-api-key-models.py --dry-run` uncomments
  cleanly and `tests/test_sync_api_key_models.py tests/test_setup_wizard.py
  tests/test_config_integrity.py tests/test_audit_models.py` pass. The bundle is unchanged at
  **40** paid models; no price, slug, or roster entry moved.

- **2026-09-05 (second pass, requested with the upstream sync of 14 commits) — Anthropic re-verified at tier 1; no drift, no roster change.**
  Run because it was asked for, not because anything reported drift. The sync it rides with
  touches no model block, no `price:`, and no `discount:`, so it is not itself evidence about
  the roster; this pass exists to answer the request, and it re-read the one provider the
  network can reach rather than quoting the earlier line of the same day.

  **Machine half clean.** `python3 scripts/audit_models.py` reports **no drift**: every bundled
  slug still resolves, the two synced sources agree with each other, and no price has crept back
  into a `display_name`. Ten providers are listed as *skipped, no machine-readable catalog*
  (covered by the manual steps), and `openrouter` as *catalog unreachable* — reported as skipped,
  not as drift, exactly as the job is meant to.

  **Reachability — one authoritative page, everything else refused.** `docs.claude.com` resolves
  and serves; every other host tested is refused at the egress proxy with `CONNECT tunnel failed,
  response 403` (`openrouter.ai`, `www.anthropic.com`, `api.openai.com`, `platform.openai.com`,
  `ai.google.dev`, `api-docs.deepseek.com`, `api.x.ai`, `mistral.ai`, `qwen.ai`, `z.ai`,
  `www.deepseek.com`, plus `huggingface.co` and `api.together.xyz` as would-be secondary
  sources). So **tier 2 was not available either** — corroboration needs two independent
  reachable sources and there were none — and every lab but Anthropic is **tier 3: left alone,
  logged unreachable**. No price was carried from memory.

  **Anthropic — all six bundled entries match the provider's own table, in both synced sources.**
  Read from <https://docs.claude.com/en/docs/about-claude/pricing> on 2026-09-05: Fable 5.1
  `$10/$50` (cache read `$0.25`), Opus 5 `$5/$25` (`$0.50`), Opus 4.8 `$5/$25` (`$0.50`),
  Sonnet 5 `$2/$10` (`$0.20`), Sonnet 4.6 `$3/$15` (`$0.30`), Haiku 4.5 `$1/$5` (`$0.10`).
  `config.example.yaml` and `scripts/wizard/providers.py::MODEL_PRICES` agree with the page and
  with each other on all six pairs and all six cache rates, including Fable 5.1's documented
  `0.025x` cache-read exception. Sonnet 5 still carries a plain `$2/10` with no `discount:`
  block, which is right: the page shows the introductory rate as the standing price.

  **Discovery (step 2) — nothing to add, and one deliberate omission re-confirmed.** The page's
  Claude line-up is Fable 5.1 / Mythos 5.1 / Fable 5 / Opus 5 / Opus 4.8 / 4.7 / 4.6 / 4.5 /
  Sonnet 5 / 4.6 / 4.5 / Haiku 4.5 / 3.5. The bundle already carries the newest of each family
  plus the last 4.x of Opus and Sonnet, which is the roster shape the rule asks for. **Mythos 5.1
  stays out** for the same reason Mythos 5 did — the page marks it *limited availability*, so an
  ordinary `ANTHROPIC_API_KEY` cannot reach it, and bundling a model a user's key is refused for
  is worse than omitting it. No other lab could be checked for new flagships, so **discovery is
  outstanding for every non-Anthropic lab** and is what the next unrestricted pass should start
  from — including the four labs rolled forward from corroborated sources on 2026-08-20
  (xAI Grok 4.6, Qwen3.8 Max, GLM-5.3, Mistral Medium 3.5), which remain un-verified at tier 1.

  **Regression gate green.** `python3 scripts/sync-api-key-models.py --dry-run` uncomments
  cleanly, and `tests/test_sync_api_key_models.py tests/test_setup_wizard.py
  tests/test_config_integrity.py tests/test_audit_models.py` pass (213 tests). The bundle is
  unchanged at **40** paid models.

- **2026-09-05 (requested with the run-pricing-snapshot change) — Anthropic re-verified at tier 1; no drift, no roster change.**
  Run because it was asked for. The change shipped alongside it persists each run's prices
  (FORK.md §17) and **adds no model entry and changes no price**, so it is not itself evidence
  about the roster — but it does raise the cost of a *wrong* bundled price, since a price is now
  captured onto every run that uses it and stops being correctable by editing `config.yaml`
  after the fact. That is the reason this pass verified rather than deferring to the day's
  earlier line.

  **Reachability — one authoritative provider, the rest blocked.** `docs.claude.com` is
  reachable, so **Anthropic was verified at tier 1** off its own pricing page. Everything else
  is refused at the egress proxy (`openrouter.ai`, `www.anthropic.com`, `api.openai.com`,
  `platform.openai.com`, `api.deepseek.com`, `api.x.ai` all fail to connect), so every other
  lab is **tier 3: left alone, logged unreachable**. No price was carried from memory and no
  corroborated (tier 2) figure was accepted this pass.

  **Anthropic — all six bundled entries match the provider's own table, in both synced sources.**
  Read from <https://docs.claude.com/en/docs/about-claude/pricing> on 2026-09-05:
  Fable 5.1 `$10/$50` (cache read `$0.25`), Opus 5 `$5/$25` (`$0.50`), Opus 4.8 `$5/$25`
  (`$0.50`), Sonnet 5 `$2/$10` (`$0.20`), Sonnet 4.6 `$3/$15` (`$0.30`), Haiku 4.5 `$1/$5`
  (`$0.10`). `config.example.yaml` and `scripts/wizard/providers.py::MODEL_PRICES` agree with
  each of those and with each other. Two things specifically re-checked because they are the
  ones that rot: **Fable 5.1's cache-read rate is `0.025x` its input price, not the usual
  `0.1x`** — the page carries a footnote saying so, and the bundle's `cache_hit: 0.25` is
  correct with a comment naming the exception; and the **Sonnet 5 introductory window**, which
  the page confirms was made permanent (the scheduled 2026-09-01 rise to `$3/$15` "will not
  occur"), matching the bundle's plain `$2/10` with no `discount:` block.

  **Slugs verified at tier 1 too.** All six bundled ids appear as **Active** on
  <https://docs.claude.com/en/docs/about-claude/model-deprecations>: `claude-fable-5-1`,
  `claude-opus-5`, `claude-opus-4-8`, `claude-sonnet-5`, `claude-sonnet-4-6`,
  `claude-haiku-4-5`. Note that `claude-opus-4-8` and `claude-sonnet-4-6` are **not** on the
  models-overview page — that page lists the current generation only — so the deprecations
  table is the right surface to check a retained previous-generation pin against; reading the
  overview alone would look like two retired slugs.

  **Mechanical half: clean.** `python3 scripts/audit_models.py` reports **no drift**, with the
  ten catalog-less labs and `openrouter` listed as skipped. `openrouter` is skipped because its
  catalog is unreachable (`Tunnel connection failed: 403 Forbidden`), so its silence is **not**
  evidence that the routed roster is current — unchanged from the earlier pass, and the reason
  no OpenRouter entry was touched.

- **2026-09-05 (requested with the sidebar scroll fix) — mechanical half only; no model config touched, no roster change.**
  Run because it was asked for. The change shipped alongside it (FORK.md §35, the sidebar chat
  list's `scrollMargin`, plus the folder create-and-file path) is entirely frontend and **adds no
  model entry and no price**, so it is no evidence at all about the roster. Nothing here supersedes
  the 2026-09-04 tier-1 pass below; this line exists so the next reader has a date rather than an
  inference.

  **Reachability — worse than 2026-09-04.** `openrouter.ai` is refused at the egress proxy
  (`Tunnel connection failed: 403 Forbidden`), so the audit lists it as *skipped* rather than
  reporting every routed slug retired — the property `TestUnreachableProvider` exists to protect.
  No tier-1 verification was attempted for any lab: with no model or price touched, re-deriving an
  unchanged roster through a blocked proxy buys nothing the previous day's pass does not already
  say.

  **Mechanical half: clean.** `python3 scripts/audit_models.py` reports **no drift** — every
  bundled slug still in its provider's catalog and every configured price matching, with the ten
  catalog-less labs and `openrouter` listed as skipped. Because `openrouter` is skipped, its
  silence is **not** evidence that the OpenRouter roster is current. The audit's own regression
  test still works: `--catalog scripts/fixtures/model_audit_stale_catalog.json` surfaces all four
  drift kinds (retired slug, moved list price, ended promo, started promo) with a suggested diff
  for each, and `cd backend && uv run pytest tests/test_audit_models.py` is green (67 passed with
  the guidance checker alongside it).

- **2026-09-04 (requested with the local-subagent-parallelism change) — Anthropic re-verified at tier 1; no drift, no roster change.**
  Run because it was asked for, not because anything moved: the change shipped alongside it
  (FORK.md §34, GPU-residency admission for local subagents) touches `subagent_runtime` and the
  Ollama sync and **adds no model entry and no price**, so it is not itself evidence about the
  roster. The previous pass was the day before; this one exists to say so with a date rather than
  to re-derive it.

  **Reachability — unchanged from 2026-09-03.** `platform.claude.com` answers (200), so Anthropic's
  own pricing and model-overview pages were read directly — **tier 1**. Everything else is still
  refused at the egress proxy: `openrouter.ai` (403 at CONNECT, and the audit job's catalog fetch
  fails the same way), `platform.openai.com`, `api.x.ai`, `mistral.ai`, `ai.google.dev`, `z.ai`,
  `api.deepseek.com` and `www.anthropic.com` all return 000. No blocked lab's price was touched.

  **Mechanical half: clean.** `scripts/audit_models.py` reports **no drift**, with `openrouter`
  listed as *skipped* (catalog unreachable) — so, again, its silence is **not** evidence the
  OpenRouter roster is current. The stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift kinds
  (retired slug, moved list price, ended promo, started promo), so the audit itself is still
  working. `sync-api-key-models.py --dry-run` is a clean no-op.

  **Tier 1 — Anthropic, read off `platform.claude.com`, and it had not moved.** All six bundled
  entries match the provider's own table exactly: Fable 5.1 ($10/$50, cache $0.25), Opus 5 and
  Opus 4.8 ($5/$25, cache $0.50), Sonnet 5 ($2/$10, cache $0.20), Sonnet 4.6 ($3/$15, cache $0.30),
  Haiku 4.5 ($1/$5, cache $0.10). All six slugs (`claude-fable-5-1`, `claude-opus-5`,
  `claude-opus-4-8`, `claude-sonnet-5`, `claude-sonnet-4-6`, `claude-haiku-4-5`) are present on the
  models-overview page. The roster shape also still holds: Opus and Sonnet each carry their last
  4.x beside the current 5, Haiku and Fable carry only the latest, and the page shows nothing newer
  than what is bundled (Opus 4.7/4.6/4.5 and Fable 5 are all *older* than what is carried).

  **Discovery (step 2) — one pointer, deliberately not acted on.** OpenRouter's trending and
  ranking boards are the required source and are blocked, so this half was a web-search sweep only.
  It surfaced nothing new for a bundled lab — GPT-5.6 Sol, MiniMax-M3 and GLM-5.3-Flash are all
  already carried (the last as `glm-5.3-flash` in the Coding Plan block) — and one lab the bundle
  does not carry at all: **Poolside**, whose *Laguna XS 2.1* (33B-A3B coding agent, 256K context)
  appeared in a cost-efficiency collection. A collection listing is not the trending board and a
  search summary is not sustained third-party usage, so per *What "critically acclaimed" means
  here* this is **a pointer, not an entry**. Re-check it against the ranking surfaces on the first
  pass that can reach `openrouter.ai`.

- **2026-09-03 (upstream sync) — Anthropic re-verified at tier 1; no drift, no roster change.**
  Run as the model-audit step of an upstream sync (53 upstream commits merged). The merge
  itself touched no model config — `config.example.yaml`'s only change was prose comments on
  `context_window` and the summarization fraction trigger — so this pass is evidence about the
  roster only through what the network could reach today, not through the sync.

  **Reachability.** `platform.claude.com` answers (200; `docs.claude.com` 301→it), so Anthropic's
  own pricing page was read directly — **tier 1**. Everything else is still refused at the egress
  proxy: `openrouter.ai` (403 at CONNECT, `EGRESS_BLOCKED` through WebFetch), and `api.x.ai`,
  `platform.openai.com`, `www.anthropic.com`, `docs.anthropic.com`, `mistral.ai`, `ai.google.dev`,
  `z.ai`, `deepseek.com` all return 000. Web **search** is available but was used only for the
  discovery sweep below; no blocked lab's price was changed on it this pass.

  **Mechanical half: clean.** `scripts/audit_models.py` reports **no drift** (openrouter correctly
  _skipped_ as unreachable, so its silence is again **not** evidence the OpenRouter roster is
  current); the stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`)
  still surfaces all four drift kinds (retired slug, moved price, ended promo, started promo);
  no entry carries a price in its `display_name`; the two synced sources still agree;
  `sync-api-key-models.py --dry-run` is a clean no-op. Bundle is still **41** paid models, each
  priced.

  **Tier 1 — Anthropic, read off `platform.claude.com`, and it had not moved.** All six bundled
  entries match the provider's own table exactly, slugs and cache rates included: Fable 5.1
  ($10/$50, cache $0.25), Opus 5 and Opus 4.8 ($5/$25, cache $0.50), Sonnet 5 ($2/$10, cache
  $0.20), Sonnet 4.6 ($3/$15, cache $0.30), Haiku 4.5 ($1/$5, cache $0.10). The page confirms
  Sonnet 5's $2/$10 launch-introductory rate is now the **standard** price (the scheduled
  1 Sep rise to $3/$15 will not happen) — the config already ships it as standard with the
  "introductory rate is now the standard price" note, so nothing to change. The Opus/Sonnet
  "last 4.x + current 5" shape still holds (Opus 4.7/4.6/4.5 exist but stay out; Sonnet 4.5/4
  retired). Mythos 5.1 is limited-availability (glasswing) and Fable 5 is the older sibling —
  neither belongs in a general bundle.

  **Discovery — noted, not added.** Web search flagged two Sept-2026 releases from labs the
  bundle already carries: **Gemini 3.8 Flash** (2026-09-02, newer than the bundled
  `gemini-3.6-flash`) and a **Qwen3.8** refresh. Both are candidates a proper discovery diff
  would raise, but adding either needs a verified slug (step 4) and a tier-1/tier-2 price, and
  Google's and Qwen's own pages plus the OpenRouter catalog are all egress-blocked this pass.
  Left out deliberately; owed to the next unrestricted pass.

  **Still owed to the next unrestricted pass**, in priority order: the OpenRouter roster and every
  promo/discount on it (catalog unreachable all pass), the Gemini 3.8 Flash / Qwen3.8 discovery
  decisions above, and the corroborated non-Anthropic figures from prior passes that no tier-1
  page has confirmed since.

- **2026-09-02 — process change, not a roster pass. No model, price or slug was touched.**
  The audit gained a **discovery** step (FORK.md, *Auditing the model list*, step 2) and a
  definition of *critically acclaimed* (OpenRouter's own rankings and trending surfaces, named
  and dated here; a cloaked codename like `ox-alpha` is a pointer to watch, never an entry).
  `scripts/audit_models.py` gained the matching `new_candidate` finding: newer than the lab's
  newest bundled entry, non-variant, three per lab, expiring 60 days after release so a declined
  candidate cannot become an un-closable weekly issue.

  **The discovery half could not be exercised live.** This environment's proxy refuses
  `openrouter.ai` (403 on CONNECT), so the audit reported openrouter as _skipped_ — correctly —
  and no candidate could be raised. Discovery is therefore covered only by `TestNewCandidates`,
  which injects its own clock. **Owed to the next unrestricted pass:** run
  `python3 scripts/audit_models.py` with the catalog reachable and work whatever `new_candidate`
  findings it raises; that is the first real test of the check, and the first chance to see
  whether the three-per-lab cap and the 60-day window are the right numbers. The offline half was
  clean (no price in any display name, the two synced sources agree), and the stale fixture still
  produces all four drift kinds.

- **2026-09-02 — requested pass. Anthropic verified at tier 1 and it had moved; three tier-2
  corrections elsewhere.** Run because the user asked for an audit. This is the first pass since
  2026-08-20 with **any** authoritative page reachable, and the first ever with a working
  secondary-source channel, so tier 1 and tier 2 were both open — unlike the two previous passes,
  which were tier 3 throughout.

  **Reachability.** `docs.claude.com` / `platform.claude.com` answer (200), so Anthropic's own
  pricing and model-overview pages were read directly — tier 1. Everything else is still refused
  at the egress proxy: `openrouter.ai` (403 at CONNECT, and `EGRESS_BLOCKED` through WebFetch),
  `api.x.ai`, `platform.openai.com`, `www.anthropic.com`, `docs.mistral.ai`, `ai.google.dev`,
  `docs.z.ai`, `platform.deepseek.com`, `platform.moonshot.cn`, `www.alibabacloud.com`, and the
  trackers `artificialanalysis.ai` / `llmpricecheck.com` all return 000. Web **search** was
  available, so figures for the blocked labs could be corroborated across independent sites —
  tier 2 — rather than left untouched.

  **Mechanical half: clean.** `scripts/audit_models.py` reports no drift (openrouter correctly
  _skipped_, so its silence is again **not** evidence the OpenRouter roster is current); the
  stale-fixture self-test still surfaces all four drift kinds; no entry carries a price in its
  `display_name`; `sync-api-key-models.py --dry-run` leaves `config.example.yaml` byte-identical
  (md5 unchanged). The gate (`test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`) is green at **192 passed**, plus
  **185 passed** across `test_model_price_fields.py`, `test_pricing.py`, `test_model_ids.py`
  and `test_model_factory.py`. The bundle is still **41** paid models, every one priced.

  **Tier 1 — Anthropic, read off the provider's own page, and the roster moved.**
  Opus 5 / Opus 4.8 ($5/$25, cache $0.50), Sonnet 5 ($2/$10, cache $0.20), Sonnet 4.6 ($3/$15,
  cache $0.30) and Haiku 4.5 ($1/$5, cache $0.10) all match what is shipped, slugs included, and
  the Opus/Sonnet "last 4.x + current 5" shape still holds (Opus 4.7 exists but is the
  third-oldest, so it stays out). Two things changed:

  - **Claude Fable 5 → Claude Fable 5.1** (`claude-fable-5` → `claude-fable-5-1`, direct **and**
    its OpenRouter twin). The _Fable keeps only the latest_ rule fires mechanically: 5.1 is the
    current model, 5 is listed under "Legacy models (still available)". Price is unchanged at
    $10/$50, thinking is still **adaptive, always on** (so the `when_thinking_disabled` branch
    must stay on adaptive — an explicit `type: disabled` still 400s), and max output is 128K, so
    `max_tokens: 32000` is unaffected.
  - **Fable's cache-read rate is no longer 0.1x.** Anthropic's pricing page states cache hits and
    refreshes on Fable 5.1 and Mythos 5.1 are priced at **0.025x** the base input price — $0.25/MTok,
    not the $1.00 the 0.1x multiplier every other Claude uses would give. `cache_hit` was corrected
    from `1.0` to `0.25` in both synced sources. This is the kind of drift no test can see: the old
    value was well-formed and 4x too high.

  **Sonnet 5's introductory window closed by becoming permanent**, which is the second of the two
  endings FORK.md step 5 warns about. The page's own note now reads that the $2/$10 rate announced
  as introductory through 2026-08-31 *is* the standard price and the scheduled increase to $3/$15
  will not occur. The bundle already carried $2/$10 with no `discount:` block, so nothing changed —
  recording it so the next pass does not go looking for an expiry that no longer exists.

  **`anthropic/claude-fable-5-1` is the one slug in this change set that could not be verified.**
  OpenRouter is unreachable, so the routed twin's id was derived by the documented rule
  (`provider/` + the tier-1-verified Claude API id), the same mapping `anthropic/claude-fable-5`
  already followed. The home block is the verified half; **re-check the routed half first on the
  next unrestricted pass.** Leaving the twin on Fable 5 was the alternative and was rejected: it
  breaks the doubling rule and `TestFirstPartyKeyCoverage` with it, and would ship the flagship a
  generation behind to exactly the users who hold only an `OPENROUTER_API_KEY`.

  **Tier 2 — three corrections, corroborated across independent sources.** Each was read from
  several sites that had to look separately and that agree exactly on both numbers; none was read
  off the lab's own page, so all three are named here for the next pass to verify.

  | Entry                   | Was                             | Now                              | What agreed                                                                 |
  | ----------------------- | ------------------------------- | -------------------------------- | --------------------------------------------------------------------------- |
  | `mistral-small-latest`  | "Mistral Small 3", $0.10/$0.30  | `mistral-small-2603`, "Mistral Small 4", $0.15/$0.60 | Artificial Analysis, Gate.AI, TokenCost, Design for Online, AI Pricing Guru, CloudZero |
  | `qwen3.7-plus`          | $0.40/**$1.20**                 | $0.40/**$1.60**                  | VentureBeat's launch figure, genbuzz, MLQ, Alibaba Model Studio doc listings   |
  | `gemini-3.5-flash-lite` | $0.30/**$1.20**                 | $0.30/**$2.50**                  | Artificial Analysis, eesel, BenchLM, costgoat — agreeing across two separate searches |

  **The Mistral Small entry was the alias trap firing a second time**, in the same file, on the
  same lab. `mistral-small-latest` had moved on to **Mistral Small 4** (shipped 2026-03-16) while
  the entry's name still said "Small 3" and its price still said $0.10/$0.30 — the name, the slug
  and the price describing three different things, which is precisely why the 2026-08-20 pass
  pinned `mistral-medium-latest` to `mistral-medium-3-5`. It is now pinned to `mistral-small-2603`
  (the OpenRouter slug minus its prefix, matching the `mistral-large-2512` convention already in
  the bundle) and priced at Small 4's rate, which is 1.5x the old input and **2x** the old output.
  **No `*-latest` alias remains in the bundle.** Any future entry that reaches for one is
  re-introducing a drift this fork has now had to fix twice.

  **The four labs rolled forward on 2026-08-20 from corroborated sources are still not verified,
  but all four re-corroborated cleanly** against a different set of sources this pass: Grok 4.6
  $2/$6, Qwen3.8 Max $2/$6, GLM-5.3 $1.40/$4.40, Mistral Medium 3.5 $1.50/$7.50 — every figure
  matching what is shipped. Also re-corroborated and unchanged: GPT-5.6 Sol $5/$30, Terra $2/$12,
  Luna $0.20/$1.20, GPT-5.3 Codex $1.75/$14, Kimi K3 $3/$15, Kimi K2.6 $0.95/$4.00, Grok 4.3
  $1.25/$2.50, Mistral Large 3 $0.50/$1.50, Gemini 3.1 Pro $2/$12, MiniMax M3 list $0.60/$2.40,
  MiniMax M2.7 $0.30/$1.20, Nemotron 3 Ultra $0.50/$2.20. No lab had shipped a new flagship since
  the last roster edit — GPT-5.6 Sol, Grok 4.6, Kimi K3 and DeepSeek V4 Pro are all current.

  **DeepSeek's home prices are right, and the reason is worth writing down.** DeepSeek introduced
  peak/off-peak pricing at 16:00 UTC on 2026-08-16, off-peak being half of peak. The bundle's
  `deepseek-v4-pro` $1.32/$3.96 and `deepseek-v4-flash` $0.44/$1.32 are the **peak** rates — the
  conservative upper bound FORK.md step 5 asks for — with off-peak at $0.66/$1.98 and $0.22/$0.66.
  A pass that finds the lower pair quoted somewhere should not "correct" the entry down.

  **Tier 3 — left exactly as shipped, and why.** Each of these is a suspicion, not a figure:
  no authoritative page, and no two independent sources agreeing exactly.

  - **`deepseek/deepseek-v4-pro` on OpenRouter ($0.44/$0.87) is the likeliest stale price in the
    bundle, and it is the top item owed.** That pair is DeepSeek's *pre-2026-08-16* rate
    ($0.435/$0.87) to the cent, and the lab has since raised list by roughly 1.5x–2.3x. But an
    OpenRouter entry bills at **OpenRouter's** rate, OpenRouter sets its own margins, and its page
    is exactly what cannot be reached — so the figure is unknown rather than wrong, and guessing it
    would be the wrong-with-confidence failure the rule exists to prevent.
  - **MiniMax M3's OpenRouter discount** still ships at $0.24/$0.96. Search results describe the
    live promo as $0.30/$1.20 ("permanent 50% off" the $0.60/$2.40 list, which does match the
    configured `price:`). A **discount never qualifies for tier 2**, so it was not touched — but if
    that reading is right, the header is advertising a promo price nobody gets, which is the exact
    symptom FORK.md calls out. Re-read OpenRouter's promotions page first thing next pass and
    either correct it or delete the block.
  - **Llama 4 Maverick** output: shipped $0.80, one source reported $0.696. Single source, and
    OpenRouter's routed output price varies by upstream provider. Left alone.
  - **GLM-4.5 Air**: shipped $0.20/$1.10, one aggregator reported "from $0.13"/$0.85 — a
    cheapest-provider figure, not a list price. Left alone.

  **Roster judgements deferred again, deliberately.** Both were deferred on 2026-09-01 for reasons
  that still hold, and neither is a price question:

  - **Gemini 3.7 Flash still supersedes the bundled Gemini 3.6 Flash.** The roll-forward rule moves
    a lab's *flagship*; Google's flagship is Gemini 3.1 Pro (still current), and 3.6 Flash is a
    cheaper sibling, so the rule does not fire. And 3.6 Flash's shipped $1.50/$7.50 is confirmed as
    the correct **standard** rate — the $0.75/$3.75 both Flash models bill at today is an
    introductory window through 2026-12-31, and an intro rate is a discount, so it cannot be
    shipped from secondary sources. A pass that can read Google's own page should decide whether to
    roll 3.6 → 3.7 and add the `until: 2026-12-31` discount block that would then expire itself.
  - **Google is still the one lab whose OpenRouter double is a cheaper sibling** (Gemini 3.6 Flash)
    rather than its flagship, so "every flagship doubled home + OpenRouter" does not hold for it.
    `TestFirstPartyKeyCoverage` passes because it only requires *some* home model to be doubled.
  - **`glm-4.5-air` is two generations behind its own block's flagship** (GLM-5.3), and z.ai now
    ships a **GLM-5.3-Flash** at roughly $0.15/$0.50 that would be the better cheap pick. Not
    changed: the sibling slug could not be enumerated off z.ai's own model list, and FORK.md is
    explicit that a sibling id must be read off the lab's list rather than derived — which is how
    `glm-5.2-air` got invented in the first place.

  **Step 2's seven copies were read by eye and all seven now agree.** The three machine-checked
  ones (`config.example.yaml` marker blocks, `HOME_API_BUNDLES`, `PROVIDERS`) and the four no test
  parses (`providers.py`'s `description=` strings, `config.example.yaml`'s `QUICK START` comment,
  `sync-api-key-models.py`'s `QUICK START` docstring, the README §2 bullet) were each updated for
  Fable 5.1 and Mistral Small 4. Every key is still documented in `.env.example`, no home block is
  a lone flagship, and Meta Llama + NVIDIA Nemotron remain the only routed-only labs.

  **Still owed to the next unrestricted pass**, in priority order: the OpenRouter slug
  `anthropic/claude-fable-5-1`; `deepseek/deepseek-v4-pro`'s routed price; MiniMax M3's promo; the
  three tier-2 corrections above; the four labs carried since 2026-08-20; and the two Google
  roster judgements.

- **2026-09-01 (conversation scroll-back change) — mechanical half green; tier-1 verification
  impossible this pass, so no figure was touched.** Run because the user asked for a full audit
  alongside a frontend-only change set (message-list scroll ownership, and carrying a
  conversation's per-thread model onto an edit fork). That change touches **no** `models:` entry,
  `price:` or `discount:` block, so the roster was not in scope on its own merits.

  **Reachability: worse than the previous passes — nothing was reachable.** `openrouter.ai` is
  still refused at the egress proxy (403 at CONNECT), and this time so is every provider page
  tried directly, `docs.anthropic.com` and `platform.openai.com` included (blocked by the egress
  proxy; `curl` returns 000, `WebFetch` returns `EGRESS_BLOCKED`). So **tier 1 was not available
  for any provider**, and the previous passes' habit of at least re-reading Anthropic's own page
  could not be repeated. Nothing in the roster was re-priced or re-slugged: FORK.md's rule is
  verify or corroborate, never recall, and neither tier was open.

  **Mechanical half: clean.** `scripts/audit_models.py` reports no drift (openrouter correctly
  _skipped_, not drift — so its silence is **not** evidence the OpenRouter roster is current); the
  stale-fixture self-test still surfaces all four drift kinds (retired slug, moved list price,
  promo ended, promo started); the `price_in_display_name` grep over both sources prints nothing;
  `sync-api-key-models.py --dry-run` leaves `config.example.yaml` byte-identical (md5 unchanged).
  The regression gate (`test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`, `test_audit_models.py`) is green at **192 passed**, and the full
  backend suite at **14735 passed, 86 skipped**.

  **Step 2's seven copies were read by eye, and all seven agree.** The four that no test parses —
  `scripts/wizard/providers.py`'s `description=` strings, `config.example.yaml`'s `QUICK START`
  comment, `sync-api-key-models.py`'s `QUICK START` docstring, and the README §2 bullet — plus the
  three machine-checked ones (`config.example.yaml` marker blocks, `HOME_API_BUNDLES`,
  `.env.example`) all name the same lineups: six Claudes direct; thirteen routed; and nine home
  blocks (OpenAI 4, xAI 2, Google 3, DeepSeek 2, Mistral 3, Moonshot 2, Qwen 2, MiniMax 2, z-ai 2)
  with Meta Llama and NVIDIA Nemotron left routed-only. **No prose drift found this pass** — unlike
  2026-08-26, which found the QUICK START comment three roster rolls behind.

  **One lead for the next pass that has network, deliberately not applied.** Web _search_ works in
  this environment even though page fetches do not, and its results for **MiniMax M3 on
  OpenRouter** disagree both with the bundle and with each other: the bundle carries `$0.6/2.4`
  list with a 60%-off `discount:` of `$0.24/0.96`, while search results variously report a
  permanent **50%** discount (`$0.30/1.20` against the same `$0.60/2.40` list), a current
  `$0.23/0.96`, and a cheapest-provider `$0.255`. The list price corroborates; the _discount_ does
  not, and FORK.md is explicit that a discount never qualifies for the corroboration fallback —
  only a standard rate does. Sources that contradict each other would not clear that bar anyway.
  **Re-read OpenRouter's promotions page for `minimax/minimax-m3` first** on the next pass that can
  reach it; if the discount really is 50%, both synced sources need the new figures.

- **2026-08-31 (ComfyUI-on-by-default change) — mechanical half only; no model config touched, no
  figure changed.** Run because the accompanying change set was asked to "run the tests from FORK.md
  including the model audit". The change itself is media/tooling (`config.example.yaml`'s `media`
  tool entries, launch provisioning, a models CLI, a frontend button); it touches **no** `models:`
  entry, `price:` or `discount:` block, so the roster was not in scope on its own merits.

  **Reachability: unchanged and still limited.** `openrouter.ai` is refused at the egress proxy
  (403 at CONNECT), which is the only machine-readable catalog in the bundle — `audit_models.py`
  correctly reports it as _skipped_ rather than as drift, so **its "no drift detected" is not
  evidence the OpenRouter roster is current**. Every other provider is documented as having no
  machine-readable catalog and is covered by the manual pass.

  **Mechanical half: clean.** `scripts/audit_models.py` reports no drift (with the skip above); the
  stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still
  surfaces all four drift kinds; the `price_in_display_name` grep over both sources prints nothing;
  `sync-api-key-models.py --dry-run` leaves the file byte-identical on an empty env. The regression
  gate (`test_audit_models.py`, `test_sync_api_key_models.py`, `test_setup_wizard.py`,
  `test_config_integrity.py`) is green at **192 passed**, and the full backend suite at **14684
  passed, 87 skipped**.

  **No tier-1 pass was re-run.** The 2026-08-30 entry below is one day old, covered the same
  reachability, and read all six Claude entries off Anthropic's own page; re-deriving an unchanged
  roster a day later is exactly the cost FORK.md says not to pay. The next pass that has a reason to
  run (drift reported by the weekly job, or a change that touches the bundle) should still start from
  that entry's open items, not from this one.

- **2026-08-30 (upstream sync) — Anthropic re-verified at tier 1; DeepSeek's peak/off-peak split
  settled enough to explain the shipped figure, and the "make the two halves agree" instruction
  retired as wrong; no price or roster change.** Run because it was asked for, alongside the
  upstream merge of 32 commits (which touched `config.example.yaml`'s model section, so the bundle
  was in scope either way).

  **Reachability: unchanged from the last pass.** `platform.claude.com` answers, so all six Claude
  entries were read straight off Anthropic's own pricing page. Every other provider host is refused
  at the egress proxy — `openrouter.ai` (403 at CONNECT, which `audit_models.py` correctly reports
  as _skipped_ rather than as drift), plus `www.anthropic.com`, `platform.openai.com`,
  `ai.google.dev`, `api-docs.deepseek.com`, `docs.z.ai`, `docs.x.ai` and `platform.moonshot.ai`.
  General web **search** was available and carried the tier-2 work below; fetching the pages it
  surfaced was itself blocked, so those rest on search results, not on the pages.

  **Mechanical half: clean.** `scripts/audit_models.py` reports **no drift**; the stale-fixture
  self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four
  drift kinds; the `price_in_display_name` grep over both sources prints nothing;
  `sync-api-key-models.py` enables the `anthropic` block on a dry run against a copy and leaves the
  file byte-identical on an empty env. The regression gate (`test_sync_api_key_models.py`,
  `test_setup_wizard.py`, `test_config_integrity.py`, `test_audit_models.py`,
  `test_model_price_fields.py`, `test_pricing.py`) is green at **275 passed**.

  **Anthropic: verified, no change.** All six bundled Claudes match the provider's table exactly —
  Fable 5 `$10/50`, Opus 5 `$5/25`, Opus 4.8 `$5/25`, Sonnet 5 `$2/10`, Sonnet 4.6 `$3/15`, Haiku 4.5
  `$1/5` — as do all six 0.1x cache-read rates. Sonnet 5's `$2/10` is still stated as the standard
  price with the September 1 increase cancelled, which is what the entry's comment already says. The
  roster shape is correct as-is: the page now lists Opus 4.8/4.7/4.6/4.5 and Sonnet 4.6/4.5, and the
  last-4.x rule keeps exactly Opus 4.8 and Sonnet 4.6; Haiku and Fable keep only their latest, and
  Mythos 5 stays out (still limited-availability). Two page changes worth noting and _not_ acting on:
  **fast mode** now prices Opus 5 / 4.8 at `$10/50`, and Claude 4.7-and-later use a tokenizer that
  produces ~30% more tokens for the same text. Neither is a per-token rate change — fast mode is an
  opt-in premium the bundle does not request, and a tokenizer shifts token _counts_, which the
  cost totals already measure — so no `price:` block moves.

  **DeepSeek: the open item from 2026-08-29 is half-settled, and no figure changed.** Several
  independent search-tier sources now agree exactly on the structure and both numbers: since
  **2026-08-16 16:00 UTC**, V4-Pro bills `$1.32/3.96` during peak hours (01:00–04:00 and 06:00–10:00
  UTC, weekdays) and `$0.66/1.98` off-peak, with off-peak described everywhere as _half of peak_ — so
  peak is the reference rate and off-peak the automatic discount. The home block already ships
  `$1.32/3.96`, i.e. the reference rate, which is what the Grok 4.6 precedent asks for (one `price:`
  field carries the standard rate, never the special band) and what tier 2 permits (a discount is
  never shipped from secondary sources). **So the home block is right as shipped, and now has a
  recorded reason rather than a coincidence.**

  **The instruction the last pass left — "make the two halves of the doubled model agree" — was
  itself wrong, and is retired here.** The OpenRouter twin ships `$0.44/0.87` against the home
  block's `$1.32/3.96`, and the last pass read that as one model with two prices. It is not: the two
  entries bill through two different channels, and FORK.md's own rule is that an OpenRouter entry's
  authoritative page _is_ its OpenRouter page, "because OpenRouter's rate is what the entry bills
  at". Two halves of a doubled model are required to name the same _model_, never the same _price_.
  What is genuinely owed is narrower: confirm what OpenRouter bills for `deepseek/deepseek-v4-pro`
  today. Search suggests it still lists the pre-August-16 `$0.435/0.87`, but that is a single
  unverifiable claim about a page tier 1 owns, so **nothing was changed**.

  **No roll-forward due.** A release sweep found nothing newer than the bundle's flagships: the most
  recent releases are GLM-5.3 Flash (2026-08-26, a cheaper sibling, not a flagship — and the same
  model upstream added a _commented_ example profile for in this merge), Gemini 3.7 Flash
  (2026-08-13) and DeepSeek's multimodal V4 (2026-08-21). Grok 4.6, Qwen3.8 Max, GLM-5.3 and Mistral
  Medium 3.5 remain current, and remain **corroborated rather than verified** — still owed to the
  next unrestricted pass.

  **All four prose copies no test reads were read by eye and are correct this pass**
  (`providers.py`'s nine home `description=` strings, `config.example.yaml`'s QUICK START, the sync
  script's QUICK START docstring, and the README §2 bullet), as are `.env.example`'s eleven provider
  key lines. Every one matches its block's actual lineup.

  **Structure, unchanged:** 41 bundled paid models, every one carrying a `price:` block; 11 marker
  blocks in the prescribed order (Anthropic → OpenRouter → the nine home blocks); the doubling holds
  for all nine home flagships; all 13 OpenRouter entries carry `(p)` and no direct, home or Ollama
  entry does. The one live discount (`openrouter-minimax-m3`, `$0.24/0.96`) still has no `until` and
  MiniMax's promotions page is unreachable, so it stays as shipped.

  **Still owed to the next unrestricted pass**, in priority order: what OpenRouter actually bills for
  `deepseek/deepseek-v4-pro`; the four corroborated figures (Grok 4.6, Qwen3.8 Max, GLM-5.3, Mistral
  Medium 3.5); the Gemini 3.7 Flash roster decision; MiniMax M3's promo status; and Google's shape
  problem — its OpenRouter double is still Gemini 3.6 Flash, a cheaper sibling, so the "every
  flagship doubled home + OpenRouter" rule does not hold for the one lab whose flagship
  (Gemini 3.1 Pro) is home-only.

- **2026-08-29 — Anthropic re-verified at tier 1; the four corroborated roll-forwards re-checked and
  unchanged; one stale prose copy fixed; no price or roster change.** Run because it was asked for,
  alongside a README edit — not a sync, and not a drift report from the weekly job.

  **Reachability.** `platform.claude.com` answers, so all six Claude entries were read straight off
  Anthropic's own pricing and models pages. Every other provider host is refused at the egress proxy:
  `openrouter.ai` is blocked by name (403 at CONNECT, which is exactly what `audit_models.py` reports
  as _skipped_ rather than as drift), and `www.anthropic.com`, `platform.openai.com`, `ai.google.dev`,
  `api-docs.deepseek.com` and `docs.z.ai` all return the same refusal. General web **search** was
  available and was used for the tier-2 re-checks below; fetches of the tracker pages it surfaced were
  themselves blocked, so those re-checks rest on search results rather than on the pages.

  **Mechanical half: clean.** `scripts/audit_models.py` reports **no drift** (display-name/`price:`
  agreement and two-source parity both hold); the stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift kinds;
  the `price_in_display_name` grep over both sources prints nothing; `sync-api-key-models.py` enables
  the `anthropic` block on a dry run against a copy and leaves the file byte-identical on an empty env.
  `cd backend && make lint && make test` is green (**14032 passed, 80 skipped**) with no `config.yaml`
  on disk, `uv lock --check` is in sync, and frontend `pnpm format` / `pnpm check` / `pnpm test`
  (1367 passed) are green.

  **Anthropic: verified, no change.** All six bundled Claudes still match the provider's table exactly
  — Fable 5 `$10/50`, Opus 5 `$5/25`, Opus 4.8 `$5/25`, Sonnet 5 `$2/10`, Sonnet 4.6 `$3/15`, Haiku 4.5
  `$1/5` — as do the 0.1x cache-read rates each entry carries. The ids are current (`claude-fable-5`,
  `claude-opus-5`, `claude-sonnet-5`, `claude-haiku-4-5`; the dateless `claude-opus-4-8` and
  `claude-sonnet-4-6` are the right form for the 4.6-generation-and-later scheme). Anthropic's page now
  settles the Sonnet 5 question outright: the `$2/10` introductory rate **is** the standard price and
  the September 1 increase to `$3/15` **will not occur** — which is what the entry's comment already
  says, so nothing changed. Roster shape is correct as-is: Opus keeps 4.8 + 5 and Sonnet keeps 4.6 + 5
  (Opus 4.7 / 4.6 / 4.5 and Sonnet 4.5 are all still listed as available and all correctly excluded by
  the last-4.x rule), Haiku and Fable keep only their latest, and Mythos 5 stays out because it is
  still limited-availability.

  **The four 2026-08-20 roll-forwards: re-checked at tier 2, all four agree with what is shipped.**
  Grok 4.6 `$2/6` (the base tier — the 200K long-context band still doubles the whole request, and the
  block carries the base rate on purpose), Qwen3.8 Max `$2/6`, GLM-5.3 `$1.4/4.4` and Mistral Medium 3.5
  `$1.5/7.5`. None could be read off its provider's own page, so all four **stay corroborated, not
  verified**, and remain owed to the next unrestricted pass.

  **One finding, deliberately left alone: the DeepSeek home block and its OpenRouter twin disagree by
  3x.** `deepseek-v4-pro` ships at `$1.32/3.96` on the home block and `$0.44/0.87` on OpenRouter — one
  model, two prices. Two independent search-tier sources agree that DeepSeek's current rate is
  `$0.435/0.87`, but both also report that since **2026-08-16** DeepSeek bills by time of day: peak
  hours (01:00–04:00 and 06:00–10:00 UTC) cost double the off-peak rate, and one puts V4-Pro's peak
  output at exactly the `$3.96` the home block already carries. So the shipped pair looks like the peak
  rate and the OpenRouter pair like the off-peak one, and a single `price:` field cannot be both.
  Which tier the bundle should quote is a judgement (the Grok 4.6 precedent says the base rate) that
  needs the provider's own page, and that page is unreachable — so **nothing was changed**. This is the
  first thing the next unrestricted pass should settle: confirm DeepSeek's peak and off-peak numbers,
  decide which tier one `price:` field carries, and make the two halves of the doubled model agree.

  **One stale prose copy fixed.** `scripts/wizard/providers.py`'s OpenRouter `description=` read _"One
  key: Claude Fable/Opus 5 + …"_, but the OpenRouter bundle carries **only** Fable 5 — every other
  Claude is deliberately direct-only. That string is one of the four copies no test reads, and it is
  what `make setup` prints, so it advertised a model the key does not unlock; it now reads _"One key:
  Claude Fable 5 + …"_. The other three prose copies (`config.example.yaml`'s QUICK START, the sync
  script's docstring, the README §2 bullet) and `.env.example`'s eleven key lines were read by eye and
  are correct.

  **Structure, unchanged:** 41 bundled paid models, every one carrying a `price:` block; 11 marker
  blocks in the prescribed order (Anthropic → OpenRouter → the nine home blocks); the doubling holds
  for all ten home flagships (`minimax/minimax-m3` ↔ `MiniMax-M3` modulo case); all 13 OpenRouter
  entries carry `(p)` and no direct, home or Ollama entry does. The one live discount
  (`openrouter-minimax-m3`, `$0.24/0.96`) still has no `until`, and MiniMax's promotions page is
  unreachable, so it stays as shipped.

- **2026-08-27 (upstream sync) — Anthropic re-verified at tier 1; no drift anywhere the network
  could reach; one stale prose copy fixed; no roster change.** Run as the audit step of the
  post-sync checklist for the `bytedance/deer-flow@main` merge of 7 commits, one day after the
  2026-08-26 pass. A pass this close behind another is deliberately a _re-check_, not a
  re-derivation: the standing rule is that a price nobody could read this pass stays as shipped, so
  the value here is in what changed in a day and in the copies no test reads.

  **Reachability — unchanged from the previous pass.** `platform.claude.com` answers, so all six
  Claude entries were read straight off Anthropic's own pricing table. Every other provider host is
  refused at the egress proxy: `openrouter.ai` is blocked by name, and `developers.openai.com`,
  `x.ai`, `ai.google.dev`, `api-docs.deepseek.com`, `docs.mistral.ai` and `platform.moonshot.ai`
  all return no response at all. `audit_models.py` therefore listed openrouter as **skipped**
  rather than as drift, which is the property that must never be "fixed" into its opposite.
  General web search was available and was used for the corroboration re-checks below.

  **Anthropic: verified, no change.** All six bundled Claudes still match the provider's table
  exactly — Fable 5 `$10/50`, Opus 5 `$5/25`, Opus 4.8 `$5/25`, Sonnet 5 `$2/10`, Sonnet 4.6
  `$3/15`, Haiku 4.5 `$1/5` — each with its 0.1x cache-read rate (`1.0 / 0.5 / 0.5 / 0.2 / 0.3 /
0.1`). The page still carries the note that Sonnet 5's `$2/10` **is** the standard price and that
  the 2026-09-01 rise to `$3/15` will not happen. That note is worth re-reading every pass until
  that date is behind us: the entry's `price:` comment asserts it in prose, and nothing mechanical
  would catch a reversal. Mythos 5 stays out — the table still marks it limited-availability, so a
  normal `ANTHROPIC_API_KEY` cannot reach it. Roster shape unchanged (Opus/Sonnet keep last-4.x +
  current-5, Haiku/Fable latest only).

  **The one new release is a cheaper sibling, not a flagship, so the roster does not move.** z.ai
  shipped **GLM-5.3-Flash** on 2026-08-26, the day after the previous pass. It stays out for the
  same two reasons the 2026-08-22 pass recorded for Gemini 3.7 Flash: it is a cheaper sibling
  rather than the lab's flagship (bundled `glm-5.3` is z.ai's flagship and GLM-4.5 Air already
  fills the cheap seat), and its launch price is an **introductory** one — `$0.075/0.25` through
  2026-09-09 24:00 UTC+8 against a `$0.15/0.50` standard — which tier 2 may not ship. Checking it
  did re-corroborate the bundled **GLM-5.3 at `$1.40/4.40`**, still quoted unchanged.

  **The two owed discounts are still owed, and still deliberately not shipped.** GPT-5.6 Sol's
  promotional **`$4/20`** (standard `$5/30`, stated as running at least through **2026-11-21**)
  was re-confirmed this pass: OpenAI's own model and pricing pages, its developer-community
  announcement, and independent coverage all quote the same pair with no disagreement. It stays
  unshipped anyway, because `developers.openai.com` cannot be reached and _Where a price may come
  from_ bars a **discount** from the corroborated tier however many sources agree — the rule is
  about which page was read, not how strong the agreement is. The Gemini Flash introductory
  `$0.75/3.75` is unchanged in status, including the unresolved 3.6-vs-3.7 ambiguity that is its
  second disqualifier. Both stay top of the owed list.

  **One live discount could not be checked at all, and it is the one that can go wrong quietly.**
  The bundle carries exactly one `discount:` block — `openrouter-minimax-m3` at `$0.24/0.96`, with
  no `until` because the provider announced no end date, which is legitimate and deliberately not a
  finding. Confirming it is still running needs OpenRouter's catalog, which is precisely what is
  unreachable, so the audit's _promotion ended_ check is skipped for it. Left alone at tier 3, and
  named here because it is the single bundled entry that would keep advertising a discount nobody
  is getting if that promo has quietly ended.

  **Prose copies: six of the seven were current, one was stale and is fixed.** All seven places
  step 2 names were read by eye. `config.example.yaml`'s `QUICK START` comment, the sync script's
  `QUICK START` docstring, `.env.example`, the README §2 bullet and `providers.py`'s
  `HOME_API_BUNDLES` all match the marker blocks exactly. `providers.py`'s **`mistral`
  `LLMProvider`** still read `description="Mistral Large 3 + Medium 3.5 + Small (direct Mistral
API)"` — the unversioned _Small_ that the 2026-08-26 pass corrected in the other copies and
  missed here. It now reads **Small 3**, matching the `mistral-small-3` entry and the other six
  copies. That string is what `make setup` prints and no test reads it, which is exactly why it
  survived a pass that was looking for it.

  **Bundle unchanged at 41 paid models** — 6 Anthropic + 13 OpenRouter + 22 home.

  Mechanical half green: `scripts/audit_models.py` reports **no drift** (display-name/price
  agreement and two-source parity both hold) and correctly lists openrouter as _skipped_; the
  stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still
  surfaces all four drift kinds and exits 0, so this pass's "no drift" is a real all-clear rather
  than a broken audit; `sync-api-key-models.py --dry-run` leaves a copy byte-identical on an empty
  env; the price-in-a-`display_name` grep prints nothing; and `test_sync_api_key_models.py`,
  `test_setup_wizard.py`, `test_config_integrity.py`, `test_audit_models.py`, `test_pricing.py`
  and `test_model_price_fields.py` are green (285 passed).

- **2026-08-26 (upstream sync) — Anthropic verified at tier 1 again; three bundled slugs that
  do not exist found and replaced; three prices corrected, one of them a 3x under-report.** Run as
  the audit step of the post-sync checklist for the `bytedance/deer-flow@main` merge of 3 commits.
  This was the first pass since the roster was assembled where **general web search was available
  at the same time as a tier-1 Anthropic page**, and it turned up a systematic defect the previous
  six passes could not see.

  **Reachability.** `platform.claude.com` answers, so all six Claude entries were read straight off
  Anthropic's own pricing table and _Model IDs and versioning_ page. Every other provider host —
  `openrouter.ai`, `developers.openai.com`, `x.ai` / `docs.x.ai` / `api.x.ai`, `ai.google.dev`,
  `platform.moonshot.ai`, `docs.mistral.ai`, `api-docs.deepseek.com` — is refused at CONNECT
  (`403 Forbidden`), and direct page fetches are blocked too. For those labs, **the web-search tool
  could still read the lab's own models/pricing page and quote it**, which is stronger evidence
  than a tracker but is not the same as reading the page by hand; every figure taken that way is
  named below and is corroborated by at least one independent source that agrees exactly.

  **The systematic defect: a "cheaper sibling" invented from the lab's tier naming.** The bundle's
  header comment says non-flagship siblings "follow each lab's established tier naming" — and three
  of them had been _named by that convention rather than read off a catalog_, so they pointed at
  models that do not exist. Each fails at request time, not at load, which is exactly what step 3
  exists to catch, and each carried a price attached to a model nobody can call:

  | Was                             | Price it carried | Is now                               | Why                                                                                                                                                                                                                                               |
  | ------------------------------- | ---------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `gpt-5.6-mini` "GPT-5.6 Mini"   | $0.25/2          | `gpt-5.6-terra` **+** `gpt-5.6-luna` | GPT-5.6 went GA 2026-07-09 as **Sol / Terra / Luna**, with no `-mini` or `-nano` member. Terra is the tier that took `mini`'s place; Luna sits below it.                                                                                          |
  | `grok-4.5-fast` "Grok 4.5 Fast" | $0.5/1.5         | `grok-4.3` "Grok 4.3"                | xAI's own models table lists `grok-4.6`, `grok-4.5`, `grok-4.3`, the `grok-4.20-0309` pair and `grok-build-0.1` — no `-fast` text model. `grok-4.5` is priced identically to 4.6, so **4.3** ($1.25/2.50, 1M context) is the actual cheaper tier. |
  | `glm-5.2-air` "GLM-5.2 Air"     | $0.2/1.1         | `glm-4.5-air` "GLM-4.5 Air"          | z.ai's own pricing table ships Air only in the 4.5 generation (GLM-4.5-Air, GLM-4.5-AirX). $0.2/1.1 **is** GLM-4.5-Air's published rate — the price was always right, the id and the name were not.                                               |

  So the price beside a made-up slug is not necessarily made up: it is usually the real price of the
  real model the name was groping for. That is what makes this failure quiet — the numbers look
  plausible and only the request fails. **Step 3's "never from memory" now has to cover the
  sibling as hard as the flagship.**

  **GPT-5.6 Terra and Luna, added.** Terra `$2/12`, Luna `$0.20/1.20`, both the **post-cut** rates:
  OpenAI cut Terra 20% and Luna 80% on **2026-07-30** (from `$2.50/15` and `$1/6`). Figures from
  OpenAI's own model pages (`developers.openai.com/api/docs/models/gpt-5.6-terra` and
  `…/gpt-5.6-luna`, which also give 1.05M context, 128K max output and text+image input),
  corroborated by CNBC, Axios, Reuters and the LLM Gateway changelog stating the same two pairs.
  Both ship `supports_vision: true` and `supports_thinking: true` like the Sol entry beside them;
  Terra takes the block's default 32000 `max_tokens`, Luna the 16000 the old Mini used.

  **DeepSeek re-priced on 2026-08-16 and the bundle was under-reporting by 3x on input and up to 4.5x on output.** DeepSeek
  moved both bundled models onto a **peak / off-peak** schedule (peak 01:00–04:00 and 06:00–10:00
  UTC, Mon–Fri; every other hour, weekends included, is off-peak at half the peak rate) _and_
  raised the underlying rate. The bundle was still carrying the pre-2026-08-16 flat rates:

  | Model               | Was (old flat) | Peak           | Off-peak   |
  | ------------------- | -------------- | -------------- | ---------- |
  | `deepseek-v4-pro`   | $0.44/0.87     | **$1.32/3.96** | $0.66/1.98 |
  | `deepseek-v4-flash` | $0.14/0.28     | **$0.44/1.32** | $0.22/0.66 |

  `price:` is a single flat pair, so **both home entries now carry the peak rate**, with the
  off-peak figure in a comment beside each. That is the fork's standing direction of error:
  over-stating cost is corrected by the provider's bill, while under-stating it silently stops a
  `spend_budget:` cap from capping (§10's `TestLocalRunsAreNeverBlocked` has a dark mirror — a cap
  measured against a rate several times too low does not fire). Read off `api-docs.deepseek.com`'s pricing page
  and its change log via search, corroborated exactly by press coverage of the change (TechTimes,
  TechJournal, Zeli) and by independent trackers (pricepertoken, costgoat, aipricing.guru) — all
  quoting the same four pairs and the same peak window. **The OpenRouter copy
  `deepseek/deepseek-v4-pro` was deliberately left at `$0.44/0.87`**: OpenRouter's own rate is what
  that entry bills at, its page is unreachable, and the sources that mention it disagree with each
  other (one quotes `$0.435/0.87` for the bare slug, another `$0.792/2.376`). A disagreement is a
  stop, so it stays and is named below.

  **Kimi K2.6 corrected to `$0.95/4.00`** (was `$1.00/3.00` — output under-reported by 25%).
  Corroborated exactly across Moonshot's own rate card as quoted by several independent trackers
  (Spheron, DeepInfra, pricepertoken, costgoat) with no disagreement.

  **Anthropic: verified, no change.** All six bundled Claudes still match the provider's table
  exactly — Fable 5 `$10/50`, Opus 5 `$5/25`, Opus 4.8 `$5/25`, Sonnet 5 `$2/10`, Sonnet 4.6
  `$3/15`, Haiku 4.5 `$1/5`, each with its 0.1x cache-read rate. The page still carries the note
  that Sonnet 5's `$2/10` is now the standard price and the 2026-09-01 rise to `$3/15` will not
  happen, confirming the 2026-08-25 correction from the other side of that date. All six slugs
  re-checked against _Model IDs and versioning_ as well: the 4.6-generation dateless format gives
  `claude-sonnet-4-6` / `claude-opus-4-8` / `claude-sonnet-5` / `claude-opus-5` / `claude-fable-5`
  verbatim, and `claude-haiku-4-5` is the documented short alias for the pre-4.6 snapshot
  `claude-haiku-4-5-20251001`. Roster shape unchanged: Opus 4.7/4.6/4.5 and Sonnet 4.5 are listed
  and deliberately dropped, and Mythos 5 stays out as limited-availability.

  **Three of the four figures owed since 2026-08-20 now agree with their lab's own page:**
  Grok 4.6 `$2/6` (xAI's table, base <200K tier — it doubles to `$4/12` at 200K+, and per the
  standing precedent the block carries the base tier), Qwen3.8 Max `$2/6`, GLM-5.3 `$1.40/4.40`.
  Gemini 3.6 Flash's `$1.50/7.50` standard rate also agrees with Google's page.

  **Two live discounts were found and deliberately _not_ shipped.** GPT-5.6 Sol's short-context
  rate was cut to `$4/20` on 2026-08-22, promotional and stated as available at least through
  **2026-11-21** (standard unchanged at `$5/30`); and a Gemini Flash introductory
  `$0.75/3.75` runs through **2026-12-31** against a `$1.50/7.50` standard — though two reads of
  Google's page disagreed about whether that window belongs to **3.6** Flash (the bundled entry) or
  to **3.7** Flash, which is a second reason not to ship it. _Where a price may come from_ bars a
  discount that could not be read off the provider's own promotions page **directly**, and neither
  could be, so both entries keep their plain standard rate with no `discount:` block.
  Skipping a discount errs toward over-reporting, which the bill corrects; shipping an unverified
  one under-reports, which nothing corrects. Both are top of the owed list.

  **Everything else: tier 3, left alone.** Mistral Medium 3.5 and Small (sources quote _Medium 3_
  at `$1/3` and several different Small variants — no exact agreement on the bundled entries),
  Qwen3.7 Plus (no tracker publishes a per-token rate), MiniMax M2.7 (sources describe the whole
  M-series sharing one standard tier, which does not reconcile cleanly with the home block carrying
  M3 at list and M2.7 at half), Gemini 3.5 Flash-Lite and 3.1 Pro, and every OpenRouter figure.
  Existence _was_ confirmed this pass for `deepseek-v4-flash`, `gpt-5.3-codex`,
  `gemini-3.5-flash-lite`, `mistral-medium-3-5`, `MiniMax-M2.7` and `qwen3.7-plus`, so no bundled
  home slug beyond the three above failed a check — but that is "none found", not "none exist", and
  the thirteen OpenRouter slugs could not be checked at all with the catalog unreachable. Roster currency: the August 2026 releases are Gemini 3.7 Flash
  (2026-08-13) and GLM-5.2 Turbo (2026-08-17); GLM-5.2 Turbo is behind the bundled GLM-5.3, and
  Gemini 3.7 Flash stays out for the two reasons the 2026-08-22 pass recorded — a cheaper sibling
  rather than Google's flagship, on an introductory window tier 2 may not ship.

  **Four prose copies of the roster were stale — two in places step 2 did not name.** The
  2026-08-25 pass fixed `.env.example` and the sync script's `QUICK START` docstring after the
  2026-08-20 roll-forward; it missed the same lineup written twice more. `config.example.yaml`'s
  own `QUICK START` comment at the top of `models:` still advertised **Grok 4.5**, **Qwen3.7 Max**,
  **GLM-5.2** and an unversioned _Mistral Medium / Small_; `providers.py`'s `openai` `LLMProvider`
  carried `description="… + GPT-5.6 Mini"`, which is the string `make setup` prints; and this
  file's own §2 table listed _Mistral Medium / Small_ the same way. All four now match
  `config.example.yaml`'s marker blocks, and **step 2 above now names all seven places**, flagging
  the four that are pure prose no test can read.

  **The bundle is 41 paid models** — 6 Anthropic + 13 OpenRouter + 22 home — and every count in
  this file and in `test_sync_api_key_models.py` moved with it.

  Mechanical half green: `scripts/audit_models.py` reports **no drift** before and after the edits
  (display-name/price agreement and two-source parity both hold) and correctly lists openrouter as
  _skipped_ rather than as drift; the stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift kinds
  and exits 0 — the fixture covers only the OpenRouter block, which this pass did not touch, so it
  needed no regeneration; `sync-api-key-models.py` is byte-identical on an empty env and uncomments
  every changed block with the right prices on a per-key copy; the price-in-a-`display_name` grep
  prints nothing; and `check_config_version.sh` is OK at 43 — the edits change list entries and
  values, not keys, so no bump was due.

  **Still owed to the next pass that can reach a provider page directly**, in priority order:
  **GPT-5.6 Sol's `$4/20` window through 2026-11-21** and **Gemini 3.6 Flash's `$0.75/3.75` window
  through 2026-12-31** (both live, both knowingly unshipped); the **OpenRouter DeepSeek V4 Pro**
  figure, where two sources disagree and the routed rate may or may not have followed DeepSeek's
  2026-08-16 rise; MiniMax M3's OpenRouter promo status; Mistral Medium 3.5 / Small 3, Qwen3.7 Plus
  and MiniMax M2.7, all left alone for want of agreeing sources; and Gemini 3.1 Pro's `$2/12`,
  corroborated three times and still never verified.

- **2026-08-25 (upstream sync) — Anthropic verified at tier 1 for the first time in six passes;
  one real price change shipped. Every other provider still unreachable, so unchanged.** Run as the
  audit step of the post-sync checklist for the `bytedance/deer-flow@main` merge of 33 commits.
  **Tier 1 was available for exactly one provider:** this environment's egress proxy reaches
  `platform.claude.com`, so all six Claude entries were read straight off Anthropic's own pricing
  table. `openrouter.ai` still answers `403 Forbidden`, and `docs.x.ai`, `ai.google.dev`,
  `platform.moonshot.ai`, `docs.mistral.ai`, `platform.openai.com` and `api-docs.deepseek.com` are
  all blocked outright, so no other figure could be verified.

  **The change: Claude Sonnet 5's introductory rate became its standard price.** Anthropic's
  pricing page now carries a note that the `$2/10` launch rate, announced as introductory through
  **2026-08-31**, is permanent and the scheduled 2026-09-01 rise to `$3/15` will not happen. The
  bundle was still carrying `$3/15` as the standard rate with a `$2/10` discount expiring in six
  days — which would have quietly re-priced every Sonnet 5 thread **upward by 50%** on 1 September,
  against a rate nobody is charged. Both synced sources now carry `input: 2.0`, `output: 10.0`,
  `cache_hit: 0.2` and **no** `discount:` block. This is the failure mode the expiry mechanism is
  supposed to prevent inverted: the window closed _downward_, and a discount that lapses on its own
  gets that case wrong in the expensive direction. Step 5 of the checklist now says to read the
  provider's _note_ as well as its table for exactly this reason.

  Verified unchanged against the same page, all six slugs and every price pair: Fable 5 `$10/50`,
  Opus 5 `$5/25`, Opus 4.8 `$5/25`, Sonnet 4.6 `$3/15`, Haiku 4.5 `$1/5`, each with its 0.1x
  cache-read rate. The roster shape is still correct (Opus/Sonnet keep last-4.x + current-5, Haiku
  and Fable latest only) — the page also lists Opus 4.7 and 4.6, which the rule deliberately drops,
  and Mythos 5, which stays out because it is limited-availability and a normal `ANTHROPIC_API_KEY`
  cannot reach it.

  **Every other provider: tier 3, left alone.** No authoritative page and no attempt at tier-2
  corroboration — nothing indicated movement, and a corroborated figure is a debt the next pass has
  to re-check, so it is not worth taking on speculatively. The four flagships rolled forward from
  corroborated sources on 2026-08-20 (Grok 4.6, Qwen3.8 Max, GLM-5.3, Kimi K3) are **still
  uncorroborated at tier 1** and remain the standing target for the next pass that can reach a
  provider page.

  Mechanical half green: `scripts/audit_models.py` reports **no drift** (display-name/price
  agreement and two-source parity both hold) and correctly lists openrouter as _skipped_; the
  stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still
  surfaces all four drift kinds and exits 0; `sync-api-key-models.py --dry-run` is a clean no-op;
  the price-in-a-name grep prints nothing; and `test_config_integrity.py`, `test_model_price_fields.py`,
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_audit_models.py` and `test_pricing.py`
  are green (273 tests). The bundle stays **40** paid models.

- **2026-08-25 (rule addition, not a sync) — mechanical half clean, tier 1 unavailable for the
  sixth pass running, no roster or price change; three stale _descriptions_ of the roster fixed.**
  Run while adding **step 2, First-party key coverage** above — the standing rule that every
  big-name lab gets its own `.env` key with a fuller lineup, flagship doubled on OpenRouter —
  and the `TestFirstPartyKeyCoverage` suite that pins its machine-readable half. **Tier 1 remains
  unreachable:** `openrouter.ai` answers `403 Forbidden` through this environment's proxy and the
  eleven first-party hosts are likewise blocked, so no figure was read off a provider's own page
  and **no price or slug was touched** — the roster is byte-identical to the 2026-08-20 pass.
  What _had_ drifted was three places that only **describe** the roster, which is exactly the
  failure the new step exists to catch: `.env.example` and `sync-api-key-models.py`'s `QUICK START`
  docstring still advertised **Grok 4.5**, **Qwen3.7 Max** and **GLM-5.2** after the 2026-08-20
  roll-forward to **Grok 4.6 / Qwen3.8 Max / GLM-5.3**, and the README's §2 bullet listed only the
  Anthropic and OpenRouter keys — the nine first-party home keys were undocumented for users.
  All three now match `config.example.yaml`; `MINIMAX_API_KEY` also moved out of the generic
  "OpenAI-compatible" list into the model-provider key section where the other ten live.
  Mechanical half green: `scripts/audit_models.py` reports **no drift** (display-name/price
  agreement and two-source parity both hold) and correctly lists openrouter as _skipped_ rather
  than as drift; `sync-api-key-models.py --dry-run` is a clean no-op; and
  `tests/test_sync_api_key_models.py` (47, including the four new ones),
  `test_setup_wizard.py`, `test_config_integrity.py`, `test_audit_models.py` are green.
  Each new test was also confirmed to _fail_ on the drift it guards — a key dropped from
  `.env.example`, and a home block removed — so the step is enforced, not merely written down.

- **2026-08-24 (feature PR, not a sync) — mechanical half clean, tier 1 unavailable for the
  fifth pass running, no roster or price change.** Run as the audit step of the checklist while
  adding §21 (concurrent chats), not after an upstream merge. **Tier 1 remains unreachable:** the
  egress proxy still refuses `openrouter.ai` at CONNECT (`Tunnel connection failed: 403
Forbidden`), and `audit_models.py` listed openrouter as _skipped_ rather than as drift — the
  property that keeps this job from becoming a weekly red tick. The other eleven providers have
  no machine-readable catalog and are covered by the manual pass, which needs the same blocked
  pages. **No figure was corroborated this pass either**, because general web search was not
  reachable from this environment; nothing was edited, which is the correct outcome — a price
  written from memory is wrong with confidence and silences the next audit.

  Mechanical half green throughout: `scripts/audit_models.py` reports **no drift** (both offline
  checks hold — every entry's display-name price agrees with its own block, and the two synced
  sources agree with each other); the stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four drift
  kinds with suggested diffs and still exits 0 on findings; `sync-api-key-models.py --dry-run` is
  a clean no-op on an empty env; the `display_name`-carries-a-price gate prints nothing; and the
  six model/pricing suites are green (269 passed).

  **Discount review, no change.** Claude Sonnet 5's `$2/10` intro window through **2026-08-31**
  is still open and expires on its own. MiniMax M3's OpenRouter promo still carries no `until` —
  legitimate and deliberately not a finding, and still resolvable only by a reachable promotions
  page.

  **Still owed to the next unrestricted pass**, unchanged from 2026-08-23: Gemini 3.1 Pro's
  `$2/12` (corroborated twice, never verified), the Gemini 3.7 Flash roster decision, the four
  figures in the 2026-08-22 table (Grok 4.6, Qwen3.8 Max, GLM-5.3, Mistral Medium 3.5), and
  MiniMax M3's promo status.

- **2026-08-23 (feature PR, not a sync) — mechanical half clean, tier 1 unavailable again, one
  figure re-corroborated, no roster or price change.** Run as the audit step while adding §20,
  not after an upstream merge. **Tier 1 was unavailable for the fourth pass running:** the egress
  proxy refuses every provider host tried (`openrouter.ai`, `www.anthropic.com`, `api.x.ai`,
  `platform.openai.com`, `z.ai`, `api-docs.deepseek.com`, `ai.google.dev` — all fail at CONNECT),
  and `audit_models.py` correctly listed openrouter as _skipped_ rather than as drift. General
  web search **was** reachable, so tier 2 could run.

  Mechanical half green throughout: `scripts/audit_models.py` reports **no drift**; the
  stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still
  surfaces all four drift kinds and still exits 0 on findings; `sync-api-key-models.py --dry-run`
  is a clean no-op on an empty env; the `display_name`-carries-a-price gate prints nothing; and
  the six model/pricing suites are green (269 passed).

  **Gemini 3.1 Pro re-corroborates at the corrected `$2/12`.** That was the single figure the
  2026-08-22 pass changed, so it was the highest-risk entry in the bundle and the one worth
  re-reading first. Independent trackers agree exactly on $2.00 in / $12.00 out for the standard
  tier (≤200K prompts; above that Google bills 2x input / 1.5x output, and per the Grok 4.6
  precedent the `price:` block carries the base tier). Still **corroborated, not verified** — it
  stays top of the owed list.

  **Roster checked for currency, nothing to roll forward.** The August 2026 releases visible from
  tier 2 are Grok 4.6, Qwen3.8-Max, GPT-5.6, Claude Fable 5, Gemini 3.7 Flash, GLM-5.2 Turbo, and
  DeepSeek V4-Pro-0813 GA. Every flagship among them is already bundled; DeepSeek's GA is the
  same `deepseek-v4-pro` id reaching general availability, not a new slug; GLM-5.2 Turbo is behind
  the bundled GLM-5.3; and Gemini 3.7 Flash remains deliberately out for the two reasons the last
  pass recorded (it is a cheaper sibling, not Google's flagship, and its current price is an
  introductory window that tier 2 may not ship). **No entry was edited this pass.**

  **Still owed to the next unrestricted pass**, unchanged in priority from 2026-08-22 minus the
  re-check above: Gemini 3.1 Pro's `$2/12` (now corroborated twice, still never verified), the
  Gemini 3.7 Flash roster decision, the four figures in the 2026-08-22 table (Grok 4.6, Qwen3.8
  Max, GLM-5.3, Mistral Medium 3.5), and MiniMax M3's promo status — a discount never qualifies
  for corroboration, so only a reachable OpenRouter promotions page can resolve it. Claude Sonnet
  5's `$2/10` intro window through **2026-08-31** is still open and expires on its own.

  **One checklist gate caught a real defect in the PR this pass ran alongside.** `config.example.yaml`
  gained an `agent_generation:` section and `config_version` was bumped 40 → 41, but the chart's two
  copies (`deploy/helm/deer-flow/values.yaml` and that chart's `README.md`) were left at 40 —
  exactly the "nothing outside CI reads it" trap the gate exists for. `scripts/check_config_version.sh`
  failed, both copies were bumped, and delivery was then verified end to end on a copy of the
  pre-change example: `config_upgrade.py` reports `+ agent_generation` and stamps 41.

- **2026-08-22 (second pass, upstream sync `f1f4af9`) — corroborated; one price corrected,
  and the four figures the last pass left owed are now cleared.** Provider pages were
  _still_ unreachable — `openrouter.ai` and every first-party host answer 403 on CONNECT,
  so **tier 1 was unavailable again and nothing here is verified**. What was different this
  time is that general web search _was_ reachable, so tier 2 could actually run instead of
  falling straight through to tier 3. Mechanical half clean, exactly as before:
  `scripts/audit_models.py` reports **no drift**, the stale-fixture self-test
  (`--catalog scripts/fixtures/model_audit_stale_catalog.json`) still surfaces all four
  drift kinds, `sync-api-key-models.py --dry-run` is a clean no-op on an empty env, and the
  six model/pricing suites are green (269 passed).

  **The four still-owed figures from 2026-08-20 all corroborate at the shipped numbers** —
  each read off several independent trackers that agree exactly on _both_ numbers, none of
  them reprinting a single launch post. No edit was needed for any of them:

  | Model              | Shipped  | Corroborated                                                    | Verdict   |
  | ------------------ | -------- | --------------------------------------------------------------- | --------- |
  | Grok 4.6           | $2/6     | $2/6 (base tier; 200K+ prompts bill the whole request at $4/12) | confirmed |
  | Qwen3.8 Max        | $2/6     | $2/6                                                            | confirmed |
  | GLM-5.3            | $1.4/4.4 | $1.4/4.4 (z.ai list; resellers quote 10% off the same list)     | confirmed |
  | Mistral Medium 3.5 | $1.5/7.5 | $1.5/7.5                                                        | confirmed |

  GLM-5.3 was called out last pass as the most provisional of the four; it now has the same
  corroboration as the rest. These stay **corroborated, not verified** — the next
  unrestricted pass should still read them off the providers' own pages, but they are no
  longer the open risk they were.

  **One correction, applied to both synced sources: Gemini 3.1 Pro was priced wrong on both
  numbers — `$2.5/10.0` → `$2.0/12.0`.** Two independent searches over separate tracker sets
  agree exactly on $2.00 in / $12.00 out for the standard tier (prompts ≤200K; above that
  Google bills 2x input and 1.5x output, and per the Grok 4.6 precedent the `price:` block
  carries the base tier). Output was under-reported by 20% and input over-reported, so every
  cost total involving Google's flagship was wrong in both directions depending on the
  input/output mix. Corroborated, not verified — re-check it first on the next unrestricted pass.

  **Deliberately not changed — Gemini 3.7 Flash (shipped 2026-08-13) supersedes the bundled
  Gemini 3.6 Flash.** Two reasons it was left alone rather than rolled forward, both of which
  a later pass may reverse. First, the roll-forward rule in _Which models to keep in the
  bundle_ moves a lab's **flagship** and leaves the cheaper siblings untouched; Google's
  flagship is Gemini 3.1 Pro (confirmed still current this pass — 3.5 Pro has slipped past
  its announced window and has no API model id), and 3.6 Flash is a cheaper sibling, so the
  mechanical rule does not fire here. Second, 3.7 Flash's _current_ price is an introductory
  window ($0.75/3.75 through 2026-12-31, reverting to $1.5/7.5) — and tier 2 forbids shipping
  a discount from secondary sources, so the only figure this pass could legitimately give it
  is the post-window standard rate, which would over-report its real cost roughly 2x for the
  next four months. Deciding whether that trade is worth it is a judgement for a pass that
  can read Google's own page.

  **Discounts left alone, as the tier rules require.** MiniMax M3's OpenRouter promo could not
  be checked at all (OpenRouter unreachable) and a discount never qualifies for corroboration,
  so it ships unchanged. Claude Sonnet 5's `$2/10` intro window through **2026-08-31** was
  verified on 2026-08-20 and is still open; it expires on its own, and an expired window is the
  mechanism working, not a finding.

  **Still owed to the next unrestricted pass**, in priority order: Gemini 3.1 Pro's corrected
  `$2/12` (the one figure this pass changed), the Gemini 3.7 Flash roster decision above, the
  four corroborated figures in the table, and MiniMax M3's promo status. Also worth a look
  while there: Google is the one lab whose OpenRouter double is a cheaper sibling
  (Gemini 3.6 Flash) rather than its flagship, so the "every flagship doubled home +
  OpenRouter" shape does not currently hold for it.

- **2026-08-22 — offline only, no changes made.** Run as a step of the upstream-sync
  checklist. The mechanical half is clean: `scripts/audit_models.py` reports **no
  drift** (display-name/`price:` agreement and two-source parity both hold), the
  stale-fixture self-test (`--catalog scripts/fixtures/model_audit_stale_catalog.json`)
  still surfaces all four drift kinds, `sync-api-key-models.py --dry-run` is a
  clean no-op on an empty env, and `tests/test_audit_models.py`,
  `test_sync_api_key_models.py`, `test_setup_wizard.py`, `test_config_integrity.py`,
  `test_model_price_fields.py` and `test_pricing.py` are green (269 passed).
  **The network half could not run at all:** this environment's egress policy
  refuses `openrouter.ai` (403 on CONNECT) _and_ every first-party provider host
  tried (anthropic.com, x.ai, platform.openai.com, deepseek.com, z.ai), so the
  audit listed openrouter as _skipped_ — correctly, not as drift — and no figure
  could be read off a provider's own page. With no reachable page **and** no
  reachable secondary source, tier 2 was unavailable too, so this pass is tier 3
  throughout: **every entry left exactly as shipped**. Nothing here is evidence
  that the roster is current — only that it is self-consistent.
  **Still owed to the next unrestricted pass:** the four labs rolled forward on
  2026-08-20 from corroborated sources (Grok 4.6, Qwen3.8 Max, GLM-5.3, Mistral
  Medium 3.5) are still un-verified, and GLM-5.3's price remains the most
  provisional of them.

- **2026-08-20 — partial.** Offline half clean: `scripts/audit_models.py` reported no drift (display-name/price agreement and two-source parity both hold), the stale-fixture self-test still surfaces all four drift kinds, and `sync-api-key-models.py --dry-run` plus the four regression suites are green. **Anthropic block fully verified** against the provider's current model list — all six slugs (`claude-fable-5`, `claude-opus-5`, `claude-opus-4-8`, `claude-sonnet-5`, `claude-sonnet-4-6`, `claude-haiku-4-5`), all six price pairs, the 0.1x cache-read rates, and Sonnet 5's `$2/10` intro window through **2026-08-31** all match; the roster shape (Opus/Sonnet keep last-4.x + current-5, Haiku/Fable latest only) is correct as-is, and Mythos 5 stays out because it is invitation-only, so a normal `ANTHROPIC_API_KEY` cannot reach it. **Every other provider unverified:** the environment this pass ran in blocks egress to `openrouter.ai` and to all eleven first-party provider hosts, so no figure could be read off a provider's own page. Existing entries were therefore left alone — a price that is wrong _with confidence_ silences the next audit, which is worse than one that is merely stale — but four labs had shipped a new flagship, and those were rolled forward from corroborated secondary sources and named below so the next pass re-checks them.

  **Roster rolled forward on four labs, from corroborated secondary sources — re-verify these on the next unrestricted pass.** Four new flagships had shipped since the last roster edit, and the _Which models to keep in the bundle_ rule rolls each one forward mechanically (new flagship in, previous flagship out, cheaper sibling untouched). They were applied rather than deferred, because a lab's flagship being a generation behind is a visible loss to every user of that key, while the risk here is bounded and recorded:

  | Lab     | Out         | In              | Slug                               | Price used                |
  | ------- | ----------- | --------------- | ---------------------------------- | ------------------------- |
  | xAI     | Grok 4.5    | **Grok 4.6**    | `grok-4.6` / `x-ai/grok-4.6`       | $2/6 (unchanged from 4.5) |
  | Qwen    | Qwen3.7 Max | **Qwen3.8 Max** | `qwen3.8-max` / `qwen/qwen3.8-max` | $2/6 (was $1.5/4.4)       |
  | z.ai    | GLM-5.2     | **GLM-5.3**     | `glm-5.3` / `z-ai/glm-5.3`         | $1.4/4.4 (was $1.15/3.6)  |
  | Mistral | Medium 3    | **Medium 3.5**  | `mistral-medium-3-5`               | $1.5/7.5 (was $0.4/2.0)   |

  **What "corroborated" means here, and why it is not the same as verified.** Every figure and slug above agreed across several independent price trackers _and_ matched an OpenRouter model-page URL for the same slug — but none was read off the provider's own page, because the environment this pass ran in blocks egress to all of them. That is tier 2 of _Where a price may come from_ — an allowed outcome rather than a rule bent, but weaker than a verified figure, so it is recorded rather than hidden precisely so the next audit is **directed** at these four rather than silenced by them: the failure mode the "verify, never invent" rule guards against is a wrong price that nobody knows to re-check, and a named list defeats that.

  Three judgement calls inside the roll-forward, each of which a later pass may reverse:
  - **GLM-5.2's 76%-off OpenRouter promotion was dropped, not carried over.** A discount is quoted for a specific model; carrying one across a version bump would advertise a price nobody was ever offered. z.ai had not published a per-token GLM-5.3 rate at the time of this pass, so its price is the most provisional of the four. Cost spread survives comfortably without it — DeepSeek V4 Flash ($0.14/0.28), Mistral Small ($0.1/0.3), Llama 4 Maverick ($0.2/0.8), GLM-5.2 Air ($0.2/1.1), Gemini 3.5 Flash-Lite ($0.3/1.2), and MiniMax M3's live promo all remain.
  - **Mistral Medium is now pinned (`mistral-medium-3-5`) instead of aliased (`mistral-medium-latest`).** The alias is what let this entry sit labelled "Medium 3" at Medium 3's price while the alias itself had moved on — the name, the slug, and the price were three things that could drift apart with nothing raising. Pinning costs the automatic follow and buys an entry whose three halves describe the same model. If the reported Medium 3.5 price is right, the aliased entry had been under-billing by roughly 4x.
  - **Grok 4.6's price is its base tier.** xAI bills the whole request at a higher rate once a prompt passes 200K tokens; the `price:` block holds one rate, so it carries the base tier, matching how every other entry in the bundle works.

  The bundle is still **40** paid models — this rolled the roster forward rather than growing it — every flagship is still doubled home + OpenRouter, and `scripts/fixtures/model_audit_stale_catalog.json` was regenerated against the new roster so all four drift kinds still fire (the fixture's `_comment` now spells out the four deliberate drifts to re-apply).
