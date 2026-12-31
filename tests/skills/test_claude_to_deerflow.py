"""Offline tests for the claude-to-deerflow helper scripts.

Two stand-ins for the Gateway:

* The first tests run chat.sh unchanged with the real curl, against an
  in-process fake of the endpoints it calls on the loopback interface: the
  Gateway health check, thread creation and the streamed run.
* The credential tests put a fake ``curl`` on PATH. Like the real one, it
  rejects API calls that carry no credential (403 CSRF for POST, 401 for GET),
  checks a Bearer token before any session and refuses it on routes outside
  the PAT policy, and only serves thread history to POST with a JSON body.
  It reads ``-H @-`` headers from stdin and logs its argv, so the tests can
  check that the token never appears on the command line.
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = REPO_ROOT / "skills" / "public" / "claude-to-deerflow" / "scripts"
CHAT_SH = SCRIPTS / "chat.sh"
TOKEN = "dfp_test-token"
BASH = shutil.which("bash")

pytestmark = [
    pytest.mark.skipif(
        os.name != "posix", reason="the scripts and the curl double require Bash"
    ),
    pytest.mark.skipif(
        BASH is None or shutil.which("curl") is None,
        reason="the scripts need bash and curl",
    ),
]

_STREAM = 'event: values\ndata: {"messages": [{"type": "human", "content": "hi"}, {"type": "ai", "content": "Hello from DeerFlow"}]}\n\n'


class _FakeDeerFlow(BaseHTTPRequestHandler):
    thread_reply: tuple[int, str] = (200, json.dumps({"thread_id": "thread-1"}))

    def log_message(self, *args):  # keep pytest output clean
        pass

    def _reply(
        self, status: int, body: str, content_type: str = "application/json"
    ) -> None:
        data = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            self._reply(200, '{"status": "ok"}')
        else:
            self._reply(404, "{}")

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path == "/api/langgraph/threads":
            self._reply(*self.thread_reply)
        elif self.path == "/api/langgraph/threads/thread-1/runs/stream":
            self._reply(200, _STREAM, "text/event-stream")
        else:
            self._reply(404, "{}")


@pytest.fixture
def deerflow():
    handler = type("Handler", (_FakeDeerFlow,), {})
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield handler, f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        server.server_close()


def _closed_port_url() -> str:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    return f"http://127.0.0.1:{port}"


def _chat(url: str, **extra_env: str) -> subprocess.CompletedProcess[str]:
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith("DEERFLOW_")
    }
    env.update(
        {"DEERFLOW_URL": url, "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"},
        **extra_env,
    )
    return subprocess.run(
        [BASH, str(CHAT_SH), "hi", "", "flash"],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )


def test_prints_the_agent_reply_for_a_new_thread(deerflow):
    _, url = deerflow

    result = _chat(url)

    assert result.returncode == 0, result.stderr
    assert "Hello from DeerFlow" in result.stdout
    assert "Thread: thread-1" in result.stderr


@pytest.mark.parametrize(
    "reply",
    [(500, '{"detail": "boom"}'), (200, "not json")],
    ids=["server-error", "unparseable"],
)
def test_a_failed_thread_creation_reports_the_response(deerflow, reply):
    handler, url = deerflow
    handler.thread_reply = reply

    result = _chat(url)

    assert result.returncode == 1
    assert "ERROR: Failed to create thread. Response: " + reply[1] in result.stderr


def test_an_unreachable_thread_endpoint_reports_instead_of_exiting_silently(deerflow):
    # Health passes on the Gateway while the LangGraph URL refuses the
    # connection, so curl itself fails inside the thread creation.
    _, url = deerflow

    result = _chat(
        url, DEERFLOW_GATEWAY_URL=url, DEERFLOW_LANGGRAPH_URL=_closed_port_url()
    )

    assert result.returncode == 1
    assert "ERROR: Failed to create thread." in result.stderr


# --- Credentials, against a curl double ---

FAKE_CURL = r"""#!/usr/bin/env python3
import json, os, re, sys

args = sys.argv[1:]
url = next(a for a in args if a.startswith("http"))
path = re.sub(r"^https?://[^/]+", "", url)
method = args[args.index("-X") + 1] if "-X" in args else "GET"
headers = []
for i, a in enumerate(args[:-1]):
    if a != "-H":
        continue
    value = args[i + 1]
    if value.startswith("@"):
        source = sys.stdin if value == "@-" else open(value[1:], encoding="utf-8")
        headers.extend(line.strip() for line in source if line.strip())
    else:
        headers.append(value)
auth = next((h for h in headers if h.lower().startswith("authorization:")), None)
data = args[args.index("-d") + 1] if "-d" in args else None
with open(os.environ["CURL_LOG"], "a", encoding="utf-8") as log:
    log.write(json.dumps({"method": method, "path": path, "auth": auth, "data": data, "headers": headers, "argv": args}) + "\n")

PAT_ROUTES = [
    ("POST", r"/api/langgraph/threads"),
    ("POST", r"/api/langgraph/threads/search"),
    ("POST", r"/api/langgraph/threads/[^/]+/history"),
    ("POST", r"/api/langgraph/threads/[^/]+/runs/stream"),
    ("GET", r"/api/agents"),
]


