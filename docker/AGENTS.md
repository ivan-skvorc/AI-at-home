# Docker, nginx and provisioner (`docker/`)

Compose files, nginx configuration and the sandbox provisioner. The Helm chart
in `deploy/helm/` carries the same nginx routes.

```bash
cd backend && python -m pytest tests -q -k "nginx or compose or sigterm"
```

- **Place the browser-stream and computer-stream WebSocket locations before the
  generic threads location** in the Docker, local and Helm nginx configs. nginx
  takes the first matching regex.
- **Publish a port with an explicit bind address.** A bare `"${PORT}:2026"`
  binds `0.0.0.0`. Both Compose files default the host to `127.0.0.1`. Only the
  published nginx port is external.
- **A changed mounted file reaches a running container only through its label.**
  Compose does not look at the content, so `export_mounted_config_ids`
  (`scripts/docker_launch_lib.sh`) puts a checksum in the service's labels. A
  fresh install works without it, an updated one silently keeps the old file.
- **Keep the SolidCraft editor in its sandbox** (FORK.md §64). `/solidcraft/` is
  another project's app at the origin that holds the login; `allow-same-origin`,
  or a lost sandbox header, lets its script act as the user and changes nothing
  you can see. Its image and `solidcraft-cli` in `sandbox-cad/` are one version.
- **A dev `environment:` entry outranks `env_file`.** `scripts/docker.sh` passes
  the root `.env` with `--env-file`, so `${VAR:-}` resolves from it. A Compose
  call from `docker/` without that flag sees only the shell, and the entry's
  empty default replaces the value from `env_file`. Where that would lose an
  address the owner set, write the entry like `DEER_FLOW_COMFYUI_BASE_URL`,
  which takes another name while there is no value.
- **The root `PORT` controls Docker ingress only.** Local Next.js stays on
  `3000`, so a value in `.env` cannot redirect the wait for the dev port.
- **Production starts the Gateway with the image's Python and `exec`**, and
  Compose sets `init: true`, so SIGTERM reaches the Gateway.
- **In PVC mode the provisioner declares the user-data volume once.** Extra
  mounts and Lark broker credential mounts reuse it with their own sub-paths.
  Credential mounts stay broker-only, and hostPath mode keeps distinct volumes.
- **Keep local temp paths relative to the checkout** and aligned with
  `scripts/serve.sh` and `scripts/nginx.sh`. Docker log and restart commands
  resolve `DEER_FLOW_ROOT` from the checkout before they call Compose, the same
  as start and stop.
