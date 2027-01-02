# DeerFlow - Unified Development Environment

.PHONY: help drift-eval cad-bench agent-bench bench-local-models config config-upgrade test-config-version check check-agent-guidance install extension-install extension-upgrade extension-list extension-enable extension-disable extension-remove setup doctor support-bundle detect-thread-boundaries detect-blocking-io backup restore dev dev-daemon dev-multi dev-multi-check dev-multi-down start start-daemon nginx stop up up-start down clean docker-init docker-start docker-start-nightly docker-stop-nightly docker-stop docker-logs docker-logs-frontend docker-logs-gateway docker-logs-redis searxng searxng-stop solidcraft solidcraft-stop comfy-up comfy-down comfy-logs comfy-models comfy-model-add sandbox-up sandbox-down sandbox-logs sandbox-enable sandbox-disable sandbox-cad-image setup-sandbox prod-logs fetch-browser auto-update auto-update-install auto-update-uninstall

# docker compose shim: prefer the v2 plugin, fall back to legacy docker-compose.
DOCKER_COMPOSE ?= docker compose
SANDBOX_COMPOSE_FILE = docker/docker-compose.sandbox.yml
COMFYUI_COMPOSE_FILE = docker/docker-compose.comfyui.yml

BASH ?= bash
BACKEND_UV_RUN = cd backend && uv run

# Detect OS for Windows compatibility
ifeq ($(OS),Windows_NT)
    SHELL := cmd.exe
    PYTHON ?= python
    # Run repo shell scripts through Git Bash when Make is launched from cmd.exe / PowerShell.
    RUN_SHELL_SCRIPT = call scripts\run-with-git-bash.cmd
else
    PYTHON ?= python3
    # Invoke repo shell scripts through an explicit interpreter, so recipes keep
    # working in checkouts that lost the executable bit (zip download,
    # core.fileMode=false, non-POSIX filesystem).
    RUN_SHELL_SCRIPT = $(BASH)
endif

FRONTEND_PNPM = $(PYTHON) ../scripts/pnpm.py
# What `make clean` deletes; shared by its help line and deletion notice.
RUNTIME_DATA_CONTENTS = database, users, threads, uploads, memory, secrets

