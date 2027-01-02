"""The running install, spoken to as the Designs page speaks to it.

Every design goes through the extension's own backend actions over HTTP, so a
result is a statement about the install the owner uses, not about a copy of its
code in this process.
"""

from __future__ import annotations

import json
import os
import re
import secrets
from collections.abc import Mapping
from typing import Any
from urllib.parse import quote

import httpx

from .tasks import BenchError

#: nginx, the one port both `make dev` and `make up` publish.
DEFAULT_BASE_URL = "http://localhost:2026"
TOKEN_VARIABLE = "DEER_FLOW_API_TOKEN"
NAMESPACE = "cad-design"
#: Forces a design's brief for a bench arm. Without it every arm would run the same text.
FORCE_ACTION = "set_variant"
NEEDED_ACTIONS = ("list_designs", "create_design", "get_design", "prompt", "run_status", "messages", "cancel", FORCE_ACTION)
MAX_MESSAGES = 200
MAX_FILE_BYTES = 8 * 1024 * 1024
#: Modes that keep the work in one agent. The delegating ones spread a design over
#: subagents, which run without the design brief the bench compares.
MODES = ("flash", "thinking", "pro")
CONTAINER_HINT = "This install runs no CAD container per conversation, so a design cannot render. Run `make sandbox-enable MODE=container`, restart the Gateway and see docs/guide/cad-design.md."
SIGN_IN_HINT = (
    f"The Gateway wants a signed-in owner. Set {TOKEN_VARIABLE} to the value of the access_token cookie of your signed-in browser. "
    "A personal access token (dfp_...) does not work: the Gateway opens only some of the routes a bench needs to one."
)


class Unreachable(BenchError):
    """The Gateway did not answer; a run in progress may still be fine."""


