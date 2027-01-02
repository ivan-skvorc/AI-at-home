"""Tests for scripts/sync-ollama-models.py config-integrity behavior.

The script is a text-surgery editor for the `models:` section. These tests pin:
- it refuses to edit a config with duplicate top-level keys (which would make
  it edit a section the application never reads);
- regeneration is idempotent — re-running sync on its own output is a no-op.
"""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "sync-ollama-models.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("sync_ollama_models", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sync_ollama = _load_script()


@pytest.fixture(autouse=True)
def _no_saved_gpu_memory(tmp_path, monkeypatch):
    """Point the sync's Settings store at an empty home, not the developer's."""
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path / "deer-flow-home"))


CLEAN_CONFIG = """config_version: 3
models:
  - name: hand-edited
    use: langchain_openai:ChatOpenAI
    model: gpt-test
sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
"""


class TestDuplicateTopLevelKeys:
    def test_duplicate_sandbox_aborts_with_both_line_numbers(self):
        text = "sandbox:\n  use: a\nmodels: []\nsandbox:\n  use: b\n"
        with pytest.raises(SystemExit) as excinfo:
            sync_ollama.check_duplicate_top_level_keys(text, "config.yaml")
        message = str(excinfo.value)
        assert "duplicate top-level key 'sandbox'" in message
        assert "first defined at line 1" in message
        assert "duplicated at line 4" in message

    def test_duplicate_models_aborts(self):
        text = "models: []\nsandbox:\n  use: a\nmodels: []\n"
        with pytest.raises(SystemExit) as excinfo:
            sync_ollama.check_duplicate_top_level_keys(text, "config.yaml")
        assert "duplicate top-level key 'models'" in str(excinfo.value)

    def test_clean_config_passes(self):
        sync_ollama.check_duplicate_top_level_keys(CLEAN_CONFIG, "config.yaml")

    def test_indented_and_commented_lines_are_not_top_level_keys(self):
        text = "models:\n  - name: a\n    model: b\n# models: in a comment\n  # sandbox: nested comment\nsandbox:\n  use: x\n"
        sync_ollama.check_duplicate_top_level_keys(text, "config.yaml")


class TestSyncIdempotence:
    def test_double_sync_is_byte_identical(self):
        models = [("qwen3:8b", ["tools"]), ("llava:13b", ["vision"])]
        once = sync_ollama.sync(CLEAN_CONFIG, models)
        twice = sync_ollama.sync(once, models)
        assert once == twice
        # hand-edited entry outside the markers is preserved
        assert "hand-edited" in once
        assert once.count(sync_ollama.BEGIN_MARKER) == 1
        assert once.count(sync_ollama.END_MARKER) == 1

    def test_sync_with_no_models_removes_managed_block_only(self):
        models = [("qwen3:8b", ["tools"])]
        with_block = sync_ollama.sync(CLEAN_CONFIG, models)
        removed = sync_ollama.sync(with_block, [])
        assert sync_ollama.BEGIN_MARKER not in removed
        assert "hand-edited" in removed


class TestBaseUrl:
    """base_url written into entries is decoupled from the query host so the
    Docker launch paths can record a container-reachable URL (#Docker path)."""

    def test_default_base_url_is_localhost(self):
        out = sync_ollama.sync(CLEAN_CONFIG, [("qwen3:8b", ["tools"])])
        assert "base_url: http://localhost:11434" in out

    def test_render_entry_uses_provided_base_url(self):
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], "http://host.docker.internal:11434")
        assert "base_url: http://host.docker.internal:11434" in entry

    def test_sync_writes_container_base_url(self):
        out = sync_ollama.sync(CLEAN_CONFIG, [("qwen3:8b", ["tools"])], base_url="http://host.docker.internal:11434")
        assert "base_url: http://host.docker.internal:11434" in out
        assert "base_url: http://localhost:11434" not in out

    def test_container_base_url_double_sync_idempotent(self):
        base = "http://host.docker.internal:11434"
        models = [("qwen3:8b", ["tools"])]
        once = sync_ollama.sync(CLEAN_CONFIG, models, base_url=base)
        twice = sync_ollama.sync(once, models, base_url=base)
        assert once == twice


class TestContainerizeBaseUrl:
    def test_localhost_is_rewritten_to_host_gateway(self):
        assert sync_ollama.containerize_base_url("http://localhost:11434") == "http://host.docker.internal:11434"

    def test_loopback_ip_is_rewritten(self):
        assert sync_ollama.containerize_base_url("http://127.0.0.1:11434") == "http://host.docker.internal:11434"

    def test_ipv6_loopback_is_rewritten(self):
        assert sync_ollama.containerize_base_url("http://[::1]:11434") == "http://host.docker.internal:11434"

    def test_port_is_preserved(self):
        assert sync_ollama.containerize_base_url("http://localhost:1234") == "http://host.docker.internal:1234"

    def test_remote_host_is_left_unchanged(self):
        # A genuinely remote Ollama is already reachable from a container.
        assert sync_ollama.containerize_base_url("http://server.lan:11434") == "http://server.lan:11434"


class TestContainerOllamaWarning:
    """--container writes host.docker.internal, which resolves to the Docker
    bridge gateway on Linux. A loopback-only host Ollama (its default binding)
    refuses those connections, so the sync must warn with the exact fix."""

    @staticmethod
    def _docker(responses: dict[str, str | None]):
        def run(args, timeout=5.0):
            return responses.get(args[0])

        return run

    def test_warns_when_gateway_unreachable(self):
        docker = self._docker({"info": "Ubuntu 24.04", "network": "172.17.0.1\n"})
        warning = sync_ollama.container_ollama_warning("http://host.docker.internal:11434", docker=docker, probe=lambda url: False)
        assert warning is not None
        assert "OLLAMA_HOST=0.0.0.0" in warning
        assert "172.17.0.1" in warning

    def test_probes_gateway_at_base_url_port(self):
        probed: list[str] = []
        docker = self._docker({"info": "Ubuntu 24.04", "network": "172.17.0.1\n"})

        def probe(url: str) -> bool:
            probed.append(url)
            return True

        assert sync_ollama.container_ollama_warning("http://host.docker.internal:12345", docker=docker, probe=probe) is None
        assert probed == ["http://172.17.0.1:12345"]

    def test_silent_when_gateway_answers(self):
        docker = self._docker({"info": "Ubuntu 24.04", "network": "172.17.0.1\n"})
        assert sync_ollama.container_ollama_warning("http://host.docker.internal:11434", docker=docker, probe=lambda url: True) is None

    def test_silent_on_docker_desktop(self):
        # Docker Desktop proxies host loopback for host.docker.internal.
        docker = self._docker({"info": "Docker Desktop\n", "network": "192.168.65.1\n"})
        assert sync_ollama.container_ollama_warning("http://host.docker.internal:11434", docker=docker, probe=lambda url: False) is None

    def test_silent_when_gateway_cannot_be_determined(self):
        docker = self._docker({"info": "Ubuntu 24.04", "network": None})
        assert sync_ollama.container_ollama_warning("http://host.docker.internal:11434", docker=docker, probe=lambda url: False) is None

    def test_silent_for_non_alias_base_url(self):
        # A remote Ollama recorded verbatim needs no bridge-gateway reachability.
        docker = self._docker({"info": "Ubuntu 24.04", "network": "172.17.0.1\n"})
        assert sync_ollama.container_ollama_warning("http://server.lan:11434", docker=docker, probe=lambda url: False) is None


class TestResolveBaseUrl:
    def test_explicit_base_url_wins(self):
        resolved = sync_ollama.resolve_base_url("http://localhost:11434", "http://custom:9999", container=True)
        assert resolved == "http://custom:9999"

    def test_container_rewrites_loopback(self):
        resolved = sync_ollama.resolve_base_url("http://localhost:11434", None, container=True)
        assert resolved == "http://host.docker.internal:11434"

    def test_no_flags_keeps_query_host(self):
        # Non-container local runtime records the query host verbatim, so a
        # remote OLLAMA_HOST is written correctly instead of a bogus localhost.
        resolved = sync_ollama.resolve_base_url("http://server.lan:11434", None, container=False)
        assert resolved == "http://server.lan:11434"


class TestParseContextLength:
    """The model's native context window is read from /api/show -> model_info."""

    def test_reads_architecture_scoped_key(self):
        show = {"model_info": {"general.architecture": "qwen3", "qwen3.context_length": 40960}}
        assert sync_ollama.parse_context_length(show) == 40960

    def test_falls_back_to_any_context_length_key(self):
        # Architecture missing/mismatched: still find the *.context_length entry.
        show = {"model_info": {"llama.context_length": 8192}}
        assert sync_ollama.parse_context_length(show) == 8192

    def test_missing_model_info_returns_none(self):
        assert sync_ollama.parse_context_length({"capabilities": ["tools"]}) is None

    def test_missing_context_length_returns_none(self):
        show = {"model_info": {"general.architecture": "phi3"}}
        assert sync_ollama.parse_context_length(show) is None

    def test_bool_is_not_treated_as_context_length(self):
        # bool is a subclass of int — guard against `enable: true` style keys.
        show = {"model_info": {"x.context_length": True}}
        assert sync_ollama.parse_context_length(show) is None

    def test_float_is_coerced_to_int(self):
        show = {"model_info": {"general.architecture": "gemma", "gemma.context_length": 8192.0}}
        assert sync_ollama.parse_context_length(show) == 8192