help:
	@echo "DeerFlow Development Commands:"
	@echo "  make setup           - Interactive setup wizard (recommended for new users)"
	@echo "  make doctor          - Check configuration and system requirements"
	@echo "  make support-bundle  - Create a redacted issue summary, AI draft, and evidence bundle"
	@echo "  make backup          - Snapshot this instance (credentials excluded; INCLUDE_SECRETS=1 to carry them)"
	@echo "  make restore ARCHIVE=<file> - Restore a snapshot (refuses while the stack is running)"
	@echo "  make config          - Generate local config files (aborts if config already exists)"
	@echo "  make config-upgrade  - Merge new fields from config.example.yaml into config.yaml"
	@echo "  make test-config-version - Run config upgrade tests with the public uv index"
	@echo "  make check           - Check if all required tools are installed"
	@echo "  make check-agent-guidance - Validate scoped AGENTS.md file and chain budgets"
	@echo "  make detect-thread-boundaries - Inventory backend executor/thread/event-loop boundaries"
	@echo "  make detect-blocking-io        - Inventory blocking IO that may block the backend event loop"
	@echo "  make drift-eval      - Measure mission drift on a large PDF (PAGES=/MODE=/PRIMARY=/JUDGE=; MODE=agent also MONITOR=/CADENCE=)"
	@echo "  make cad-bench MODEL=... - Compare CAD briefs or languages on one model, costs model calls (ARMS=/TASKS=/ROUNDS=/DRY_RUN=1/RESUME=/LOG=1)"
	@echo "  make bench-local-models - Measure how fast each configured Ollama model answers here (MODEL=/DRY_RUN=1)"
	@echo "  make agent-bench MODEL=... - Score the agent on five everyday tasks, costs model calls (SETUP=/TASKS=/ROUNDS=/NOTE=/MONITOR=/DRY_RUN=1/LOG=1)"
	@echo "  make install         - Install all dependencies (frontend + backend + pre-commit hooks)"
	@echo "  make extension-install SOURCE=... - Install and enable a trusted Python extension"
	@echo "  make extension-upgrade SOURCE=... - Replace an installed extension and keep its config"
	@echo "  make extension-list              - List configured Python extensions"
	@echo "  make extension-enable NAME=...   - Enable an installed extension"
	@echo "  make extension-disable NAME=...  - Disable an extension without uninstalling it"
	@echo "  make extension-remove NAME=...   - Uninstall a managed extension"
	@echo "  make setup-sandbox   - Pre-pull sandbox container image (recommended)"
	@echo "  make sandbox-enable  - Switch config.yaml to the containerized AIO sandbox ([IMAGE=stock], or MODE=external for the shared container)"
	@echo "  make sandbox-disable - Switch config.yaml back to the local sandbox"
	@echo "  make sandbox-cad-image - Build the CAD sandbox image now (launches build it in the background)"
	@echo "  make sandbox-up      - Start the standalone AIO sandbox container (localhost:8091)"
	@echo "  make sandbox-down    - Stop and remove the AIO sandbox container"
	@echo "  make sandbox-logs    - Follow the AIO sandbox container logs"
	@echo "  make fetch-browser   - Download the Camoufox browser for the local web_fetch backend"
	@echo "  make auto-update     - Update the Camoufox browser + bundled SearXNG image now"
	@echo "  make auto-update-install   - Install a daily systemd timer for the update above"
	@echo "  make auto-update-uninstall - Remove the daily auto-update timer"
	@echo "  make dev             - Start all services in development mode (with hot-reloading)"
	@echo "  make searxng         - Start only the SearXNG search container (launch paths auto-start it when needed)"
	@echo "  make searxng-stop    - Stop the standalone SearXNG search container"
	@echo "  make solidcraft      - Start only the CAD editor behind the Designs page's Edit tab (launch paths start it when needed)"
	@echo "  make solidcraft-stop - Stop that CAD editor container"
	@echo "  make comfy-up        - Start the ComfyUI service backing local image/video generation (localhost:8188)"
	@echo "  make comfy-down      - Stop and remove the ComfyUI container"
	@echo "  make comfy-logs      - Follow the ComfyUI container logs"
	@echo "  make comfy-models    - List the models the ComfyUI in use has installed"
	@echo "  make comfy-model-add SOURCE=<url|path> TYPE=checkpoints - Install a model into it"
	@echo "  make dev-daemon      - Start dev services in background (daemon mode)"
	@echo "  make start           - Start all services in production mode (optimized, no hot-reloading)"
	@echo "  make start-daemon    - Start prod services in background (daemon mode)"
	@echo "  make nginx           - Start nginx alone in the foreground (local dev config)"
	@echo "  make stop            - Stop all running services"
	@echo "  make dev-multi       - Start two Gateways as a local multi-instance cluster (Postgres + Redis in Docker)"
	@echo "  make dev-multi-check - Run the cross-instance checks against that pair"
	@echo "  make dev-multi-down  - Stop the pair and delete its containers and data"
	@echo "  make clean           - Stop local services and DELETE local runtime data (backend/.deer-flow: $(RUNTIME_DATA_CONTENTS)) and logs"
	@echo ""
	@echo "Docker Production Commands:"
	@echo "  make up              - Build and start production Docker services (localhost:2026)"
	@echo "  make up-start        - Start production services from pre-built images (apply .env/config-only changes, no rebuild)"
	@echo "  make prod-logs       - Follow production Docker logs (stack started by 'make up')"
	@echo "  make down            - Stop and remove production Docker containers"
	@echo ""
	@echo "Docker Development Commands:"
	@echo "  make docker-init     - Pull the sandbox image"
	@echo "  make docker-start    - Start Docker services (mode-aware from config.yaml, localhost:2026)"
	@echo "  make docker-start-nightly - Pull and start upstream nightly Docker images"
	@echo "  make docker-stop-nightly  - Stop the nightly production stack"
	@echo "  make docker-stop     - Stop Docker development services"
	@echo "  make docker-logs     - View Docker development logs"
	@echo "  make docker-logs-frontend - View Docker frontend logs"
	@echo "  make docker-logs-gateway - View Docker gateway logs"
	@echo "  make docker-logs-redis - View Docker Redis logs"