class Refused(BenchError):
    """The Gateway answered with an error status."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def auth_headers(token: str | None) -> dict[str, str]:
    """The owner's credential from the environment, never from a flag or a file.

    A session token goes as the page sends it: the session cookie and the
    double-submit CSRF pair, whose value the client picks. An install without a
    login (the default) needs none and ignores what it gets.
    """
    if not token:
        return {}
    if not re.fullmatch(r"[A-Za-z0-9._~+/=-]+", token):
        raise BenchError(f"{TOKEN_VARIABLE} holds characters no token has.")
    if token.startswith("dfp_"):
        return {"Authorization": f"Bearer {token}"}
    csrf = secrets.token_urlsafe(32)
    return {"Cookie": f"access_token={token}; csrf_token={csrf}", "X-CSRF-Token": csrf}


# -- the run context the page sends -------------------------------------------------------
#
# The page asks the host's composer controls (frontend/src/core/extensions/composer-controls.ts,
# pluginRunContext) for the context of the chosen model and mode. This is that answer for a
# fresh selection. contracts/cad_bench_run_context.json holds cases that the frontend's test
# and this package's test both check, so the two cannot drift apart unseen.

_EFFORT_PRESETS = {"flash": "minimal", "thinking": "low", "pro": "medium"}
_XHIGH_EFFORT_PRESETS = {"flash": "minimal", "thinking": "medium", "pro": "high"}
_LEGACY_DEFAULTS = {"thinking": "low", "pro": "medium"}


def run_context(model: Mapping[str, Any], mode: str) -> dict[str, Any]:
    """What the page sends for this model and mode; ``model`` is an entry of ``/api/models``."""
    reasoning = model.get("reasoning") or {}
    thinking = reasoning.get("thinking", "unsupported")
    if thinking == "unsupported" and mode == "thinking":
        mode = "flash"
    if thinking == "required" and mode == "flash":
        mode = "thinking"
    context: dict[str, Any] = {"model_name": model["name"], "mode": mode, "thinking_enabled": mode != "flash", "is_plan_mode": mode == "pro", "subagent_enabled": False}
    effort = _LEGACY_DEFAULTS.get(mode)
    ladder = reasoning.get("effort")
    if reasoning.get("source") == "contract" and ladder:
        values = ladder.get("values") or []
        preset = (_XHIGH_EFFORT_PRESETS if "xhigh" in values else _EFFORT_PRESETS)[mode]
        effort = preset if preset in values else (ladder.get("aliases") or {}).get(preset) or ladder.get("default") or effort
    if effort is not None:
        context["reasoning_effort"] = effort
    return context


class Gateway:
    def __init__(self, base_url: str = DEFAULT_BASE_URL, *, token: str | None = None, transport: httpx.BaseTransport | None = None):
        # trust_env off: the owner's session must not pass through a proxy of the environment.
        self._http = httpx.Client(base_url=base_url, headers=auth_headers(token), timeout=60, transport=transport, trust_env=False)
        self.base_url = base_url

    @classmethod
    def from_environment(cls, base_url: str) -> Gateway:
        return cls(base_url, token=os.environ.get(TOKEN_VARIABLE))

    def _request(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        try:
            response = self._http.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise Unreachable(f"The Gateway at {self.base_url} does not answer ({type(exc).__name__}). Is the stack up?") from exc
        if response.status_code in (502, 504):  # nginx without its Gateway, or an action that timed out
            raise Unreachable(f"{path} on {self.base_url} answered {response.status_code}: the Gateway is down or overloaded.")
        if response.status_code == 401:
            raise Refused(401, SIGN_IN_HINT)
        if response.is_error:
            raise Refused(response.status_code, f"{path} answered {response.status_code}: {self._detail(response)}")
        return response

    @staticmethod
    def _detail(response: httpx.Response) -> str:
        try:
            detail = response.json().get("detail")
        except (ValueError, AttributeError):
            detail = None
        text = str(detail or response.text[:300])
        needs_owner = "PAT" in text or "CSRF" in text or "signed-in" in text
        return f"{text.rstrip('.')}. {SIGN_IN_HINT}" if needs_owner else text

    def _json(self, method: str, path: str, **kwargs: Any) -> Any:
        response = self._request(method, path, **kwargs)
        try:
            return response.json()
        except ValueError:
            raise Refused(response.status_code, f"{path} did not answer with JSON. Is {self.base_url} this install's address?") from None

    # -- before the first run ----------------------------------------------------------------

    def plugin(self) -> dict[str, Any]:
        """The extension as the Gateway loaded it, or why it cannot be benched."""
        entry = next((item for item in self._json("GET", "/api/plugins") if item.get("namespace") == NAMESPACE), None)
        if entry is None:
            raise BenchError(f"The {NAMESPACE} extension is not installed on {self.base_url}.")
        if not entry.get("settings", {}).get("enabled", True):
            raise BenchError(f"The {NAMESPACE} extension is switched off (Settings, Extensions).")
        missing = [name for name in NEEDED_ACTIONS if name not in entry.get("backend_actions", [])]
        if missing:
            raise BenchError(f"The installed {NAMESPACE} extension has no action {', '.join(missing)}, so the bench cannot force an arm. Update the extension and restart the Gateway.")
        return entry

    def models(self) -> list[dict[str, Any]]:
        answer = self._json("GET", "/api/models")
        return answer["models"] if isinstance(answer, dict) else answer

    def memory_on(self) -> bool:
        """Whether this install's memory takes part in design runs; False when it does not say."""
        try:
            return self._json("GET", "/api/memory/config").get("enabled") is True
        except (BenchError, AttributeError):
            return False

    # -- the page's actions ------------------------------------------------------------------

    def action(self, name: str, payload: Mapping[str, Any]) -> dict[str, Any]:
        return self._json("POST", f"/api/plugins/{NAMESPACE}/actions/{name}", json=dict(payload))

    def force(self, design_id: str, variant: str | None, notes: bool | None) -> dict[str, Any]:
        """Hold the design to one brief, in the extension's store; the run's request stays the page's."""
        return self.action(FORCE_ACTION, {"design_id": design_id, "variant": variant, "notes": notes})

    def prompt(self, design_id: str, text: str, context: Mapping[str, Any]) -> dict[str, Any]:
        """The page's request for a design without versions (ui/page.js sendPrompt)."""
        return self.action("prompt", {"design_id": design_id, "text": text, "context": dict(context)})

    def conversation(self, design_id: str) -> list[dict[str, Any]]:
        """Every message of the design, oldest first."""
        rows: list[dict[str, Any]] = []
        before: dict[str, int] = {}
        while True:
            page = self.action("messages", {"design_id": design_id, "limit": MAX_MESSAGES, **before})
            rows = page["messages"] + rows
            if not page.get("has_more") or not page.get("next_before_seq"):
                return rows
            before = {"before_seq": page["next_before_seq"]}

    # -- the host's records ------------------------------------------------------------------

    def run(self, thread_id: str, run_id: str) -> dict[str, Any]:
        return self._json("GET", f"/api/threads/{thread_id}/runs/{run_id}")

    def busy(self, thread_id: str) -> bool:
        """Whether the chat still counts as running, which it does until the Gateway has written all its last run left.

        Only the list of chats has that status; the route of one chat derives its own from the checkpoint.
        """
        running = self._json("POST", "/api/threads/search", json={"status": "running", "limit": 1000})
        return any(chat["thread_id"] == thread_id for chat in running)

    def versions(self, thread_id: str, folder: str) -> list[int]:
        """The numbers of the version folders in the design folder; none when the run made no folder."""
        try:
            listing = self._json("GET", f"/api/threads/{thread_id}/files", params={"path": folder})
        except Refused as exc:
            # 404: no such folder. 400 and 403: the run put a file or a link there instead.
            if exc.status in (400, 403, 404):
                return []
            raise
        names = [entry.get("name", "") for entry in listing.get("entries", []) if entry.get("kind") == "directory"]
        return sorted(int(name[1:]) for name in names if re.fullmatch(r"v[1-9][0-9]{0,5}", name))

    def read_json(self, thread_id: str, path: str) -> Any:
        """A file the run wrote, parsed; None when it is missing, too large or no JSON."""
        try:
            response = self._request("GET", f"/api/threads/{thread_id}/artifacts{quote(path)}")
        except Refused as exc:
            # A 4xx is about what the run left there. Anything else is the Gateway's
            # trouble, and must not be graded as a part that was never made.
            if exc.status == 401 or exc.status >= 500:
                raise
            return None
        if len(response.content) > MAX_FILE_BYTES:
            return None
        try:
            return json.loads(response.content)
        except (ValueError, RecursionError):
            return None