class TestResolveNumCtx:
    def test_clamps_native_to_cap(self):
        assert sync_ollama.resolve_num_ctx(131072, cap=32768) == 32768

    def test_native_below_cap_is_kept(self):
        assert sync_ollama.resolve_num_ctx(8192, cap=32768) == 8192

    def test_cap_zero_uses_full_native(self):
        assert sync_ollama.resolve_num_ctx(131072, cap=0) == 131072

    def test_unknown_native_returns_none(self):
        assert sync_ollama.resolve_num_ctx(None) is None
        assert sync_ollama.resolve_num_ctx(0) is None


class TestRenderEntryNumCtx:
    def test_num_ctx_written_when_known(self):
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], num_ctx=32768)
        assert "num_ctx: 32768" in entry

    def test_context_window_mirrors_num_ctx(self):
        # num_ctx is the provider kwarg; context_window is what the UI indicator
        # and the cost-aware routing guard read. Without it the guard sees None
        # and short-circuits, so a prompt too large for the model is routed to
        # it anyway.
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], num_ctx=32768)
        assert "context_window: 32768" in entry

    def test_no_context_window_line_when_the_window_is_unknown(self):
        entry = sync_ollama.render_entry("mystery:7b", ["tools"])
        assert "context_window" not in entry

    def test_num_predict_never_exceeds_context(self):
        # A small context window shrinks the output budget so the prompt still fits.
        entry = sync_ollama.render_entry("old:7b", ["tools"], num_ctx=4096)
        assert "num_ctx: 4096" in entry
        assert "num_predict: 2048" in entry

    def test_default_num_predict_when_context_is_large(self):
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], num_ctx=32768)
        assert f"num_predict: {sync_ollama.DEFAULT_NUM_PREDICT}" in entry

    def test_no_num_ctx_line_when_unknown(self):
        # Backward-compatible: unknown context length leaves Ollama's own default.
        entry = sync_ollama.render_entry("mystery", ["tools"])
        assert "num_ctx" not in entry
        assert f"num_predict: {sync_ollama.DEFAULT_NUM_PREDICT}" in entry


class TestWeightSizeReachesTheEntry:
    """The `/api/tags` size must actually travel into the written entry.

    `render_entry` accepting a size proves nothing on its own: the field is
    silent when broken — every entry stays valid, the sync stays idempotent, and
    the picker simply shows no size for any model, which looks exactly like a
    daemon that did not report one. This drives `main()` end to end so the drop
    is a failure rather than a blank chip.
    """

    def _run(self, monkeypatch, capsys, tmp_path, tags):
        config = tmp_path / "config.yaml"
        config.write_text(CLEAN_CONFIG)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: tags)
        monkeypatch.setattr(
            sync_ollama,
            "fetch_show",
            lambda host, name, timeout=5.0: {"capabilities": ["tools"], "model_info": {"general.architecture": "qwen3", "qwen3.context_length": 40960}},
        )
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run"])
        assert sync_ollama.main() == 0
        return capsys.readouterr().out

    def test_the_size_from_api_tags_lands_in_the_entry(self, monkeypatch, capsys, tmp_path):
        out = self._run(monkeypatch, capsys, tmp_path, [{"name": "qwen3:8b", "size": 5_200_000_000}])
        assert "- name: qwen3:8b" in out
        assert "size_bytes: 5200000000" in out

    def test_a_daemon_that_reports_no_size_still_writes_the_entry(self, monkeypatch, capsys, tmp_path):
        out = self._run(monkeypatch, capsys, tmp_path, [{"name": "qwen3:8b"}])
        assert "- name: qwen3:8b" in out
        assert "size_bytes" not in out


class TestRenderEntryWeightSize:
    """The weights a local model puts on the GPU, written for the model picker.

    The picker shows it next to the context window because those are the two
    halves of one question: a 20 GiB model and a 32K window do not both fit on a
    24 GiB card, and until the number was on the row the only way to find that
    out was to select the model and watch the daemon offload to CPU.
    """

    def test_size_written_when_the_daemon_reports_it(self):
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], size_bytes=5_200_000_000)
        assert "size_bytes: 5200000000" in entry

    def test_no_size_line_when_the_daemon_does_not_report_one(self):
        # /api/tags is the only source; an entry written without it must stay
        # valid rather than carrying a zero the UI would render as "0 B".
        assert "size_bytes" not in sync_ollama.render_entry("mystery:7b", ["tools"])
        assert "size_bytes" not in sync_ollama.render_entry("mystery:7b", ["tools"], size_bytes=0)

    def test_size_is_written_as_an_integer(self):
        # /api/tags returns a JSON number; a float would land in config.yaml as
        # `5200000000.0`, which ModelConfig's `int | None` rejects at load.
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], size_bytes=5_200_000_000.0)
        assert "size_bytes: 5200000000" in entry


class TestRenderEntryKvBytesPerToken:
    """The cache half of a local model's GPU footprint, written for the Gateway.

    ``size_bytes`` alone answers "will the weights fit"; the subagent
    GPU-residency gate has to answer "will the weights *and the window this
    entry asks for* fit, twice", and the per-token cache cost is the only
    missing term. It is computed here already — the num_ctx sizing is built on
    it — and nowhere else in the stack, so not writing it means the runtime
    silently costs a local model at its weights and over-admits.
    """

    def test_the_per_token_cache_cost_is_written(self):
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], size_bytes=5_200_000_000, kv_bytes_per_token=131072.0)
        assert "kv_bytes_per_token: 131072" in entry

    def test_no_line_when_the_geometry_did_not_yield_one(self):
        # `parse_kv_bytes_per_token` returns None for a payload that does not
        # expose the geometry. A zero written into config.yaml would be read as
        # "this model has no cache", which is worse than an absent field: absent
        # means "unknown" and leaves the dispatch ungated.
        assert "kv_bytes_per_token" not in sync_ollama.render_entry("mystery:7b", ["tools"], size_bytes=1)
        assert "kv_bytes_per_token" not in sync_ollama.render_entry("mystery:7b", ["tools"], size_bytes=1, kv_bytes_per_token=0)

    def test_the_value_is_rounded_rather_than_written_as_a_float_repr(self):
        # q8_0 and q4_0 make this a non-terminating fraction; `%g` on the raw
        # float would put a 17-digit number in a file people hand-edit.
        entry = sync_ollama.render_entry("qwen3:8b", ["tools"], size_bytes=1, kv_bytes_per_token=64 * 8 * (128 + 128) * (34 / 32))
        assert "kv_bytes_per_token: 139264" in entry

    def test_the_sync_writes_it_from_the_same_show_payload_the_sizing_uses(self, monkeypatch, capsys, tmp_path):
        config = tmp_path / "config.yaml"
        config.write_text(CLEAN_CONFIG)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: [{"name": "qwen3:8b", "size": 5_200_000_000}])
        monkeypatch.setattr(sync_ollama, "fetch_show", lambda host, name, timeout=5.0: QWEN3_SHOW)
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run"])
        assert sync_ollama.main() == 0
        out = capsys.readouterr().out
        expected = sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW)
        assert expected is not None
        # Written even with no `ollama.vram_gb` configured: it is a property of
        # the model, not of this machine's card, so declaring a budget later
        # must not require another /api/show round trip.
        assert f"kv_bytes_per_token: {round(expected, 3):g}" in out


class TestSyncNumCtxIdempotence:
    def test_three_tuple_entries_write_num_ctx_and_stay_idempotent(self):
        models = [("qwen3:8b", ["tools"], 32768), ("llava:13b", ["vision"], 8192)]
        once = sync_ollama.sync(CLEAN_CONFIG, models)
        twice = sync_ollama.sync(once, models)
        assert once == twice
        assert "num_ctx: 32768" in once
        assert "num_ctx: 8192" in once
        assert "hand-edited" in once

    def test_two_tuple_entries_still_supported(self):
        # Pre-existing (name, caps) callers keep working — no num_ctx emitted.
        once = sync_ollama.sync(CLEAN_CONFIG, [("qwen3:8b", ["tools"])])
        assert "num_ctx" not in once

    def test_five_tuple_entries_write_the_weight_size_and_stay_idempotent(self):
        models = [("qwen3:8b", ["tools"], 32768, "30m", 5_200_000_000)]
        once = sync_ollama.sync(CLEAN_CONFIG, models)
        twice = sync_ollama.sync(once, models)
        assert once == twice
        assert "size_bytes: 5200000000" in once
        assert "keep_alive: 30m" in once

    def test_shorter_tuples_still_omit_the_weight_size(self):
        # The tail is read positionally so a caller that has not been taught
        # about the new field keeps working — the same back-compatibility
        # `keep_alive` relies on (FORK.md §1's checklist row).
        once = sync_ollama.sync(CLEAN_CONFIG, [("qwen3:8b", ["tools"], 32768, "30m")])
        assert "size_bytes" not in once
        assert "num_ctx: 32768" in once


# ── VRAM-aware context sizing ────────────────────────────────────────────────

# Realistic /api/show geometry for qwen3:8b (GQA: 32 query heads, 8 KV heads).
QWEN3_SHOW = {
    "capabilities": ["tools", "thinking"],
    "model_info": {
        "general.architecture": "qwen3",
        "qwen3.block_count": 36,
        "qwen3.context_length": 40960,
        "qwen3.embedding_length": 4096,
        "qwen3.attention.head_count": 32,
        "qwen3.attention.head_count_kv": 8,
        "qwen3.attention.key_length": 128,
        "qwen3.attention.value_length": 128,
    },
}