## Setup & Diagnosis
setup:
	@$(BACKEND_UV_RUN) python ../scripts/setup_wizard.py

doctor:
	@$(BACKEND_UV_RUN) python ../scripts/doctor.py

# Mission drift on a large PDF: a primary model does the work, a secondary
# judges whether it still answered the question it was given, and facts planted
# at known pages keep the judge honest. Defaults to the offline document path;
# MODE=agent runs PRIMARY in the whole agent loop of the running install, and
# MONITOR= and CADENCE= let the deviation monitor watch it there.
# Depth: backend/scripts/benchmark/drift_eval/README.md
drift-eval:
	@cd backend && PYTHONPATH=. uv run python -m scripts.benchmark.drift_eval run \
		--mode $(or $(MODE),pipeline) --pages $(or $(PAGES),300) \
		$(if $(PRIMARY),--primary-model "$(PRIMARY)",) $(if $(JUDGE),--judge-model "$(JUDGE)",) \
		$(if $(MONITOR),--monitor "$(MONITOR)",) $(if $(CADENCE),--cadence "$(CADENCE)",) \
		$(if $(BASE_URL),--base-url "$(BASE_URL)",) $(if $(filter-out 0,$(NO_JUDGE)),--no-judge,) \
		$(if $(WINDOW),--context-window $(WINDOW),) $(if $(FACT),--fact $(FACT),)

# Does the tuned CAD brief, or another CAD language (ARMS=cadquery,openscad), make a
# model's parts better? The same design tasks run with each arm on the running
# install and are graded by cadkit's own numbers.
# Only the owner starts it: every run is a real design run that costs model calls.
# DRY_RUN=1 shows the plan and starts nothing.
# Depth: backend/scripts/benchmark/cad_bench/README.md
cad-bench:
	@cd backend && PYTHONPATH=. uv run python -m scripts.benchmark.cad_bench \
		$(if $(MODEL),--model "$(MODEL)",) $(if $(ARMS),--arms "$(ARMS)",) \
		$(if $(TASKS),--tasks "$(TASKS)",) $(if $(ROUNDS),--rounds $(ROUNDS),) $(if $(MODE),--mode $(MODE),) \
		$(if $(TIMEOUT),--timeout-minutes $(TIMEOUT),) $(if $(BASE_URL),--base-url "$(BASE_URL)",) \
		$(if $(RESUME),--resume "$(abspath $(RESUME))",) $(if $(filter-out 0,$(DRY_RUN)),--dry-run,) $(if $(filter-out 0,$(LIST)),--list,) \
		$(if $(filter-out 0,$(LOG)),--log,) $(if $(filter-out 0,$(DELETE)),--delete,)

# How fast does each configured Ollama model answer on this machine? Loads and
# unloads every one of them in turn, so a chat afterwards starts cold. MODEL names
# one or more of them. The figures stay in the DeerFlow home, with the change
# since the last run. Runs without uv on a Docker-only host (scripts/backend-python.sh).
bench-local-models:
	@$(RUN_SHELL_SCRIPT) ./scripts/backend-python.sh scripts/bench_local_models.py $(foreach name,$(MODEL),--model "$(name)") $(if $(filter-out 0,$(DRY_RUN)),--dry-run,)

# Did a change make the agent better? Five everyday tasks on the running install,
# graded by a program, one score per setup. NOTE= compares a prompt note,
# MONITOR= and CADENCE= let the deviation monitor watch. Only the owner starts it:
# every run is a real chat that costs model calls. DRY_RUN=1 starts nothing.
# Depth: backend/scripts/benchmark/agent_bench/README.md
agent-bench:
	@cd backend && PYTHONPATH=. uv run python -m scripts.benchmark.agent_bench \
		$(if $(MODEL),--model "$(MODEL)",) $(if $(SETUP),--setup "$(SETUP)",) $(if $(NOTE),--note "$(NOTE)",) \
		$(if $(TASKS),--tasks "$(TASKS)",) $(if $(ROUNDS),--rounds $(ROUNDS),) $(if $(MODE),--mode $(MODE),) \
		$(if $(MONITOR),--monitor "$(MONITOR)",) $(if $(CADENCE),--cadence "$(CADENCE)",) \
		$(if $(TIMEOUT),--timeout-minutes $(TIMEOUT),) $(if $(BASE_URL),--base-url "$(BASE_URL)",) \
		$(if $(filter-out 0,$(DRY_RUN)),--dry-run,) $(if $(filter-out 0,$(LIST)),--list,) \
		$(if $(filter-out 0,$(LOG)),--log,) $(if $(filter-out 0,$(KEEP)),--keep,)

