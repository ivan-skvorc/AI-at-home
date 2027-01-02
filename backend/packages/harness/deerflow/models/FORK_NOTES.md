# Models: fork notes

Fork-only invariants for `deerflow/models/`, split out of
[`AGENTS.md`](AGENTS.md) to keep that guide within its budget
(`scripts/check_agent_guidance.py`). Read the section that matches your change
before you edit pricing, fallback, a subscription provider, or add an adapter.

## Model pricing and fallback

Full rationale lives in [FORK.md](../../../../../FORK.md) (§7, §14, §17); the code-adjacent invariants:

- **`price:` / `discount:` (§17)** — the model's cost surface, and the **single source of truth**: `price: {currency, input, output, cache_hit}` and `discount: {input, output, cache_hit, until}`, per one million tokens. Bundled models no longer carry a price in `display_name`; `wizard/providers.py::MODEL_PRICES` mirrors the same figures for the setup wizard and a test asserts the two agree. `pricing.py::_raw_from_price_fields` normalizes them into the internal shape the legacy `pricing:` block uses, so precedence is `price:` > `pricing:` > `derive_pricing_from_display_name` with **one** cost path rather than three. The discount is strictly additive — spend bills at `price`, the discount is shown beside it.
- **Expiry is applied once, in `build_pricing_map`.** A lapsed discount is dropped before a `ModelPricing` is constructed, so the chat header, the spend page, `SpendBudgetMiddleware` and `GET /api/models` are all correct without repeating the check. Do not add a downstream expiry test; that is how two checks drift apart.
- **Both unknowns mean expired, never eternal.** `parse_discount_expiry` returns `(None, False)` for an unreadable `until`, and `build_pricing_map(..., now=None)` means "the current time is unknown" (distinct from the argument being omitted, which resolves the wall clock). Either drops the discount. Over-stating cost is corrected by the provider's bill; advertising a promotion that has ended is silent. A discount with no `until` is unaffected by an unknown clock. A bare `until: 2026-08-31` is **inclusive**, and a naive timestamp is read as UTC.
- **`price`, `discount`, `pricing`, `fallback`, `supports_tools`, `context_window`, `size_bytes` and `kv_bytes_per_token` must stay in `create_chat_model`'s exclude set.** `ModelConfig` is `extra="allow"`, so an unexcluded key reaches the provider constructor and from there the completion request payload — a cost annotation would become a malformed API call. `size_bytes` (a local model's weights on disk, written into every synced Ollama entry by `scripts/sync-ollama-models.py`) is the one whose breakage misreads: it rides on *only* local entries, so un-excluding it takes out Ollama and nothing else, which looks like a daemon problem rather than a config one.
- **`context_window` and `size_bytes` are returned by `/api/models`** (both routes — the list and the single-model one build `ModelResponse` by hand). The picker shows them together because they are one question: how much of the GPU the weights already hold decides how much room the window has left. Null means "nothing to show", which is why neither is defaulted to `0`.
- **`derive_pricing_from_display_name` is a legacy path and must stay.** `config_upgrade.py` cannot add a key inside an existing list entry, so every `config.yaml` written before prices moved into `price:` still carries the old `($in/out)` names and is priced by that parser and nothing else. Deleting it would silently un-price every pre-existing install.
- **A reported model id is normalized before it prices anything (`deerflow/model_ids.py`).** `response_metadata["model_name"]` is *assembled* for a streamed response, and LangChain's `merge_dicts` concatenates equal strings under the same key — so a provider that repeats `model` across two `finish_reason` chunks yields `deepseek/deepseek-v4-prodeepseek/deepseek-v4-pro` (and `stopstop`). That id matches nothing, and an unmatched id costs **zero**, so the symptom is a silent one: no cost in the header, no cap enforcement, a spend row for a model that does not exist. `normalize_reported_model_name` collapses only a whole id repeated end to end — never a mismatched or partial pair, since billing one model at another's rate is worse than reporting nothing. Apply it where a reported id is *read* (`RunJournal._record_model_usage` is the single write path for the cost buckets); `_pricing_lookup_candidates` and the by-model aggregations also normalize on read so rows persisted before the fix still price without a migration.
- **One call never gets two fallback chains.** The fork's `fallback:` key and the global `model_fallback.chain` wrap the model (`fallback.py`). Upstream's `fallbacks:` key is switched by the LLM error middleware, which checks `model:use` for each caller and applies the backup's own window (`fallbacks.py`). A model with only `fallbacks:` is therefore left unwrapped, even while the global chain is on; with both keys set, `fallback:` wins and a warning says so. Members of either chain are built with `_is_fallback_member=True`, so no member brings a chain of its own. A subscription model uses neither. Pinned by the fork tests in `tests/test_model_fallbacks.py`.
- Tests: `tests/test_model_price_fields.py`, `tests/test_pricing.py`, `tests/test_config_integrity.py`, `tests/test_model_fallback.py`, `tests/test_model_ids.py`.

## A local call can wait for hours