GIB = 1024**3
QWEN3_WEIGHTS = 5_200_000_000  # ~q4_K_M on disk


class TestParseKvBytesPerToken:
    """KV cache per token = layers x kv_heads x (key_dim + value_dim) x bytes/element."""

    def test_f16_geometry(self):
        assert sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW) == 36 * 8 * 256 * 2.0

    def test_q8_0_shrinks_per_token_cost(self):
        f16 = sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW, "f16")
        q8 = sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW, "q8_0")
        assert q8 == 36 * 8 * 256 * (34 / 32)
        assert q8 < f16

    def test_unknown_kv_type_falls_back_to_f16(self):
        assert sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW, "q2_K") == sync_ollama.parse_kv_bytes_per_token(QWEN3_SHOW, "f16")

    def test_head_dim_falls_back_to_embedding_over_head_count(self):
        show = {
            "model_info": {
                "general.architecture": "llama",
                "llama.block_count": 36,
                "llama.embedding_length": 4096,
                "llama.attention.head_count": 32,
                "llama.attention.head_count_kv": 8,
            }
        }
        # head_dim = 4096 / 32 = 128 -> same as explicit key/value_length above
        assert sync_ollama.parse_kv_bytes_per_token(show) == 36 * 8 * 256 * 2.0

    def test_per_layer_kv_head_list_uses_mean(self):
        show = {
            "model_info": {
                "general.architecture": "hybrid",
                "hybrid.block_count": 36,
                "hybrid.attention.head_count_kv": [8, 8, 4, 4],
                "hybrid.attention.key_length": 128,
                "hybrid.attention.value_length": 128,
            }
        }
        assert sync_ollama.parse_kv_bytes_per_token(show) == 36 * 6 * 256 * 2.0

    # Hybrid models keep a per-token KV cache only on their attention layers;
    # the rest are linear-attention or state-space layers with a fixed-size
    # state. Geometry as Ollama 0.40 reports it for three of them.
    @pytest.mark.parametrize(
        ("arch", "per_layer", "head_dim", "expected"),
        [
            ("qwen35", [0, 0, 0, 4] * 16, 256, 16 * 4 * 512 * 2.0),  # qwen3.6:27b
            ("qwen3next", [0, 0, 0, 2] * 12, 256, 12 * 2 * 512 * 2.0),  # qwen3-coder-next
            ("nemotron_h_moe", [0] * 46 + [2] * 7, 128, 7 * 2 * 256 * 2.0),  # nemotron-3.5-lightning
        ],
    )
    def test_layers_without_a_kv_cache_cost_nothing(self, arch, per_layer, head_dim, expected):
        # A zero used to fail the whole list, so these models fell back to the
        # flat 32K cap however much VRAM was free.
        show = {
            "model_info": {
                "general.architecture": arch,
                f"{arch}.block_count": len(per_layer),
                f"{arch}.attention.head_count_kv": per_layer,
                f"{arch}.attention.key_length": head_dim,
                f"{arch}.attention.value_length": head_dim,
            }
        }
        assert sync_ollama.parse_kv_bytes_per_token(show) == expected

    def test_full_attention_interval_counts_only_the_attention_layers(self):
        # qwen3.6:35b reports one KV-head count for every layer, but only every
        # fourth layer is full attention (rounded up: 41 layers -> 11). Costing
        # all 41 sized its window about 4x too small.
        show = {
            "model_info": {
                "general.architecture": "qwen35moe",
                "qwen35moe.block_count": 41,
                "qwen35moe.full_attention_interval": 4,
                "qwen35moe.attention.head_count_kv": 2,
                "qwen35moe.attention.key_length": 256,
                "qwen35moe.attention.value_length": 256,
            }
        }
        assert sync_ollama.parse_kv_bytes_per_token(show) == 11 * 2 * 512 * 2.0

    def test_a_model_with_no_attention_layers_is_not_sized(self):
        # No per-token cache at all (a pure state-space model) would make the
        # window unbounded; the flat cap is the safe answer.
        show = {
            "model_info": {
                "general.architecture": "mamba2",
                "mamba2.block_count": 4,
                "mamba2.attention.head_count_kv": [0, 0, 0, 0],
                "mamba2.attention.key_length": 128,
                "mamba2.attention.value_length": 128,
            }
        }
        assert sync_ollama.parse_kv_bytes_per_token(show) is None

    def test_a_hybrid_model_is_sized_from_its_attention_layers(self):
        # qwen3.6:27b on a 24 GiB card with a q8_0 cache: was None (flat 32K).
        show = {
            "model_info": {
                "general.architecture": "qwen35",
                "qwen35.block_count": 64,
                "qwen35.attention.head_count_kv": [0, 0, 0, 4] * 16,
                "qwen35.attention.key_length": 256,
                "qwen35.attention.value_length": 256,
            }
        }
        assert sync_ollama.vram_num_ctx_limit(show, int(16.2 * GIB), 24 * GIB, "q8_0") == 192512

    def test_missing_model_info_returns_none(self):
        assert sync_ollama.parse_kv_bytes_per_token({"capabilities": ["tools"]}) is None

    def test_missing_geometry_returns_none(self):
        show = {"model_info": {"general.architecture": "phi3", "phi3.block_count": 32}}
        assert sync_ollama.parse_kv_bytes_per_token(show) is None


class TestVramNumCtxLimit:
    """Largest window whose KV cache fits: (VRAM - weights - overhead) / per-token."""

    def test_tight_vram_never_writes_a_window_the_agent_cannot_run_in(self):
        # 8 GiB - 5.2 GB weights - 1.5 GiB overhead = ~1.66 GiB for KV cache
        # -> 10240 tokens at f16. With half of that kept for the reply, 5,120
        # prompt tokens is less than the agent's own system prompt and tools,
        # so the first message would be refused. The agent's floor wins and
        # Ollama offloads a few layers instead (slower, not broken).
        limit = sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 8 * GIB)
        assert limit == sync_ollama.MIN_AGENT_NUM_CTX

    def test_q8_0_roughly_doubles_the_window(self):
        f16 = sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 16 * GIB, "f16")
        q8 = sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 16 * GIB, "q8_0")
        assert q8 == 131072
        assert q8 > 2 * f16 * 0.9

    def test_big_vram_exceeds_native_length(self):
        # 16 GiB fits ~70K tokens -> resolve_num_ctx clamps to the 40960 native.
        limit = sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 16 * GIB)
        assert limit == 69632

    def test_no_room_takes_the_agent_floor(self):
        # Weights + overhead exceed 6 GiB, so this is the partial-offload path.
        # It returned 4096, then 16384: both "fit", and neither leaves the agent
        # room for its own system prompt once half the window is kept for the
        # reply. Ollama degrades by moving layers to CPU rather than crashing,
        # so the right answer is the smallest window the agent runs in.
        limit = sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 6 * GIB)
        assert limit == sync_ollama.MIN_AGENT_NUM_CTX

    def test_unknown_geometry_returns_none(self):
        assert sync_ollama.vram_num_ctx_limit({"model_info": {}}, QWEN3_WEIGHTS, 8 * GIB) is None

    def test_unknown_weights_returns_none(self):
        assert sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, None, 8 * GIB) is None


class TestResolveNumCtxWithVramLimit:
    def test_vram_limit_caps_native(self):
        assert sync_ollama.resolve_num_ctx(40960, cap=0, vram_limit=10240) == 10240

    def test_native_below_vram_limit_is_kept(self):
        assert sync_ollama.resolve_num_ctx(8192, cap=0, vram_limit=10240) == 8192

    def test_explicit_cap_still_wins_over_vram_limit(self):
        assert sync_ollama.resolve_num_ctx(40960, cap=8192, vram_limit=10240) == 8192

    def test_unknown_native_stays_none(self):
        assert sync_ollama.resolve_num_ctx(None, cap=0, vram_limit=10240) is None


class TestEffectiveNumCtxCap:
    """Cap precedence: explicit --num-ctx-cap > VRAM sizing (cap off) > flat default."""

    def test_default_flat_cap_without_vram(self):
        assert sync_ollama.effective_num_ctx_cap(None, None) == sync_ollama.DEFAULT_NUM_CTX_CAP

    def test_vram_sizing_replaces_the_default_cap(self):
        assert sync_ollama.effective_num_ctx_cap(None, 69632) == 0

    def test_explicit_cap_always_applies(self):
        assert sync_ollama.effective_num_ctx_cap(16384, 69632) == 16384

    def test_explicit_zero_disables_the_cap(self):
        assert sync_ollama.effective_num_ctx_cap(0, None) == 0