support-bundle:
	@$(BACKEND_UV_RUN) python ../scripts/support_bundle.py --include-doctor

# Whole-instance snapshot: memory, threads, chat tabs, runtime settings, uploads,
# config, custom skills. Credentials (.env, integration tokens) are EXCLUDED by
# default — add INCLUDE_SECRETS=1 to carry them in an owner-only archive.
backup:
	@$(PYTHON) scripts/backup.py create $(if $(INCLUDE_SECRETS),--include-secrets,) $(if $(OUTPUT_DIR),--output-dir $(OUTPUT_DIR),)

# Refuses while a stack is running (restoring under a live Gateway corrupts the
# database it holds open). Stop first, or pass FORCE=1.
restore:
	@if [ -z "$(ARCHIVE)" ]; then echo "Usage: make restore ARCHIVE=backups/deerflow-backup-YYYYmmdd-HHMMSS.tar.gz"; exit 1; fi
	@$(PYTHON) scripts/backup.py restore "$(ARCHIVE)" $(if $(FORCE),--force,)

detect-thread-boundaries:
	@$(BACKEND_UV_RUN) python ../scripts/detect_thread_boundaries.py --json-output ../.deer-flow/thread-boundary-inventory.json

detect-blocking-io:
	@$(MAKE) -C backend detect-blocking-io

config:
	@$(PYTHON) ./scripts/configure.py

config-upgrade:
	@$(RUN_SHELL_SCRIPT) ./scripts/config-upgrade.sh

test-config-version:
	@$(RUN_SHELL_SCRIPT) ./scripts/test-config-version.sh

# Check required tools
check:
	@$(PYTHON) ./scripts/check.py

check-agent-guidance:
	@$(PYTHON) ./scripts/check_agent_guidance.py

# Install all dependencies
install:
	@echo "Installing backend dependencies..."
	@cd backend && uv sync --locked
	@echo "Installing frontend dependencies..."
	@cd frontend && $(FRONTEND_PNPM) install
	@echo "Installing pre-commit hooks..."
	@uv tool install pre-commit
	@uv tool run pre-commit install --overwrite
	@echo "✓ All dependencies installed"
	@echo ""
	@echo "=========================================="
	@echo "  Optional: Pre-pull Sandbox Image"
	@echo "=========================================="
	@echo ""
	@echo "If you plan to use Docker/Container-based sandbox, you can pre-pull the image:"
	@echo "  make setup-sandbox"
	@echo ""

extension-install: export DEER_FLOW_EXTENSION_SOURCE := $(value SOURCE)
extension-install:
	$(if $(and $(filter command line,$(origin SOURCE)),$(strip $(value SOURCE))),,$(error usage: make extension-install SOURCE=<package|git-url|dir>))
	@cd backend && uv run --frozen --no-group extensions deerflow extensions install --source-env __deerflow_extension_source__

extension-upgrade: export DEER_FLOW_EXTENSION_SOURCE := $(value SOURCE)
extension-upgrade:
	$(if $(and $(filter command line,$(origin SOURCE)),$(strip $(value SOURCE))),,$(error usage: make extension-upgrade SOURCE=<package|git-url|dir>))
	@cd backend && uv run --frozen --no-group extensions deerflow extensions upgrade --source-env __deerflow_extension_source__

extension-list:
	@cd backend && uv run --frozen --no-group extensions deerflow extensions list