`training_gate.py` holds every call to an Ollama model while FrontalRobotomy trains on the card, once
`ollama.training_signal` is set ([FORK.md](../../../../../FORK.md), *Local models wait for a training*).

- **Wrap a call that nobody sees waiting in `without_waiting()`**: a web request, a helper that runs
  after the answer, or a run from a messaging channel. It then fails at once and takes its usual way
  out. Without that, a title keeps a finished answer "running" until the training ends. A call inside a
  run from the page needs nothing, because the chat shows the wait.
- **The gate is a subclass of the provider class, not LangChain's `rate_limiter`.** `FallbackChatModel`
  calls a member's `_generate` directly, past any limiter, and the limiter's slot belongs to
  `request_admission`.
- **Only `LocalCardTrainingError` may move a call to another model.** It is raised for
  `while_training: fallback` alone, because that model can cost money and gets the chat. Both errors
  carry the training's name, so anything that reads error texts has to look at their class first.
- Tests: `tests/test_training_gate.py`, against a real lock in another process.

## A thread that moves to another provider

`foreign_content.py` leaves out the content blocks that only another provider takes
back, in the request copy of the history. `ModelContentCompatibilityMiddleware` calls
it for the model of the request, and `FallbackChatModel` for each member. It decides by
the provider mark on the reply and by a list of adapters. **An adapter that stores its
replies as list content must be on that list**: one that is missing gets the blocks of
every provider as they are, and a thread that moves to it fails. A model's own replies
must pass unchanged, byte for byte, because signatures and the prompt cache depend on
them. The matrix of providers and adapters is in
`tests/test_model_content_compatibility_middleware.py`.

## Subscription connections

`subscriptions.py` owns operator-shared encrypted grants and discovered catalog
snapshots. Configuration merging is network-free, preserves YAML/managed names,
and never mutates an active AppConfig. Resolve credentials per inference under
the shared thread/process lock; rotating refresh tokens are one transaction.
Catalog snapshot reads must not wait on the credential transaction's network I/O.
No token belongs in a ModelConfig, LangChain serialized model, status response,
validation error, or log. Route mutations use drained workers.

`subscription_providers.py` keeps the public ChatGPT SIWC transport separate from
legacy Codex CLI auth. Preserve namespace/tool-result correlation, encrypted
reasoning replay, images in a user message or a tool result as `input_image` parts,
stream terminal checks and subscription-specific usage names.
A discovered model reads images only by the catalog key `_VISION_KEYS` names for its
provider; a Grok model on `api.x.ai` only by xAI's own `/language-models`, which also
gives its efforts. Add a key only after `scripts/cad_endpoint_checks.py` printed it
from the live catalog: a guess offers `view_image` to an endpoint that may reject images.
ChatGPT's `model_provider` mark and its `ls_provider` go together and only with the
catalog's window: compaction compares a reply's reported total with its trigger when
they agree, and without a window that trigger is 32,000 tokens.
Catalog flags reach a connected account only through **Refresh models**; nothing
refreshes by itself, and a record saved by an older release keeps working without them.
Grok always streams with its routing/auth headers. Responses-only Grok models
(`GrokResponsesSubscriptionChatModel`, `api.x.ai`) are listed only after the reach
probe shows the grant gets there; they replay encrypted reasoning with
`store: false` and must keep renaming usage to the subscription identity. The
probe, feature switches and Grok tools: [xai guide](../community/xai/AGENTS.md).
That class and `PatchedChatGrok`, the client of the xAI key entries and of a
Settings model at xAI's own endpoint, share `patched_grok.py`. It wraps langchain-openai's private stream converter, because
1.2.1 drops the encrypted part of a streamed reasoning item and the events of a
failed stream without an error. Once imported, the wrapper serves every Responses
model in the process, GPT-6 included. The class keeps Responses content blocks out
of the thread, so a reply is plain text for every other adapter (GPT-6's blocks
stay, and `foreign_content.py` leaves them out for another provider). Run
`tests/test_patched_grok.py` after a langchain-openai upgrade.
Kimi preserves reasoning on
tool followups (`replay_reasoning_content`; off for Grok's proxy, which no model used
at the 2027-01-01 check) and
rejects inherited non-interactive policy before auth/network.
Subscription-selected models bypass API fallback chains and per-token pricing.
The Grok and Kimi classes derive from `GuardedChatOpenAI`, because they stream
even for `invoke`: a connection dropped in the middle of a tool call is marked,
so the half-written call is discarded and not run.
Remote ChatGPT OAuth starts server-owned PKCE and accepts a manual loopback URL
handoff. Bind the encrypted pending attempt to its owner, expiry and generation;
verify the exact saved URI and state before consuming it. Never fetch pasted URLs
or expose PKCE verifiers/tokens in browser responses. Save issued registrations
before exchange and renewable grants before discovery. Keep only non-secret
registration metadata on disconnect. The packaged `chatgpt_subscription_login.py`
and JSON import remain a fallback; imports verify both signed grants and retain
the runtime's own host ID. Full operator flow: FORK.md §41. Focused coverage:
`tests/test_{subscriptions,subscription_providers,chatgpt_subscription_auth}.py`.