class TestParseOllamaSettings:
    """The `ollama:` config section is parsed with the same no-PyYAML text scan
    the script uses everywhere else."""

    def test_reads_vram_and_kv_type(self):
        text = "config_version: 5\nollama:\n  vram_gb: 16          # GPU budget\n  kv_cache_type: q8_0\nmodels:\n  - name: x\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 16.0, "kv_cache_type": "q8_0"}

    def test_absent_section_returns_empty(self):
        assert sync_ollama.parse_ollama_settings(CLEAN_CONFIG) == {}

    def test_section_header_comment_is_tolerated(self):
        text = "ollama:   # sizing\n  vram_gb: 24.5\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 24.5}

    def test_invalid_values_are_dropped(self):
        text = "ollama:\n  vram_gb: lots\n  kv_cache_type: q2_K\n"
        assert sync_ollama.parse_ollama_settings(text) == {}

    def test_section_ends_at_next_top_level_key(self):
        text = "ollama:\n  vram_gb: 16\nsandbox:\n  vram_gb: 99\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 16.0}

    def test_zero_vram_is_kept_as_the_off_switch_and_negative_is_dropped(self):
        # 0 means "do not size by GPU memory", which must survive parsing so
        # it can stop detection; a negative budget is a typo, not an intent.
        assert sync_ollama.parse_ollama_settings("ollama:\n  vram_gb: 0\n") == {"vram_gb": 0.0}
        assert sync_ollama.parse_ollama_settings("ollama:\n  vram_gb: -4\n") == {}


class TestResolveSizingSettings:
    _CONFIG = "ollama:\n  vram_gb: 16\n  kv_cache_type: q8_0\n"

    def test_config_values_apply(self):
        vram_bytes, kv = sync_ollama.resolve_sizing_settings(None, None, self._CONFIG)
        assert vram_bytes == 16 * GIB
        assert kv == "q8_0"

    def test_cli_overrides_config(self):
        vram_bytes, kv = sync_ollama.resolve_sizing_settings(24.0, "f16", self._CONFIG)
        assert vram_bytes == 24 * GIB
        assert kv == "f16"

    def test_defaults_without_config_or_cli(self):
        vram_bytes, kv = sync_ollama.resolve_sizing_settings(None, None, CLEAN_CONFIG)
        assert vram_bytes is None
        assert kv == "f16"


# deepseek-r1:14b (a Qwen2.5-14B distill), the model the identical-limit report
# came from, as /api/show and /api/tags describe it.
DEEPSEEK_R1_14B_SHOW = {
    "capabilities": ["completion", "thinking"],
    "model_info": {
        "general.architecture": "qwen2",
        "qwen2.block_count": 48,
        "qwen2.context_length": 131072,
        "qwen2.embedding_length": 5120,
        "qwen2.attention.head_count": 40,
        "qwen2.attention.head_count_kv": 8,
    },
}
DEEPSEEK_R1_14B_WEIGHTS = 8_988_112_040  # q4_K_M on disk


class TestGpuMemoryDetection:
    """With no `ollama.vram_gb`, a local daemon is sized from the GPU the sync finds.

    Without it every model got the same flat 32768 window: a 24 GiB card ran a
    14B model in less than half of what it holds, and every model hit the same
    limit. Silent when broken — the flat cap is a valid config, so nothing
    fails; the windows just stop depending on the model and the card.
    """

    def _run(self, monkeypatch, capsys, tmp_path, config_text=CLEAN_CONFIG, detected=(24.0, "nvidia-smi"), host=None):
        calls = []

        def detector():
            calls.append(True)
            return detected

        config = tmp_path / "config.yaml"
        config.write_text(config_text)
        if host is None:
            monkeypatch.delenv("OLLAMA_HOST", raising=False)
        else:
            monkeypatch.setenv("OLLAMA_HOST", host)
        monkeypatch.setattr(sync_ollama, "_load_vram_detector", lambda: detector)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: [{"name": "deepseek-r1:14b", "size": DEEPSEEK_R1_14B_WEIGHTS}])
        monkeypatch.setattr(sync_ollama, "fetch_show", lambda host, name, timeout=5.0: DEEPSEEK_R1_14B_SHOW)
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run"])
        assert sync_ollama.main() == 0
        return capsys.readouterr().out, calls

    def test_a_local_daemon_is_sized_from_the_detected_gpu(self, monkeypatch, capsys, tmp_path):
        out, calls = self._run(monkeypatch, capsys, tmp_path)
        assert calls
        assert "num_ctx: 75776" in out

    def test_a_remote_daemon_is_not_sized_from_this_machines_gpu(self, monkeypatch, capsys, tmp_path):
        out, calls = self._run(monkeypatch, capsys, tmp_path, host="http://192.168.1.50:11434")
        assert not calls
        assert "num_ctx: 32768" in out

    def test_an_explicit_budget_wins_without_running_detection(self, monkeypatch, capsys, tmp_path):
        out, calls = self._run(monkeypatch, capsys, tmp_path, config_text=CLEAN_CONFIG + "ollama:\n  vram_gb: 20\n")
        assert not calls
        assert "num_ctx: 55296" in out

    def test_vram_gb_zero_keeps_the_flat_cap(self, monkeypatch, capsys, tmp_path):
        out, calls = self._run(monkeypatch, capsys, tmp_path, config_text=CLEAN_CONFIG + "ollama:\n  vram_gb: 0\n")
        assert not calls
        assert "num_ctx: 32768" in out

    def test_no_gpu_found_keeps_the_flat_cap(self, monkeypatch, capsys, tmp_path):
        out, calls = self._run(monkeypatch, capsys, tmp_path, detected=None)
        assert calls
        assert "num_ctx: 32768" in out

    def test_the_sync_reuses_the_wizards_dedicated_gpu_detector(self, monkeypatch):
        # One detector, not two (the GPU arbiter imports the same module), and
        # only its dedicated-GPU half: unified memory is shared with the OS. It
        # has to load however the sync was loaded: the launch scripts run it
        # from scripts/, other tools load it by path with scripts/ off sys.path.
        scripts_dir = (REPO_ROOT / "scripts").resolve()
        monkeypatch.setattr(sys, "path", [entry for entry in sys.path if Path(entry).resolve() != scripts_dir])
        for name in [module for module in sys.modules if module == "wizard" or module.startswith("wizard.")]:
            monkeypatch.delitem(sys.modules, name)
        detector = sync_ollama._load_vram_detector()
        assert detector is not None
        assert detector.__name__ == "detect_dedicated_vram_gb"


REMOTE_DAEMON = "http://100.127.96.28:11434"


class TestDaemonOnAnotherMachine:
    """A daemon elsewhere on the network keeps syncing without OLLAMA_HOST.

    A launch without OLLAMA_HOST asks localhost (the Docker launch paths never
    read it from .env). For a daemon on another machine that is the wrong
    place, so every such launch skipped as "unreachable" and the entries an
    earlier OLLAMA_HOST run wrote — models and windows — never refreshed.
    """

    def _run(self, monkeypatch, capsys, tmp_path, recorded=REMOTE_DAEMON, env_host=None):
        asked = []

        def fetch_tags(host, timeout=2.0):
            asked.append(host)
            return [{"name": "deepseek-r1:14b", "size": DEEPSEEK_R1_14B_WEIGHTS}] if host == REMOTE_DAEMON else None

        config = tmp_path / "config.yaml"
        config.write_text(sync_ollama.sync(CLEAN_CONFIG, [("deepseek-r1:14b", ["completion"], 32768)], base_url=recorded))
        if env_host is None:
            monkeypatch.delenv("OLLAMA_HOST", raising=False)
        else:
            monkeypatch.setenv("OLLAMA_HOST", env_host)
        monkeypatch.setattr(sync_ollama, "fetch_tags", fetch_tags)
        monkeypatch.setattr(sync_ollama, "fetch_show", lambda host, name, timeout=5.0: DEEPSEEK_R1_14B_SHOW)
        # This machine has a GPU; the daemon's is elsewhere and must not be sized from it.
        monkeypatch.setattr(sync_ollama, "_load_vram_detector", lambda: lambda: (24.0, "nvidia-smi"))
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run", "--verbose"])
        assert sync_ollama.main() == 0
        captured = capsys.readouterr()
        return captured.out, captured.err, asked

    def test_an_unanswered_localhost_falls_back_to_where_the_entries_point(self, monkeypatch, capsys, tmp_path):
        out, err, asked = self._run(monkeypatch, capsys, tmp_path)
        assert asked == [sync_ollama.DEFAULT_HOST, REMOTE_DAEMON]
        assert f"base_url: {REMOTE_DAEMON}" in out
        # That machine's GPU cannot be read from here, so the window stays at
        # the flat cap and the log names the setting that sizes it.
        assert "num_ctx: 32768" in out
        assert "ollama.vram_gb" in err

    def test_an_explicit_host_is_never_second_guessed(self, monkeypatch, capsys, tmp_path):
        out, _err, asked = self._run(monkeypatch, capsys, tmp_path, env_host="http://10.0.0.9:11434")
        assert asked == ["http://10.0.0.9:11434"]
        assert out == ""

    def test_entries_that_point_at_this_machine_are_not_a_fallback(self, monkeypatch, capsys, tmp_path):
        _out, _err, asked = self._run(monkeypatch, capsys, tmp_path, recorded="http://host.docker.internal:11434")
        assert asked == [sync_ollama.DEFAULT_HOST]


