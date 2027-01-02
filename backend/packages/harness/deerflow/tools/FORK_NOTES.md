# Tools: fork notes

Reference detail for [AGENTS.md](AGENTS.md), which holds the rules. Each
feature's rationale is in the FORK.md section named beside it.

## The per-conversation internet switch (`internet_access.py`, FORK.md §27)

`get_available_tools(..., internet_enabled=False)` drops every tool that reaches
the internet on the model's behalf, before any downstream layer sees a catalog.
Four invariants, all silent when broken:

- **Only an explicit `False` opts out** (`internet_access_enabled`). Absent means
  "no opinion": IM channels, the TUI, the scheduler and embedded callers send no
  key and must keep the configured tools. `"false"` and `0` are not opt-outs; the
  frontend normalizes before sending.
- **The group classification is an allowlist** (`OFFLINE_ALLOWED_TOOL_GROUPS`:
  `file:read`, `file:write`, `bash`, `media`, `knowledge`, `conversation`,
  `local_extensions`).
  An unrecognized group is dropped. `local_extensions` is the name an
  extension's local-only tool declares. The switch filters `config.yaml` tools;
  it does not yet filter plugin tools, so this name records the classification
  without changing what is offered. Do not rewrite it as a blocklist of
  `web`/`browser`: that passes the next provider group anyone adds. MCP, ACP and
  `computer_*` tools (a controlled desktop has a browser) are dropped wholesale.
- **Filter here, not at call time.** Removing the tool from the catalog is what
  keeps deferred tool search, skill `allowed-tools` policy and the bound tool
  schemas consistent. A `GuardrailProvider` deny would be one exemption away from
  being bypassed.
- **`task_tool` inherits it from the parent run context**, so delegation is not an
  escape hatch; the lead-agent factory writes the resolved value back into
  `context` and `configurable`.

`bash` deliberately stays: the shell is the sandbox's local execution surface,
and its network belongs to the operator's container. Pinned by
`tests/test_internet_toggle.py`.

## Searching past conversations (`conversation_search.py`, FORK.md, Conversation search)

`search_conversations` is bound only when the run carries the server's grant
(`CONVERSATION_SEARCH_CONTEXT_KEY`), the model's window is not small, a person is
there to answer, the run is no subagent, and the Gateway installed a searcher.
It is bound in code and has no `tools:` entry: `config.yaml` changes before the
image does, and an entry the running Gateway cannot import fails every chat.
The Gateway stamps the grant at run admission and strips a client's copy, so the
harness never decides who the caller is. The tool checks the grant again when it
is called, and the searcher reads the owner's account and permissions afresh.
Keep the grant a positive one: a list of excluded callers would hand the next
kind of caller, or a token with few scopes, the owner's whole history.

## Grok subscription tools (FORK.md §43)

Every exclusion rule in `_select_tool_configs` is a per-entry predicate. The
Grok one drops a tool whose `required_grok_feature(tool.use)` is not in
`AppConfig._subscription_features`: the operator switched the feature on and the
plan is not known to refuse it, read from the same snapshot as the run's
subscription models. Grok media sits in the `cloud_media` group, not `media`, so
the internet switch also removes it. Exposure is decided twice; the
[xAI guide](../community/xai/AGENTS.md) explains why both checks stay. Pinned by
`tests/test_grok_features.py::test_tools_appear_only_for_ready_features`.
