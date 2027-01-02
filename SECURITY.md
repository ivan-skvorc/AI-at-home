# Security Policy

## Supported Versions

As deer-flow doesn't provide an official release yet, please use the latest version to receive security updates.
Currently, we have two branches to maintain:
* main branch for deer-flow 2.x
* main-1.x branch for deer-flow 1.x

## Reporting a Vulnerability

Please go to https://github.com/bytedance/deer-flow/security to report the vulnerability you find.

## Backups and credentials (fork feature)

`make backup` snapshots a whole instance into a single archive. Because that
archive leaves the machine — onto a USB stick, another host, a cloud drive — it
is treated as a potential credential-exposure path rather than as plain data:

- **Credentials are excluded by default.** `.env` (API keys) and the per-user
  integration credentials under `users/{user_id}/integrations/` (app secrets,
  OAuth tokens) are stored `0600`/`0700` on disk and are **not** written into a
  backup unless `--include-secrets` / `INCLUDE_SECRETS=1` is passed explicitly.
- **A secret-bearing archive is owner-only.** It is created mode `0600` at open
  time, not chmod'ed after the fact, so it is never briefly world-readable while
  being written. Treat such an archive exactly like the key file it contains:
  do not attach it to an issue, a support bundle, or a shared drive, and prefer
  an encrypted destination. `python3 scripts/backup.py inspect <archive>` reports
  whether a given archive carries credentials.
- **Restoring a credential-free archive does not remove existing credentials**
  on the target machine — it restores what it carries and leaves the rest alone.
- **File permissions are preserved on restore**, so credential directories come
  back `0700` rather than being widened by the round trip. Ownership is not
  restored (that would require root); restore as the user who should own the
  files.

For redacted diagnostics intended for sharing, use `make support-bundle`, which
is built for that purpose — not a backup archive.

## What the agent may do outside this server (fork feature)

A call to an MCP server acts on someone else's system with the credentials the
server was given, so a person approves each one before it runs. This ships on
(`hitl_approval` in `config.yaml`, **Settings > Tool approvals**).

- **Covered:** every tool of a deployment, personal or platform MCP server. The
  server's own claim that a tool only reads is not trusted. Commands in the sandbox,
  file changes, web search and web fetch, memory, and the other built-in and plugin
  tools are not covered: the sandbox is their boundary, and a command the agent runs
  there can still reach the network.
- **Nobody there, no call.** A scheduled, messaging, design or workflow run cannot
  wait, so the call is refused. An administrator may pre-approve a server; from then
  on its calls run unasked in every chat and every run on this server, for everyone
  who may use it. No server is pre-approved on arrival.
- **An external ACP agent gets pre-approved servers only.** It calls a server itself,
  with the credentials it was handed, so nobody could be asked about the call. Its own
  tools and its process are outside this approval; it runs as the Gateway's user.
- **A pre-approval of a personal connection is bound to its owner and its exact
  settings**, so nobody else can take it over by choosing the same name.
- Approval is a question to a person, not an authorization: guardrails, tool
  authorization and the server's own permissions still apply. Give a server a token
  that can do no more than you want done.

## Text the agent reads from outside (fork feature)

A web page, a post or a tool server's answer can contain sentences written to steer
the agent. Nothing here decides whether such a sentence is an instruction, and a model
may follow one. What is limited is what follows from it.

**What protects:**

- **Outside text cannot pose as the framework.** Tags such as `<system-reminder>` are
  made harmless in the results of the web, browser and X search tools and of every MCP
  tool before the model sees them.
- **A call to an MCP server waits for your yes**, whatever made the agent want it (the
  section above), unless you set the chat to Auto (below).
- **An agent asks before it changes itself**, in Auto too. In a chat with a custom agent
  the tool `update_agent` replaces that agent's instructions and its choice of tools, and
  every later chat with it runs on the new ones. With `skill_evolution` on (it ships
  off), `skill_manage` does the same for skills. Each such call shows a card with the new
  text, one yes covers one call, and a run nobody watches is refused. Both names stand in
  `hitl_approval.always_ask_tools` in `config.yaml`; the switch under **Settings > Tool
  approvals** leaves them alone. The setup of an agent does not ask: the chat in which
  you create it, and `/bootstrap` in a messaging app.
- **An answer built on outside content teaches memory nothing.** Otherwise a sentence on
  a page became a lasting fact about you as soon as the answer repeated it. What counts
  is every web, browser, screen and MCP result, tools of an extension unless it declares
  that they work on this machine only, reports of subagents, background workers and
  external agents, GitHub events, and text read from your older chats. Text that stands
  in your place but is not yours counts too: the task the assistant gives a background
  worker, and what an extension writes, such as a workflow's steps and result. From such
  a turn memory and project memory learn only what you wrote yourself. There is no
  setting to turn this off.

**What does not protect:**