class TestGpuMemorySavedInSettings:
    """Settings → Models' GPU memory reaches the launch sync from outside config.yaml.

    The case it exists for: Ollama on another machine, so detection cannot see
    the card and every window fell back to the flat 32K after each sync. The
    value lives in the Gateway's ``runtime_settings.json``, which neither the
    sync nor a config upgrade writes. Silent when broken: a store the sync
    stops finding just means 32K windows again, with a valid config.
    """

    def _run(self, monkeypatch, capsys, tmp_path, saved, config_text=CLEAN_CONFIG, extra_args=()):
        home = Path(sync_ollama.os.environ["DEER_FLOW_HOME"])
        home.mkdir(parents=True, exist_ok=True)
        if saved is not None:
            (home / "runtime_settings.json").write_text(json.dumps({"ollama_vram_gb": saved, "multi_user_mode": True}), encoding="utf-8")
        config = tmp_path / "config.yaml"
        config.write_text(config_text)
        monkeypatch.setenv("OLLAMA_HOST", REMOTE_DAEMON)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: [{"name": "deepseek-r1:14b", "size": DEEPSEEK_R1_14B_WEIGHTS}])
        monkeypatch.setattr(sync_ollama, "fetch_show", lambda host, name, timeout=5.0: DEEPSEEK_R1_14B_SHOW)
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run", "--verbose", *extra_args])
        assert sync_ollama.main() == 0
        captured = capsys.readouterr()
        return captured.out, captured.err

    def test_a_saved_value_sizes_a_daemon_on_another_machine(self, monkeypatch, capsys, tmp_path):
        out, err = self._run(monkeypatch, capsys, tmp_path, saved=24)
        assert "num_ctx: 75776" in out
        assert "Settings → Models" in err

    def test_without_a_saved_value_the_remote_daemon_keeps_the_flat_cap_and_says_where_to_set_it(self, monkeypatch, capsys, tmp_path):
        out, err = self._run(monkeypatch, capsys, tmp_path, saved=None)
        assert "num_ctx: 32768" in out
        assert "Settings → Models" in err

    def test_the_saved_value_wins_over_config_yaml(self, monkeypatch, capsys, tmp_path):
        out, _err = self._run(monkeypatch, capsys, tmp_path, saved=24, config_text=CLEAN_CONFIG + "ollama:\n  vram_gb: 20\n")
        assert "num_ctx: 75776" in out

    def test_an_explicit_flag_still_wins_over_the_saved_value(self, monkeypatch, capsys, tmp_path):
        out, _err = self._run(monkeypatch, capsys, tmp_path, saved=24, extra_args=("--vram-gb", "20"))
        assert "num_ctx: 55296" in out

    def test_a_saved_zero_turns_sizing_off(self, monkeypatch, capsys, tmp_path):
        out, err = self._run(monkeypatch, capsys, tmp_path, saved=0, config_text=CLEAN_CONFIG + "ollama:\n  vram_gb: 20\n")
        assert "num_ctx: 32768" in out
        assert "GPU sizing is off (Settings → Models: 0)" in err

    @pytest.mark.parametrize("saved", ["24", True, -1, 4096])
    def test_a_value_that_is_not_a_budget_is_ignored(self, monkeypatch, capsys, tmp_path, saved):
        out, err = self._run(monkeypatch, capsys, tmp_path, saved=saved, config_text=CLEAN_CONFIG + "ollama:\n  vram_gb: 20\n")
        assert "num_ctx: 55296" in out
        assert "ignoring invalid ollama_vram_gb" in err

    def test_the_store_is_the_gateways_home_on_every_launch_path(self, monkeypatch):
        # deploy.sh and serve.sh export DEER_FLOW_HOME; docker.sh does not, and
        # its Gateway bind-mounts backend/ so the home is backend/.deer-flow.
        monkeypatch.setenv("DEER_FLOW_HOME", "/srv/deer-flow")
        assert sync_ollama.default_runtime_settings_path() == Path("/srv/deer-flow/runtime_settings.json")
        monkeypatch.delenv("DEER_FLOW_HOME")
        assert sync_ollama.default_runtime_settings_path() == REPO_ROOT / "backend" / ".deer-flow" / "runtime_settings.json"

    def test_the_sync_and_the_gateway_agree_on_the_key_and_its_bounds(self):
        from deerflow.config import ollama_config

        assert sync_ollama.SETTINGS_VRAM_KEY == ollama_config.VRAM_GB_SETTING_KEY
        assert sync_ollama.SETTINGS_MAX_VRAM_GB == ollama_config.MAX_VRAM_GB


# ── Models bigger than VRAM ───────────────────────────────────────────────────
# Ollama splits whole layers between GPU and CPU (num_gpu); it does not offload
# MoE experts the way llama.cpp's --n-cpu-moe does (ollama/ollama#11772 is open),
# and when weights and KV cache do not both fit it keeps the cache and drops GPU
# layers (ollama/ollama#9750). So context is bought with layers, and the sizing
# has to be bounded in both directions: 4096 leaves the agent unable to run, and
# "whatever fits" evicts the weights it needs.
GPT_OSS_120B_SHOW = {
    "capabilities": ["tools", "thinking"],
    "model_info": {
        "general.architecture": "gptoss",
        "general.parameter_count": 116_800_000_000,
        "gptoss.block_count": 36,
        "gptoss.context_length": 131072,
        "gptoss.embedding_length": 2880,
        "gptoss.attention.head_count": 64,
        "gptoss.attention.head_count_kv": 8,
        "gptoss.attention.key_length": 64,
        "gptoss.attention.value_length": 64,
        "gptoss.expert_count": 128,
        "gptoss.expert_used_count": 4,
        "gptoss.expert_feed_forward_length": 2880,
    },
}
GPT_OSS_120B_WEIGHTS = int(60.8 * GIB)  # native MXFP4 on disk


class TestVramNumCtxLimitUnderOffload:
    """The regression this change exists for, bounded on both sides."""

    def test_a_model_bigger_than_vram_gets_a_window_the_agent_can_run_in(self):
        # Was 4096 — below the agent's own system prompt, tool schemas, skills
        # and memory, so the model was unusable.
        limit = sync_ollama.vram_num_ctx_limit(GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS, 24 * GIB)
        assert limit >= sync_ollama.MIN_AGENT_NUM_CTX

    def test_it_does_not_hand_the_whole_card_to_the_kv_cache(self):
        # Ollama pays for context in GPU layers, so an unbounded window would
        # push the weights onto the CPU and make generation crawl. Cap the KV
        # cache's share of VRAM.
        limit = sync_ollama.vram_num_ctx_limit(GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS, 24 * GIB)
        per_token = sync_ollama.parse_kv_bytes_per_token(GPT_OSS_120B_SHOW)
        assert limit * per_token <= 24 * GIB * sync_ollama.OFFLOAD_KV_VRAM_SHARE

    def test_a_model_that_fits_still_takes_all_the_spare_vram(self):
        # Above the agent floor the fits-in-VRAM path takes every spare byte.
        assert sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 16 * GIB) == 69632
        assert sync_ollama.vram_num_ctx_limit(QWEN3_SHOW, QWEN3_WEIGHTS, 24 * GIB) == 126976

    def test_parallel_slots_still_divide_the_offloaded_window(self):
        one = sync_ollama.vram_num_ctx_limit(GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS, 24 * GIB, "f16", 1)
        two = sync_ollama.vram_num_ctx_limit(GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS, 24 * GIB, "f16", 2)
        assert two < one

    def test_unknown_geometry_returns_none(self):
        assert sync_ollama.vram_num_ctx_limit({"model_info": {}}, GPT_OSS_120B_WEIGHTS, 24 * GIB) is None

    def test_unknown_weights_returns_none(self):
        assert sync_ollama.vram_num_ctx_limit(GPT_OSS_120B_SHOW, None, 24 * GIB) is None


class TestSystemRamSetting:
    """`ollama.system_ram_gb` is the second memory pool offload spills into."""

    def test_reads_system_ram_gb(self):
        text = "ollama:\n  vram_gb: 24\n  system_ram_gb: 64\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 24.0, "system_ram_gb": 64.0}

    def test_invalid_system_ram_is_dropped(self):
        text = "ollama:\n  vram_gb: 24\n  system_ram_gb: plenty\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 24.0}

    def test_non_positive_system_ram_is_dropped(self):
        text = "ollama:\n  vram_gb: 24\n  system_ram_gb: 0\n"
        assert sync_ollama.parse_ollama_settings(text) == {"vram_gb": 24.0}


class TestOffloadCapacityWarning:
    """Weights that exceed VRAM + system RAM page from disk — tokens/sec collapses."""

    def test_warns_when_weights_exceed_both_pools(self):
        warning = sync_ollama.offload_capacity_warning(
            [("deepseek-v4-flash:q4", GPT_OSS_120B_SHOW, int(156 * GIB))],
            vram_bytes=24 * GIB,
            system_ram_bytes=64 * GIB,
        )
        assert warning is not None
        assert "deepseek-v4-flash:q4" in warning
        assert "156" in warning

    def test_silent_when_the_model_fits_the_two_pools(self):
        warning = sync_ollama.offload_capacity_warning(
            [("gpt-oss:120b", GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS)],
            vram_bytes=24 * GIB,
            system_ram_bytes=64 * GIB,
        )
        assert warning is None

    def test_silent_without_a_system_ram_budget(self):
        # Nothing configured means nothing to compare against; stay quiet
        # rather than guessing the machine's RAM.
        warning = sync_ollama.offload_capacity_warning(
            [("huge:model", GPT_OSS_120B_SHOW, int(900 * GIB))],
            vram_bytes=24 * GIB,
            system_ram_bytes=None,
        )
        assert warning is None

    def test_names_every_oversized_model(self):
        warning = sync_ollama.offload_capacity_warning(
            [
                ("a:big", GPT_OSS_120B_SHOW, int(200 * GIB)),
                ("b:ok", GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS),
                ("c:big", GPT_OSS_120B_SHOW, int(300 * GIB)),
            ],
            vram_bytes=24 * GIB,
            system_ram_bytes=64 * GIB,
        )
        assert "a:big" in warning
        assert "c:big" in warning
        assert "b:ok" not in warning