extension-enable: export DEER_FLOW_EXTENSION_NAME := $(value NAME)
extension-enable:
	$(if $(and $(filter command line,$(origin NAME)),$(strip $(value NAME))),,$(error usage: make extension-enable NAME=<extension>))
	@cd backend && uv run --frozen --no-group extensions deerflow extensions enable --name-env __deerflow_extension_name__

extension-disable: export DEER_FLOW_EXTENSION_NAME := $(value NAME)
extension-disable:
	$(if $(and $(filter command line,$(origin NAME)),$(strip $(value NAME))),,$(error usage: make extension-disable NAME=<extension>))
	@cd backend && uv run --frozen --no-group extensions deerflow extensions disable --name-env __deerflow_extension_name__

extension-remove: export DEER_FLOW_EXTENSION_NAME := $(value NAME)
extension-remove:
	$(if $(and $(filter command line,$(origin NAME)),$(strip $(value NAME))),,$(error usage: make extension-remove NAME=<extension>))
	@cd backend && uv run --frozen --no-group extensions deerflow extensions remove --name-env __deerflow_extension_name__

# Pre-pull sandbox Docker image (optional but recommended)
setup-sandbox:
	@$(RUN_SHELL_SCRIPT) ./scripts/setup-sandbox.sh

# Switch config.yaml between the local and containerized AIO sandbox (rewrites
# only the sandbox: section, backs up to config.yaml.bak, preserves environment:).
# MODE=container (default): per-thread containers with host-backed /mnt/user-data
# mounts, so files the agent writes reach the artifact panel and the Files tab.
# MODE=external: one shared container managed by `make sandbox-up`. Files the
# agent writes stay inside it.
# Runs without uv on a Docker-only host (scripts/backend-python.sh).
# Container mode writes the CAD image (FORK.md §58), which every launch builds
# and keeps current (scripts/sandbox_cad_image.sh); on macOS with Apple Container
# it writes the stock pinned image. IMAGE=stock or IMAGE=cad (container mode only)
# picks one. IMAGE is read from the command line only, so an IMAGE exported by a
# CI job or shell is ignored.
SANDBOX_MODE ?= $(or $(MODE),container)
SANDBOX_IMAGE_FLAG = $(if $(filter command line,$(origin IMAGE)),--image $(IMAGE),)
sandbox-enable:
	@$(RUN_SHELL_SCRIPT) ./scripts/backend-python.sh scripts/sandbox_toggle.py enable --mode $(SANDBOX_MODE) $(SANDBOX_IMAGE_FLAG)

sandbox-disable:
	@$(RUN_SHELL_SCRIPT) ./scripts/backend-python.sh scripts/sandbox_toggle.py disable

# The CAD sandbox image (docker/sandbox-cad): the pinned AIO image plus OpenSCAD,
# PrusaSlicer and the Python mesh and CAD libraries the cad-modeling skill runs.
# It is built on this host and never pulled. Every launch path builds it in the
# background when it is missing or its sources changed; this target builds it
# now, in the foreground, with the same source label, so it counts as current.
# Both tags must match scripts/sandbox_toggle.py and scripts/sandbox_cad_image.sh
# (test_sandbox_cad_image.py); the image workflow reads SANDBOX_AIO_IMAGE.
SANDBOX_AIO_IMAGE = ghcr.io/agent-infra/sandbox:1.11.0
SANDBOX_CAD_IMAGE = deerflow-sandbox-cad:local
sandbox-cad-image:
	@$(RUN_SHELL_SCRIPT) ./scripts/sandbox_cad_image.sh build

# Standalone AIO sandbox container (docker/docker-compose.sandbox.yml).
# `make dev` auto-starts it when config selects base_url and it is unreachable;
# these targets give manual control. Lifecycle is yours — dev never destroys it.
sandbox-up:
	$(DOCKER_COMPOSE) -f $(SANDBOX_COMPOSE_FILE) up -d

sandbox-down:
	$(DOCKER_COMPOSE) -f $(SANDBOX_COMPOSE_FILE) down

sandbox-logs:
	$(DOCKER_COMPOSE) -f $(SANDBOX_COMPOSE_FILE) logs --tail=100 -f

