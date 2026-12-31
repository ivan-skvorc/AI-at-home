# Orchestration scripts (`scripts/`)

Scripts behind the root `Makefile`: local start and stop (`serve.sh`), Docker
development (`docker.sh`), production deployment (`deploy.sh`), setup and
diagnosis (`setup_wizard.py`, `doctor.py`, `support_bundle.py`), static analysis
and repository checks. Each script documents its own flags; run it with `--help`
or read its header.

## Verify

```bash
cd backend
python -m pytest tests -q -k "serve or deploy or compose or doctor or dotenv or script or wizard or support_bundle"
```

The shell suites run the real scripts against stub `docker` and `uv` binaries.
Cases marked for real Compose run only when a `docker` CLI is installed.

## Portability

- **Make recipes call `.sh` files through `RUN_SHELL_SCRIPT`**, and a script that
  calls a sibling script prefixes it with `bash`. A source archive,
  `core.fileMode=false` or a non-POSIX filesystem does not keep executable bits.
- **Host pnpm calls go through `scripts/pnpm.py`.** It chooses the launcher by
  Python's `os.name`, not by the invoking shell, so native Windows, MSYS and POSIX
  each get the right one. A direct pnpm with a version different from the
  `frontend/package.json` pin falls back to Corepack; without Corepack, the
  runner stops before running the mismatched pnpm.
- **Shell filters stay compatible with GNU and BSD sed**, because macOS ships
  the BSD tools. `sandbox-mode.sh` and `sandbox-image.sh` use Bash, sed and
  awk only.
- **Lookups that run before the environment exists use the standard library
  only.** Config detection, label checks and the dotenv helpers run before
  `uv sync`.
- **Python entry points guard their stream encoding.** Windows consoles and
  redirected CI logs are not UTF-8 by default, and embedded or captured streams
  have no `reconfigure`. Read config and credential JSON with or without a BOM,
  as the runtime loader does.

## Config and dotenv

- **Act on the file the Gateway would load.** `doctor.py`, `config-upgrade.sh`
  and `sandbox_toggle.py` ask the harness for the path; shell launchers use
  `resolve_gateway_config` in `sandbox-preflight.sh`. A fixed path acts on the
  wrong file when an override is set or both `config.yaml` copies exist (the
  root one loads).
- **Never source a dotenv file.** Parse it and quote path arguments. Python
  scripts read it with `dotenv_exports.py`, because an own parser reads a comment
  or a quote differently: `DEER_FLOW_TAILSCALE_PUBLISH=0 # note` used to publish.
  A dotenv value overrides nothing that the shell exported, including an exported
  empty value.
- **`deploy.sh` lets Compose parse `.env`.** Compose accepts forms that a
  `KEY=VALUE` grep misses, so the script asks `docker compose config` what a key
  resolves to. Do not export a secret the script read from `.env`: that shadows
  Compose's own parsing, and `make up` then replaces the operator's secret with a
  generated one. The runtime home and config paths are exported, because the
  script creates and seeds them before Compose runs. It exports the value
  Compose resolved, with a relative path rooted at the checkout.
- **Secrets resolve shell, then `.env`, then the persisted file, then a new
  value.** A failing probe stops the script; it does not guess.
- **One dotenv selection per deployment.** `DEER_FLOW_COMPOSE_ENV_FILE` is
  resolved once, and Compose interpolation, service env files, secret probes and
  extras detection all use that path.
- **Do not seed production `.env` from the examples.** They hold development
  defaults and sample keys, not values an operator chose for production. Both
  compose files mark the env files optional so a fresh checkout still starts and
  stops.
- **Support bundles export no secrets** and show an external runtime home as
  `{DEER_FLOW_HOME}`.
- **Doctor does not echo model credentials.** Obvious sample key values fail the
  model readiness check even when the environment variable is nonempty.

## Start, stop, clean

- **Validate before you stop anything.** `serve.sh` resolves the bind host and
  config first, so a bad value cannot tear down a running stack.
- **`down` resolves the Compose paths before runtime setup.** Keep directory
  creation, config seeding and secret checks on the build and start paths so
  unavailable mounts cannot prevent teardown.
- **`make clean` deletes the runtime home**, which the compose stacks mount. It
  refuses while the Gateway container runs, and it stops sandbox containers
  before the delete because their thread mounts live in that tree.
- **Match container names exactly.** Docker's `name=` filter is a substring match.
  `cleanup-containers.sh` verifies the anchored prefix afterwards, so it cannot
  remove another project's container.
- **Runtime commands use `uv run --no-sync`**, which keeps installed extras such
  as database drivers.
- **Browser sessions need a single Gateway worker process.** They are
  process-local, so launchers keep `WEB_CONCURRENCY` unset or `1`.
- **The multi-instance dev harness keeps IM channels disabled** unless asked.
  Credentials saved through the UI could otherwise connect a real bot later.

## Checks and analysis

- **Skill review waivers take effect from the base revision only.** The head
  manifest is validated but cannot authorize a finding in its own pull request.
  Blockers are never waivable.
- **`detect-blocking-io` is a static approximation.** It resolves calls by name
  inside one file and over-reports on purpose. The strict gate is the runtime
  suite `make test-blocking-io`; `scan_changed_blocking_io.py` limits the static
  findings to a diff.
- **`detect-thread-boundaries --runtime-config` imports configured tools and
  models.** It does not call models or external services.

Detector and gate depth: [STATIC_ANALYSIS.md](STATIC_ANALYSIS.md).

## Website deployment

- **`deploy_website.py` uses the standard library only.** The release job holds
  the BytePlus key and installs nothing, so no dependency can read it. Project
  code and `pnpm` run in the build job, which has no secrets.

## Issue triage

- **`score_issues.py` is an opt-in maintainer triage CLI.** Keep issue text in
  the untrusted input message, retain evidence and failed entries in reports,
  and exclude invalid assessments from label writes. See the
  [triage guide](../docs/guide/issue-triage.md) for usage and validation
  boundaries.

## Fork-specific scripts

Rationale and pinning tests are in FORK.md; the full notes are in
[FORK_NOTES.md](FORK_NOTES.md).

- **Every launcher runs `config-upgrade.sh` before it starts the Gateway**,
  because `git pull` and a restart is the documented update. It resolves the
  config path through `backend-python.sh`, so a Docker-only host upgrades too.
- **Scripts that need only PyYAML run through `backend-python.sh`**, never a
  bare `uv run`, which installs the whole backend where no venv exists.
  `make doctor` stays on uv because it imports `deerflow`.
- **`sync-ollama-models.py` owns only its marked block** and never writes a
  `num_ctx` below `MIN_AGENT_NUM_CTX`. It keeps one VRAM detector, and a
  host the operator named is never overridden.
- **The dev Gateway runs as the invoking user.** Never add a compose `user:` or
  a default for `DEER_FLOW_UID`/`DEER_FLOW_GID` (FORK.md, _Dev stack file
  ownership_).
- **Only `sandbox_cad_image.sh` builds or tags the CAD image** (FORK.md §58);
  launchers call its `ensure`, which never fails a launch for the CAD layer.
- **The ComfyUI scripts carry silent contracts.** Read [COMFYUI.md](COMFYUI.md)
  before you edit `detect_comfyui.py`, `comfyui.sh` or `comfyui_models.py`.