class TestVramContentionForBigModels:
    """Two models bigger than the card still evict each other."""

    def test_two_oversized_models_contend(self):
        loaded = [
            ("gpt-oss:120b", GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS),
            ("gpt-oss:120b-b", GPT_OSS_120B_SHOW, GPT_OSS_120B_WEIGHTS),
        ]
        assert sync_ollama.vram_contention_warning(loaded, 24 * GIB) is not None

    def test_two_dense_models_that_fit_do_not(self):
        loaded = [
            ("qwen3:8b", QWEN3_SHOW, QWEN3_WEIGHTS),
            ("qwen3:8b-b", QWEN3_SHOW, QWEN3_WEIGHTS),
        ]
        assert sync_ollama.vram_contention_warning(loaded, 24 * GIB) is None


OLLAMA_SETTINGS = "ollama:\n  kv_cache_type: q8_0\n  vram_gb: 24\n"


class TestOllamaSettingsSurviveEverySync:
    """The `ollama:` section is the operator's: the sync reads it and never writes it.

    A daemon on another machine cannot have its GPU detected, so its `vram_gb`
    is set by hand. Losing it is silent: every window drops back to the flat
    32K and the config stays valid.
    """

    @pytest.mark.parametrize("placement", ["end_of_file", "right_after_models"])
    def test_the_section_survives_adding_resizing_and_removing_models(self, placement):
        if placement == "end_of_file":
            text = CLEAN_CONFIG + "\n" + OLLAMA_SETTINGS
        else:
            text = CLEAN_CONFIG.replace("sandbox:", OLLAMA_SETTINGS + "sandbox:")
        once = sync_ollama.sync(text, [("qwen3:8b", ["tools"], 32768)])
        resized = sync_ollama.sync(once, [("qwen3:8b", ["tools"], 65536), ("gemma4:e4b", ["tools"], 83968)])
        emptied = sync_ollama.sync(resized, [])
        for result in (once, resized, emptied):
            assert OLLAMA_SETTINGS in result
            assert sync_ollama.parse_ollama_settings(result) == {"kv_cache_type": "q8_0", "vram_gb": 24.0}


class TestConfigThatLostItsMarkers:
    """Heals a config an older config-upgrade re-dumped: markers gone and
    ``- name:`` flush under ``models:``. Appending a two-space block after
    that produced invalid YAML plus duplicate names."""

    DAMAGED = (
        "config_version: 58\n"
        "models:\n"
        "- name: gpt-4o\n"
        "  use: langchain_openai:ChatOpenAI\n"
        "  model: gpt-4o\n"
        "- name: qwen3:8b\n"
        "  display_name: qwen3:8b (Ollama)\n"
        "  use: langchain_ollama:ChatOllama\n"
        "  model: qwen3:8b\n"
        "sandbox:\n"
        "  use: deerflow.sandbox.local:LocalSandboxProvider\n"
    )
    MODELS = [("qwen3:8b", ["tools"]), ("llava:13b", ["vision"])]

    def test_sync_writes_valid_yaml_without_duplicate_names(self):
        import yaml

        healed = sync_ollama.sync(self.DAMAGED, self.MODELS)
        names = [model["name"] for model in yaml.safe_load(healed)["models"]]
        assert sorted(names) == ["gpt-4o", "llava:13b", "qwen3:8b"]
        assert healed.count(sync_ollama.BEGIN_MARKER) == 1
        # The hand entry is untouched; only the same-named stale entry went.
        assert "- name: gpt-4o\n  use: langchain_openai:ChatOpenAI\n" in healed

    def test_block_follows_the_lists_existing_indentation(self):
        healed = sync_ollama.sync(self.DAMAGED, self.MODELS)
        assert f"\n{sync_ollama.BEGIN_MARKER}\n- name: qwen3:8b\n" in healed

    def test_second_sync_changes_nothing(self):
        once = sync_ollama.sync(self.DAMAGED, self.MODELS)
        assert sync_ollama.sync(once, self.MODELS) == once

    def test_a_hand_written_entry_sharing_a_tag_is_kept(self):
        # Only entries carrying the generator's signature are replaced; a
        # hand-written one is the operator's, markers or not.
        hand = CLEAN_CONFIG.replace("hand-edited", "qwen3:8b")
        assert "- name: qwen3:8b\n    use: langchain_openai:ChatOpenAI" in sync_ollama.sync(hand, self.MODELS)

    def test_entries_outside_intact_markers_are_never_dropped(self):
        with_block = sync_ollama.sync(CLEAN_CONFIG, self.MODELS)
        stale_copy = with_block.replace("models:\n", "models:\n" + sync_ollama.render_entry("qwen3:8b", ["tools"]) + "\n", 1)
        assert sync_ollama.sync(stale_copy, self.MODELS).count("- name: qwen3:8b") == 2