# Manually pre-download the Camoufox browser binaries for the web_fetch backend.
# Large download — only relevant when tools.web_fetch backend is set to camoufox.
# Both the python package AND these browser binaries install automatically on
# every launch path (make dev/start, docker-start, up) once camoufox is selected
# (scripts/ensure_camoufox.py + the Dockerfile bake); this target is a manual
# pre-fetch for when you want the download to happen ahead of first launch.
fetch-browser:
	@$(BACKEND_UV_RUN) python -m camoufox fetch

# Refresh the two components this repo installs itself — the Camoufox browser
# binaries and the bundled SearXNG :latest image — neither of which self-updates
# after first install. Idempotent + best-effort (no-op when a component isn't in
# use or is already current). Runs inside the backend venv so camoufox imports.
auto-update:
	@$(BACKEND_UV_RUN) python ../scripts/update_camoufox_searxng.py --verbose

# Install / remove a daily `systemd --user` timer that runs `make auto-update`
# even when the app isn't launched (the local launch paths also run it, throttled
# to once a day). Prints an equivalent cron line where systemd --user is absent.
auto-update-install:
	@$(PYTHON) ./scripts/install_auto_update.py

auto-update-uninstall:
	@$(PYTHON) ./scripts/install_auto_update.py --uninstall

# Start all services in development mode (with hot-reloading)
# Ollama auto-populate + Camoufox browser fetch run inside scripts/serve.sh so
# every local launch path (dev/start, foreground/daemon) shares one code path.
dev:
	@$(PYTHON) ./scripts/check.py
	@$(RUN_SHELL_SCRIPT) ./scripts/serve.sh --dev

# Start all services in production mode (with optimizations).
# SKIP_FRONTEND_BUILD=1 reuses the existing frontend build instead of running
# `next build`; see scripts/serve.sh --skip-frontend-build.
start:
	@$(PYTHON) ./scripts/check.py
	@$(RUN_SHELL_SCRIPT) ./scripts/serve.sh --prod $(if $(filter 1,$(SKIP_FRONTEND_BUILD)),--skip-frontend-build)

# Start all services in daemon mode (background)
dev-daemon:
	@$(PYTHON) ./scripts/check.py
	@$(RUN_SHELL_SCRIPT) ./scripts/serve.sh --dev --daemon

# Start prod services in daemon mode (background)
start-daemon:
	@$(PYTHON) ./scripts/check.py
	@$(RUN_SHELL_SCRIPT) ./scripts/serve.sh --prod --daemon $(if $(filter 1,$(SKIP_FRONTEND_BUILD)),--skip-frontend-build)

# Start nginx alone in the foreground with the local dev config
nginx:
	@$(RUN_SHELL_SCRIPT) ./scripts/nginx.sh

# Stop all services
stop:
	@$(RUN_SHELL_SCRIPT) ./scripts/serve.sh --stop

# Two Gateways on shared Postgres, Redis and DEER_FLOW_HOME (scripts/dev_multi_instance.sh --help)
dev-multi:
	@$(RUN_SHELL_SCRIPT) ./scripts/dev_multi_instance.sh up

dev-multi-check:
	@$(RUN_SHELL_SCRIPT) ./scripts/dev_multi_instance.sh check

dev-multi-down:
	@$(RUN_SHELL_SCRIPT) ./scripts/dev_multi_instance.sh down