def respond():
    if path == "/health":
        return 200, '{"status":"healthy"}'
    if auth is not None:
        if auth != "Authorization: Bearer " + os.environ["EXPECTED_TOKEN"]:
            return 401, '{"detail":"Invalid token"}'
        if not any(method == m and re.fullmatch(p, path) for m, p in PAT_ROUTES):
            return 403, '{"detail":"PAT credentials are not permitted on this route"}'
    elif not os.environ.get("SESSION"):
        if method == "POST":
            return 403, '{"detail":"CSRF token missing. Include X-CSRF-Token header."}'
        return 401, '{"detail":{"code":"not_authenticated","message":"Authentication required"}}'
    if path.endswith("/history"):
        if method != "POST":
            return 405, '{"detail":"Method Not Allowed"}'
        if data is None or "Content-Type: application/json" not in headers:
            return 422, '{"detail":"Field required"}'
        state = {"values": {"messages": [{"type": "ai", "content": "history answer"}]}}
        return 200, json.dumps([state])
    if path.endswith("/runs/stream"):
        values = {"messages": [{"type": "human", "content": "hi"}, {"type": "ai", "content": "answer from deerflow"}]}
        return 200, "event: values\ndata: " + json.dumps(values) + "\n"
    if path.endswith("/threads/search"):
        return 200, '[{"thread_id": "thread-1", "updated_at": "now", "values": {"title": "Hi"}}]'
    if path.endswith("/threads"):
        return 200, '{"thread_id": "thread-1"}'
    return 200, json.dumps({path.rsplit("/", 1)[-1]: []})


status, body = respond()
if "-o" in args:
    with open(args[args.index("-o") + 1], "w", encoding="utf-8") as out:
        out.write(body)
else:
    sys.stdout.write(body)
if "-w" in args:
    sys.stdout.write(str(status))
"""


def _run(
    tmp_path: Path,
    script: str,
    *args: str,
    token: str | None = None,
    session: bool = False,
) -> tuple[subprocess.CompletedProcess[str], list[dict]]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    curl = bin_dir / "curl"
    curl.write_text(FAKE_CURL, encoding="utf-8", newline="\n")
    curl.chmod(0o755)
    log = tmp_path / "curl.log"
    env = {k: v for k, v in os.environ.items() if not k.startswith("DEERFLOW_")}
    env.pop("SESSION", None)
    env.update(
        PATH=f"{bin_dir}{os.pathsep}{os.environ['PATH']}",
        CURL_LOG=str(log),
        EXPECTED_TOKEN=TOKEN,
        DEERFLOW_URL="http://deerflow.invalid:2026",
    )
    if token is not None:
        env["DEERFLOW_TOKEN"] = token
    if session:
        # Stands in for a valid session cookie or DEER_FLOW_AUTH_DISABLED=1.
        env["SESSION"] = "1"
    result = subprocess.run(
        [BASH, str(SCRIPTS / script), *args],
        check=False,
        env=env,
        capture_output=True,
        encoding="utf-8",
        timeout=30,
    )
    calls = (
        [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()]
        if log.exists()
        else []
    )
    return result, calls


def test_chat_sends_the_token_on_every_api_call(tmp_path: Path) -> None:
    result, calls = _run(tmp_path, "chat.sh", "hi", "", "flash", token=TOKEN)

    assert result.returncode == 0, result.stderr
    assert "answer from deerflow" in result.stdout
    api_calls = [c for c in calls if c["path"] != "/health"]
    assert [c["path"].rsplit("/", 1)[-1] for c in api_calls] == ["threads", "stream"]
    assert all(c["auth"] == f"Authorization: Bearer {TOKEN}" for c in api_calls)
    assert not any(TOKEN in arg for c in calls for arg in c["argv"])


@pytest.mark.parametrize(
    ("args", "expected"),
    [
        (("threads",), "thread-1"),
        (("agents",), "agents"),
        (("thread", "thread-1"), "history answer"),
    ],
)
def test_status_sends_the_token_on_pat_routes(
    tmp_path: Path, args: tuple[str, ...], expected: str
) -> None:
    result, calls = _run(tmp_path, "status.sh", *args, token=TOKEN)

    assert result.returncode == 0, result.stderr
    assert expected in result.stdout
    assert [c["auth"] for c in calls] == [f"Authorization: Bearer {TOKEN}"]
    assert not any(TOKEN in arg for arg in calls[0]["argv"])


@pytest.mark.parametrize("command", ["models", "skills", "memory"])
def test_status_keeps_the_token_off_session_only_routes(
    tmp_path: Path, command: str
) -> None:
    result, calls = _run(tmp_path, "status.sh", command, token=TOKEN, session=True)

    assert result.returncode == 0, result.stderr
    assert f'"{command}"' in result.stdout
    assert [c["auth"] for c in calls] == [None]


def test_status_thread_posts_a_history_request(tmp_path: Path) -> None:
    result, calls = _run(tmp_path, "status.sh", "thread", "thread-1", token=TOKEN)

    assert result.returncode == 0, result.stderr
    assert "[ai] history answer" in result.stdout
    [call] = calls
    assert call["method"] == "POST"
    assert call["path"] == "/api/langgraph/threads/thread-1/history"
    assert json.loads(call["data"]) == {}
    assert "Content-Type: application/json" in call["headers"]


def test_status_fails_on_an_http_error(tmp_path: Path) -> None:
    result, _ = _run(tmp_path, "status.sh", "models")

    assert result.returncode == 1
    assert result.stdout == ""
    assert "HTTP 401" in result.stderr


def test_chat_without_token_sends_no_header_and_names_the_variable(
    tmp_path: Path,
) -> None:
    result, calls = _run(tmp_path, "chat.sh", "hi")

    assert result.returncode == 1
    assert all(c["auth"] is None for c in calls)
    assert "CSRF token missing" in result.stderr
    assert "DEERFLOW_TOKEN" in result.stderr