class TestSpecialists:
    """Tunes that answer one fixed prompt stay out of every model list (FORK.md §1).

    They call no tools, so as a lead, a subagent or a democracy member one fails
    or answers nonsense. The sync writes an entry for whatever `ollama list`
    shows, which put each tune into every picker by itself.
    """

    TAGS = [{"name": name, "size": 8_988_112_040} for name in ("fr-hetzner-bash-r1:latest", "FR-Upper:latest", "flowlang-4b-v7:latest", "qwen3:8b")]

    def _run(self, monkeypatch, capsys, tmp_path, tags=None, config_text=CLEAN_CONFIG, argv=(), dry_run=True):
        asked = []

        def fetch_show(host, name, timeout=5.0):
            asked.append(name)
            return DEEPSEEK_R1_14B_SHOW

        config = tmp_path / "config.yaml"
        config.write_text(config_text)
        monkeypatch.delenv("OLLAMA_HOST", raising=False)
        monkeypatch.setattr(sync_ollama, "_load_vram_detector", lambda: lambda: None)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: self.TAGS if tags is None else tags)
        monkeypatch.setattr(sync_ollama, "fetch_show", fetch_show)
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), *(["--dry-run"] if dry_run else []), *argv])
        assert sync_ollama.main() == 0
        captured = capsys.readouterr()
        return (captured.out if dry_run else config.read_text()), captured.err, asked

    @staticmethod
    def _names(text):
        import yaml

        return [model["name"] for model in yaml.safe_load(text)["models"]]

    def test_a_specialist_gets_no_entry_and_is_never_asked_about(self, monkeypatch, capsys, tmp_path):
        out, err, asked = self._run(monkeypatch, capsys, tmp_path, argv=["--verbose"])
        assert self._names(out) == ["hand-edited", "qwen3:8b"]
        assert asked == ["qwen3:8b"]
        assert "kept out of the model list (specialists): FR-Upper:latest, flowlang-4b-v7:latest, fr-hetzner-bash-r1:latest" in err

    def test_an_entry_from_an_earlier_sync_disappears(self, monkeypatch, capsys, tmp_path):
        before = sync_ollama.sync(CLEAN_CONFIG, [("fr-hetzner-bash-r1:latest", ["completion"]), ("qwen3:8b", ["tools"])])
        out, _err, _asked = self._run(monkeypatch, capsys, tmp_path, config_text=before)
        assert self._names(out) == ["hand-edited", "qwen3:8b"]

    def test_an_unmarked_generated_entry_disappears_and_a_hand_written_one_stays(self, monkeypatch, capsys, tmp_path):
        # Markers lost to an old config upgrade: the generated entry carries the
        # sync's signature, the hand-written one is the operator's own word.
        generated = sync_ollama.render_entry("fr-hetzner-bash-r1:latest", ["completion"])
        text = CLEAN_CONFIG.replace("sandbox:", f"{generated}\n  - name: flowlang-4b-v7:latest\n    use: langchain_ollama:ChatOllama\n    model: flowlang-4b-v7:latest\nsandbox:")
        out, err, _asked = self._run(monkeypatch, capsys, tmp_path, config_text=text)
        assert self._names(out) == ["hand-edited", "flowlang-4b-v7:latest", "qwen3:8b"]
        assert "removed 1 unmarked specialist entry: fr-hetzner-bash-r1:latest" in err

    @pytest.mark.parametrize("with_markers", [True, False])
    def test_only_specialists_leaves_a_config_without_a_block(self, monkeypatch, capsys, tmp_path, with_markers):
        before = sync_ollama.sync(CLEAN_CONFIG, [("fr-hetzner-bash-r1:latest", ["completion"])])
        if not with_markers:
            before = "\n".join(line for line in before.splitlines() if "ollama-sync" not in line) + "\n"
        out, _err, asked = self._run(monkeypatch, capsys, tmp_path, tags=self.TAGS[:3], config_text=before)
        assert self._names(out) == ["hand-edited"]
        assert sync_ollama.BEGIN_MARKER not in out
        assert asked == []

    def test_the_default_model_is_never_a_specialist(self, monkeypatch, capsys, tmp_path):
        # With no cloud entry, models[0] is what every unspecified run uses, and
        # "fr-" sorts before "qwen".
        text, _err, _asked = self._run(monkeypatch, capsys, tmp_path, config_text="models:\nsandbox:\n  use: x\n", dry_run=False)
        assert self._names(text) == ["qwen3:8b"]
        assert sync_ollama.default_local_model(text) == "qwen3:8b"

    def test_the_memory_warnings_leave_specialists_out(self, monkeypatch, capsys, tmp_path):
        # Nothing runs a tune beside a chat model, so a pair of them is no contention.
        config = CLEAN_CONFIG + "ollama:\n  vram_gb: 12\n  system_ram_gb: 1\n"
        _out, err, _asked = self._run(monkeypatch, capsys, tmp_path, config_text=config)
        assert "VRAM contention" not in err
        huge = [{"name": "fr-huge:latest", "size": 90 * 1024**3}, {"name": "qwen3:8b", "size": 1024**3}]
        _out, err, _asked = self._run(monkeypatch, capsys, tmp_path, tags=huge, config_text=config)
        assert "Weights exceed memory" not in err

    @pytest.mark.parametrize(
        "spelling",
        [
            "  specialist_patterns: [\"my-tune-*\", 'other*']  # mine\n",
            '  specialist_patterns:\n    - "my-tune-*"  # mine\n    # a note\n\n    - other*\n',
            "  specialist_patterns:\n  - my-tune-*\n  - 'other*'\n",
            # Brackets may run over several lines, and YAML ignores the indent inside them.
            '  specialist_patterns: [  # mine\n    "my-tune-*",  # [7b]\n\n    "other*",\n  ]\n',
            '  specialist_patterns: ["my-tune-*",\n    "other*"]\n',
            '  specialist_patterns:\n    ["my-tune-*", "other*"\n]\n',
        ],
    )
    def test_both_list_spellings_add_patterns(self, monkeypatch, capsys, tmp_path, spelling):
        import yaml

        from deerflow.config.ollama_config import OllamaConfig

        section = f"ollama:\n  keep_alive: 30m\n{spelling}  num_parallel: 2\n"
        settings = sync_ollama.parse_ollama_settings(section)
        assert settings == {"keep_alive": "30m", "num_parallel": 2, "specialist_patterns": ["my-tune-*", "other*"]}
        # The Gateway reads the same section through PyYAML.
        assert OllamaConfig(**yaml.safe_load(section)["ollama"]).specialist_patterns == settings["specialist_patterns"]

        tags = [{"name": name} for name in ("My-Tune-7b:latest", "fr-x:latest", "qwen3:8b")]
        out, _err, _asked = self._run(monkeypatch, capsys, tmp_path, tags=tags, config_text=CLEAN_CONFIG + section)
        assert self._names(out) == ["hand-edited", "qwen3:8b"]

    def test_an_empty_or_malformed_pattern_list_changes_nothing(self):
        for value in ("[]", "", "fr2-*", "['']", '["my-*",'):
            assert "specialist_patterns" not in sync_ollama.parse_ollama_settings(f"ollama:\n  specialist_patterns: {value}\n")

    def test_a_pattern_may_hold_brackets_and_a_hash(self):
        section = 'ollama:\n  specialist_patterns: ["tune[12]-*", "a#b"]  # mine\n  num_parallel: 2\n'
        assert sync_ollama.parse_ollama_settings(section) == {"num_parallel": 2, "specialist_patterns": ["tune[12]-*", "a#b"]}

    def test_the_sync_and_the_gateway_agree_on_what_a_specialist_is(self):
        # The script runs under plain python3 and cannot import deerflow, so the
        # rule exists twice. Settings would list a model the sync does not skip.
        from deerflow.models import local

        assert sync_ollama.SPECIALIST_PATTERNS == local.SPECIALIST_PATTERNS
        names = {
            "fr-hetzner-bash-r1:latest": True,
            "FR-Upper": True,
            "flowlang-4b-v7:latest": True,
            "Flowlang-x": True,
            "extra-1:latest": True,
            "french-chat:7b": False,
            "flowlanguage:7b": False,
            # The whole name is matched, not the part after the last slash:
            # somebody else's upload is not this owner's tune.
            "hf.co/me/fr-model:latest": False,
            "someone/flowlang-4b": False,
            "qwen3:8b": False,
        }
        for module in (sync_ollama, local):
            assert {name: module.is_specialist(name, ["EXTRA-*"]) for name in names} == names


def _own(**values) -> str:
    """The ``parameters`` text of /api/show for a model that ships these values."""
    lines = ['stop                           "<|im_end|>"', *(f"{name:<30} {value}" for name, value in values.items())]
    return "\n".join(lines)


class _VendorSettings:
    """Runs the sync over one stand-in model and returns what it wrote for it."""

    @staticmethod
    def _sync(monkeypatch, capsys, tmp_path, name, show=None, config_text=CLEAN_CONFIG, argv=()):
        config = tmp_path / "config.yaml"
        config.write_text(config_text)
        monkeypatch.delenv("OLLAMA_HOST", raising=False)
        monkeypatch.setattr(sync_ollama, "_load_vram_detector", lambda: lambda: None)
        monkeypatch.setattr(sync_ollama, "fetch_tags", lambda host, timeout=2.0: [{"name": name, "size": 17_000_000_000}])
        monkeypatch.setattr(sync_ollama, "fetch_show", lambda host, asked, timeout=5.0: {"capabilities": ["tools", "thinking"], **(show or {})})
        monkeypatch.setattr(sync_ollama.sys, "argv", ["sync-ollama-models.py", "--config", str(config), "--dry-run", *argv])
        assert sync_ollama.main() == 0
        return capsys.readouterr().out

    def _entry(self, *args, **kwargs):
        import yaml

        return next(model for model in yaml.safe_load(self._sync(*args, **kwargs))["models"] if model["name"] != "hand-edited")


class TestVendorSampling(_VendorSettings):
    """Each model samples the way it was made to, not at one temperature for all.

    The sync wrote temperature 0.7 over whatever a model ships with. Nothing
    fails when that is wrong: answers only get a little worse.
    """

    @staticmethod
    def _sampling(entry):
        return tuple(entry.get(key) for key in ("temperature", "top_p", "top_k"))

    @pytest.mark.parametrize(
        ("name", "expected"),
        [
            # The names are the kinds `ollama list` shows: library tags, other
            # people's uploads and Hugging Face files of one family.
            ("qwen3.8:27b", (1.0, 0.95, 20)),
            ("qwen3.8-mtp2:27b", (1.0, 0.95, 20)),
            ("orcarouter/Qwen3.8-27B-Uncensored:q5_K_S", (1.0, 0.95, 20)),
            ("qwen3.6:27b", (1.0, 0.95, 20)),
            # Qwen3 with 8 billion parameters, not Qwen3.8.
            ("qwen3:8b", (0.6, 0.95, 20)),
            ("hf.co/Qwen/Qwen3-8B-GGUF:Q8_0", (0.6, 0.95, 20)),
            ("qwen3:30b-a3b-thinking-2507-q4_K_M", (0.6, 0.95, 20)),
            # A size, not a point release.
            ("qwen3:1.7b", (0.6, 0.95, 20)),
            ("muse-glimmer:latest", (1.0, 0.95, 64)),
            ("muse-glimmer-1.5:26b", (1.0, 0.95, 64)),
            ("gemma4:27b", (1.0, 0.95, 64)),
            ("hf.co/google/gemma-4-31b-it-GGUF:Q4_K_M", (1.0, 0.95, 64)),
            ("nemotron-3.5-lightning:30b", (1.0, 0.95, None)),
            ("hf.co/unsloth/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF:Q4_K_M", (1.0, 0.95, None)),
            ("gpt-oss:20b", (1.0, 1.0, None)),
            ("gpt-oss:120b", (1.0, 1.0, None)),
            # Some uploaders put the maker before the model.
            ("hf.co/bartowski/Qwen_Qwen3-8B-GGUF:Q4_K_M", (0.6, 0.95, 20)),
            ("hf.co/bartowski/google_gemma-4-31b-it-GGUF:Q4_K_M", (1.0, 0.95, 64)),
            ("hf.co/bartowski/openai_gpt-oss-20b-GGUF:Q4_K_M", (1.0, 1.0, None)),
            # No source for these, so they keep the old value.
            ("qwen3.5:4b", (0.7, None, None)),
            ("qwen3-coder:30b", (0.7, None, None)),
            # The source is for Qwen3 that thinks; these do not, or are another line.
            ("qwen3:30b-a3b-instruct-2507-q4_K_M", (0.7, None, None)),
            ("hf.co/unsloth/Qwen3-235B-A22B-Instruct-2507-GGUF:Q4_K_M", (0.7, None, None)),
            ("qwen3-vl:8b", (0.7, None, None)),
            ("qwen3-next:80b", (0.7, None, None)),
            ("qwen3-embedding:8b", (0.7, None, None)),
            ("gemma3:27b", (0.7, None, None)),
            ("nemotron-3-nano:30b", (0.7, None, None)),
            ("qwen2.5:14b", (0.7, None, None)),
            ("mystery:7b", (0.7, None, None)),
        ],
    )
    def test_a_model_that_states_nothing_gets_its_familys_values(self, monkeypatch, capsys, tmp_path, name, expected):
        assert self._sampling(self._entry(monkeypatch, capsys, tmp_path, name)) == expected

    def test_the_setup_wizard_writes_the_same_values(self):
        # `make setup` writes its own Ollama entry, which the sync never touches.
        from wizard.providers import LLM_PROVIDERS

        providers = [provider for provider in LLM_PROVIDERS if provider.use == "langchain_ollama:ChatOllama"]
        assert providers
        for provider in providers:
            for model in provider.models:
                wanted = sync_ollama.resolve_vendor_settings(model, {})
                assert self._sampling(provider.extra_config) == self._sampling(wanted), model

    def test_what_the_model_ships_with_wins_value_by_value(self, monkeypatch, capsys, tmp_path):
        # Somebody re-tuned this upload; the family's page is not about it.
        entry = self._entry(monkeypatch, capsys, tmp_path, "someone/qwen3.8:27b", {"parameters": _own(temperature="0.4")})
        assert self._sampling(entry) == (0.4, 0.95, 20)
        # 0 switches the top_k limit off, and a temperature of 0 is always the likeliest word.
        entry = self._entry(monkeypatch, capsys, tmp_path, "qwen3.8:27b", {"parameters": _own(temperature="0", top_p="1", top_k="0")})
        assert self._sampling(entry) == (0.0, 1.0, 0)
        entry = self._entry(monkeypatch, capsys, tmp_path, "mystery:7b", {"parameters": _own(temperature="0.15")})
        assert self._sampling(entry) == (0.15, None, None)

    @pytest.mark.parametrize("parameters", [_own(temperature="9", top_p="0", top_k="2.5"), _own(temperature="nan", top_p="x", top_k="-1"), _own(temperature='"1"'), None, ["temperature 1"]])
    def test_a_value_no_model_can_mean_is_not_written(self, monkeypatch, capsys, tmp_path, parameters):
        assert self._sampling(self._entry(monkeypatch, capsys, tmp_path, "qwen3.8:27b", {"parameters": parameters})) == (1.0, 0.95, 20)

    def test_a_second_sync_changes_nothing(self, monkeypatch, capsys, tmp_path):
        show = {"parameters": _own(temperature="0.4"), "thinking": {"values": ["low", "medium", "high"], "default": "low"}}
        once = self._sync(monkeypatch, capsys, tmp_path, "gpt-oss:20b", show)
        assert self._sync(monkeypatch, capsys, tmp_path, "gpt-oss:20b", show, config_text=once) == once