# Clean up: deletes local runtime data, not just temporary files. The guard
# runs before stop, which would otherwise stop a running stack's sandboxes.
clean:
	@$(RUN_SHELL_SCRIPT) ./scripts/check-data-not-in-use.sh
	@$(MAKE) --no-print-directory stop
	@echo "Deleting local runtime data in backend/.deer-flow ($(RUNTIME_DATA_CONTENTS)) and logs/*.log..."
	@-rm -rf backend/.deer-flow 2>/dev/null || true
	@-rm -rf logs/*.log 2>/dev/null || true
ifneq ($(OS),Windows_NT)
	@if [ -e backend/.deer-flow ]; then \
		echo "✗ backend/.deer-flow was not fully deleted: part of it is not yours to remove (the Docker stack may have created it as root)." >&2; \
		echo "  Remove what is left with: sudo rm -rf backend/.deer-flow" >&2; \
		exit 1; \
	fi
endif
	@echo "✓ Cleanup complete"

# ==========================================
# Docker Development Commands
# ==========================================

# Initialize Docker containers and install dependencies
docker-init:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh init

# Start Docker development environment
docker-start:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh start

# Stop Docker development environment
docker-stop:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh stop

# View Docker development logs
docker-logs:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh logs

# View Docker development logs
docker-logs-frontend:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh logs --frontend
docker-logs-gateway:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh logs --gateway
docker-logs-redis:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh logs --redis

# ==========================================
# Production Docker Commands
# ==========================================

# Build and start production services
up:
	@$(RUN_SHELL_SCRIPT) ./scripts/deploy.sh

# Start production services from pre-built images (no rebuild). Use this to apply
# config-only changes (e.g. BIND_HOST / PORT in .env) without the slow image rebuild.
up-start:
	@$(RUN_SHELL_SCRIPT) ./scripts/deploy.sh start

docker-start-nightly:
	@$(RUN_SHELL_SCRIPT) ./scripts/deploy.sh start-nightly

docker-stop-nightly: down

# Stop and remove production containers
down:
	@$(RUN_SHELL_SCRIPT) ./scripts/deploy.sh down

# Start only the SearXNG search container (backs the default web_search tool).
# All launch paths (make up / make docker-start / make dev / make start) already
# auto-detect or auto-start it via scripts/detect_searxng.py; this target is for
# manual control. Publishes 127.0.0.1:8088 to match config.yaml's default base_url.
searxng:
	@$(RUN_SHELL_SCRIPT) ./scripts/searxng.sh up

searxng-stop:
	@$(RUN_SHELL_SCRIPT) ./scripts/searxng.sh stop

# Start only the SolidCraft editor behind the Designs page's Edit tab (FORK.md §64),
# for a host-run stack: publishes 127.0.0.1:8090 for docker/nginx/nginx.local.conf.
# Every launch path starts it already when config.yaml runs the CAD sandbox image.
solidcraft:
	@$(RUN_SHELL_SCRIPT) ./scripts/solidcraft.sh up

solidcraft-stop:
	@$(RUN_SHELL_SCRIPT) ./scripts/solidcraft.sh stop

# ComfyUI service backing the local image/video tools (docker/docker-compose.comfyui.yml).
# A LONG-LIVED service, not a sandbox tenant: it keeps model weights on the GPU
# between requests, so it is started once and left running. Publishes
# 127.0.0.1:8188 to match media.comfyui.base_url's default.
# Every launch path already runs this for you when nothing answers on :8188
# (scripts/detect_comfyui.py, gated by DEER_FLOW_COMFYUI_AUTOSTART); these
# targets are the manual door and share one implementation with it. A ComfyUI
# you already run is always preferred — two instances on one card is how a GPU
# ends up thrashing.
comfy-up:
	@$(RUN_SHELL_SCRIPT) ./scripts/comfyui.sh up

comfy-down:
	@$(RUN_SHELL_SCRIPT) ./scripts/comfyui.sh down

comfy-logs:
	@$(RUN_SHELL_SCRIPT) ./scripts/comfyui.sh logs

# Model files are yours to supply — nothing is bundled or downloaded for you.
# These work against WHICHEVER ComfyUI is in use: the bundled container or an
# instance you already run (scripts/comfyui_models.py resolves the target's
# models directory the same way the Gateway resolves its endpoint).
#   make comfy-models
#   make comfy-model-add SOURCE=https://host/model.safetensors TYPE=checkpoints
comfy-models:
	@$(PYTHON) scripts/comfyui_models.py list

comfy-model-add:
	@$(PYTHON) scripts/comfyui_models.py add "$(SOURCE)" --type "$(TYPE)" $(if $(NAME),--name "$(NAME)",) $(if $(TARGET),--target "$(TARGET)",) $(if $(SHA256),--sha256 "$(SHA256)",)
# Follow production container logs (stack started by `make up`)
prod-logs:
	@$(RUN_SHELL_SCRIPT) ./scripts/docker.sh logs --prod
