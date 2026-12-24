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