class TestVendorEffort(_VendorSettings):
    """A local model with effort levels runs at the chosen one (roadmap item 81).

    ``reasoning: true`` only says "think", so such a model always ran at its own
    default and the composer's effort never reached it.
    """

    #: What the composer sends per mode (`core/threads/run-context.ts` with
    #: `core/models/reasoning.ts`), and what a caller without a mode sends: a
    #: title, a summary and a subagent without an effort of its own ask for no
    #: thinking and name no effort. The last two are what a chat remembers from a
    #: cloud model: Ultra on Claude stores `xhigh`, and `max` is picked by hand.
    REQUESTS = {
        "flash": (False, "minimal"),
        "thinking": (True, "low"),
        "pro": (True, "medium"),
        "ultra": (True, "high"),
        "no mode": (False, None),
        "remembered xhigh": (True, "xhigh"),
        "remembered max": (True, "max"),
    }

    def _sent(self, entry):
        """What the real Ollama client puts in ``think`` for each request above."""
        from ollama._types import ChatRequest

        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model

        config = AppConfig.model_validate({"sandbox": {"use": "test"}, "models": [entry]})
        sent = {}
        for request, (thinking, effort) in self.REQUESTS.items():
            model = create_chat_model(entry["name"], thinking_enabled=thinking, reasoning_effort=effort, app_config=config, attach_tracing=False)
            # ChatRequest is where the client refuses a level it does not know,
            # before anything reaches the daemon.
            sent[request] = ChatRequest(**model._chat_params([])).think
        return sent

    @pytest.mark.parametrize("show", [{"thinking": {"values": ["low", "medium", "high"], "default": "medium"}}, {}], ids=["current-daemon", "older-daemon"])
    def test_gpt_oss_runs_at_the_modes_level_and_no_mode_fails(self, monkeypatch, capsys, tmp_path, show):
        entry = self._entry(monkeypatch, capsys, tmp_path, "gpt-oss:120b", show)
        assert entry["reasoning"] == {
            # Its thinking cannot be switched off, so the composer offers no Flash.
            "thinking": "required",
            "dialect": "ollama",
            "effort": {"values": ["low", "medium", "high"], "default": "medium", "aliases": {"minimal": "low", "xhigh": "high", "max": "high"}, "path": "reasoning"},
        }
        assert entry["supports_thinking"] is True
        # A level this model lacks must not put Ultra below Pro after a switch from Claude.
        assert self._sent(entry) == {"flash": "low", "thinking": "low", "pro": "medium", "ultra": "high", "no mode": "medium", "remembered xhigh": "high", "remembered max": "high"}

    def test_a_model_named_after_its_maker_gets_the_levels_too(self, monkeypatch, capsys, tmp_path):
        entry = self._entry(monkeypatch, capsys, tmp_path, "hf.co/bartowski/openai_gpt-oss-20b-GGUF:Q4_K_M")
        assert entry["reasoning"]["effort"]["values"] == ["low", "medium", "high"]

    def test_muse_glimmer_runs_at_medium_unless_a_mode_says_otherwise(self, monkeypatch, capsys, tmp_path):
        for own_default in ("xhigh", "high"):
            show = {"thinking": {"values": ["low", "medium", "high", "xhigh"], "default": own_default}}
            entry = self._entry(monkeypatch, capsys, tmp_path, "muse-glimmer:latest", show)
            # xhigh would also move every mode one level up in the composer.
            assert entry["reasoning"]["effort"]["values"] == ["low", "medium", "high"]
            assert self._sent(entry) == {"flash": "low", "thinking": "low", "pro": "medium", "ultra": "high", "no mode": "medium", "remembered xhigh": "high", "remembered max": "high"}

    def test_a_model_that_can_stop_thinking_keeps_flash(self, monkeypatch, capsys, tmp_path):
        show = {"thinking": {"values": [False, "low", "high", "max"], "default": "high"}}
        entry = self._entry(monkeypatch, capsys, tmp_path, "mystery:7b", show)
        assert entry["reasoning"]["thinking"] == "optional"
        assert self._sent(entry) == {"flash": "low", "thinking": "low", "pro": "high", "ultra": "high", "no mode": "high", "remembered xhigh": "high", "remembered max": "high"}

    @pytest.mark.parametrize(
        "thinking",
        [
            None,
            "high",
            {"values": None},
            {"values": [True, False], "default": True},
            # Levels the Python client refuses to send.
            {"values": ["max", "xhigh"], "default": "max"},
            {"values": ['low"\n    evil: 1', {"low": 1}, 3], "default": 3},
        ],
    )
    def test_without_levels_that_can_be_sent_the_switch_stays(self, monkeypatch, capsys, tmp_path, thinking):
        entry = self._entry(monkeypatch, capsys, tmp_path, "qwen3:8b", {"thinking": thinking})
        assert entry["reasoning"] is True
        assert set(self._sent(entry).values()) == {True}

    def test_a_model_that_does_not_think_gets_no_levels(self, monkeypatch, capsys, tmp_path):
        show = {"capabilities": ["tools"], "thinking": {"values": ["low", "high"], "default": "low"}}
        assert "reasoning" not in self._entry(monkeypatch, capsys, tmp_path, "gpt-oss:20b", show)


class TestVendorSettingsSwitch(_VendorSettings):
    """``ollama.vendor_settings: false`` writes what the sync wrote before it existed."""

    SHOW = {"parameters": _own(temperature="0.4", top_k="7"), "thinking": {"values": ["low", "medium", "high"], "default": "medium"}}
    BEFORE = (
        "  - name: gpt-oss:20b\n"
        "    display_name: gpt-oss:20b (Ollama)\n"
        "    use: langchain_ollama:ChatOllama\n"
        "    model: gpt-oss:20b\n"
        "    base_url: http://localhost:11434\n"
        "    size_bytes: 17000000000\n"
        "    num_predict: 8192\n"
        "    temperature: 0.7\n"
        "    reasoning: true\n"
        "    supports_thinking: true\n"
        "  # === END ollama-sync ==="
    )

    @pytest.mark.parametrize(("setting", "argv"), [("false  # compare", ()), ("no", ()), (None, ["--no-vendor-settings"]), ("true", ["--no-vendor-settings"])])
    def test_off_writes_the_old_entry(self, monkeypatch, capsys, tmp_path, setting, argv):
        config = CLEAN_CONFIG + (f"ollama:\n  vendor_settings: {setting}\n" if setting else "")
        assert self.BEFORE in self._sync(monkeypatch, capsys, tmp_path, "gpt-oss:20b", self.SHOW, config_text=config, argv=argv)

    def test_anything_else_leaves_them_on(self, monkeypatch, capsys, tmp_path):
        for setting in ("true", "", "maybe"):
            out = self._sync(monkeypatch, capsys, tmp_path, "gpt-oss:20b", self.SHOW, config_text=CLEAN_CONFIG + f"ollama:\n  vendor_settings: {setting}\n")
            assert "temperature: 0.4" in out
            assert "dialect: ollama" in out