- **A chat set to Auto.** There a second model decides on a call to an MCP server and can
  let it through without you. It sees your messages and the call, not the page, and asks
  you when it is unsure. In a background worker it takes the task the assistant wrote
  for a message of yours.
- **Commands in the sandbox.** They have the network and the `GITHUB_TOKEN` you gave the
  sandbox, and run without asking as shipped. What a command downloads, and a file it
  writes, counts as local work and is not marked. Give that token as few rights as
  you can. While the login is off, a command can also call this server's own API, which
  changes agents, skills and settings without a card: where the server listens on a LAN
  or Tailscale address, and on Docker Desktop and OrbStack always. The login
  (`DEER_FLOW_AUTH_DISABLED=0` in `.env`) closes this.
- **Reading can send.** An address the agent fetches can carry data out in its path or
  query, and no approval covers it. The internet switch under the chat box turns the
  web tools off for a chat.
- **Your uploads and what you paste** are read as your own words.
- **Browser tools** act on pages without asking, signed in where that browser is.
- **Later turns of the same chat.** Outside text stays in the chat. An answer that only
  looks back at it, without reading anything new, is learned from again. So is an answer
  in a side chat, which starts with the messages of its main chat.
- **Memory in tool mode** (`memory.mode: tool`): the model itself decides what to store.
- **MCP servers you pre-approved** run without a card.
- **What was there before.** Facts stored before this existed stay. Review them under
  Settings > Memory. In chats from that time the results of MCP servers and extensions
  carry no mark, so an answer built on one can still be learned from when the chat is
  compacted.

## Where model-written CAD code runs (fork feature)

The CAD design page and the `cad-modeling` skill (FORK.md §58) have the model
write OpenSCAD and run Python scripts. That code is untrusted input, and the
boundary is where it runs:

- **Only in the per-thread sandbox container.** The skill's `cadkit.py`, OpenSCAD,
  the slicer, CadQuery and SolidCraft run inside the conversation's own AIO container
  (`make sandbox-enable MODE=container`, on the CAD image each launch builds
  locally from the pinned base and exact-pinned packages), under the container's usual
  hardening: all capabilities dropped but the image's startup set,
  `no-new-privileges`, memory and process limits, and the sandbox API published
  on loopback for a local run. Seccomp is unconfined by default because the
  image's browser needs it (`DEER_FLOW_SANDBOX_SECCOMP_PROFILE` narrows it). CAD
  adds no GPU, no capability and no published port. The container's network is
  the sandbox's own, as for any shell command the agent runs.
- **The Gateway executes nothing.** The design page's backend stores titles and
  starts runs; it renders, parses and checks no design file. Without container
  mode the page shows the setup commands and a design run is told to stop. A
  Gateway-side render, check or interpreter route would break this boundary; the
  CAD module that interpreted an allow-list of CadQuery operations in the Gateway
  was removed (FORK.md §51).
- **The SolidCraft editor is another project's web app, and runs apart from the
  login.** nginx serves it at `/solidcraft/` with a `sandbox` Content-Security-Policy,
  so its page has an origin of its own and can read neither DeerFlow's cookies nor
  its API; no cookie or `Authorization` header is forwarded to it, and a small relay
  passes it one design at a time. Its container is read-only, without capabilities
  and without DeerFlow's data (FORK.md §64). `allow-same-origin` would undo this.
- **Mesh files reach the browser only through cad-preview's capped parsers.** The
  page lists and reads the version folders through the host's owner-checked
  thread file routes, outputs only, and parses each body's STL in a Worker with
  the CAD model preview's parser, which checks every count against fixed caps
  before allocating (FORK.md §56); the preview itself does the same for STL and
  GLB in the artifact panel. JSON reports are shown as text, never as HTML.

## Who may download and delete Ollama models (fork feature)

**Settings → Models** can have the PC that runs Ollama download a model and delete one
(`/api/ollama/*`). Both are for administrators. With login off, every device that
reaches the server is one, a whole tailnet included, so what an administrator can do
here is limited by the `ollama:` section of `config.yaml`, which no API writes:

- **`manage_models: false`** removes both, in the page and in the API.
- **Only registries on `pull_registries`**, which holds `registry.ollama.ai` unless you
  change it. A model name is taken apart and matched part by part before an address is
  built from it, a redirect is not followed, and the daemon is never told to accept an
  insecure registry.
- **No model over `pull_max_gb`** (80 GiB unless you change it), by the size the registry
  states and again while it downloads, and one download at a time. The limit is per
  model: several downloads, one after the other, can still fill the disk of that PC.
- **Deleting needs no second person.** Anyone who counts as an administrator can delete
  every model but the specialists. Nothing is lost that cannot be downloaded again,
  except a model that was built on that PC.

The Gateway asks the registry for the size over https, which tells that host the name of
the model; Ollama itself does the download. No agent tool and no personal access token
reaches these routes.
