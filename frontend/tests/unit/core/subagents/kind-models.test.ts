import { describe, expect, test } from "@rstest/core";

import {
  kindDefaultModel,
  readSubagentModels,
  sameSubagentModels,
  subagentModelFor,
  withSubagentModel,
} from "@/core/subagents/kind-models";
import type { Subagent } from "@/core/subagents/types";

describe("a chat's model per subagent kind", () => {
  test("keeps only what the Gateway accepts, and nothing at all when empty", () => {
    expect(readSubagentModels({ coder: "opus", debugger: "haiku" })).toEqual({
      coder: "opus",
      debugger: "haiku",
    });
    // A value read from storage or thread metadata is not trusted: one bad
    // entry would otherwise fail every run of the chat with a 400.
    expect(
      readSubagentModels({
        coder: "opus",
        tester: 5,
        blank: "  ",
        long: "m".repeat(201),
        ["k".repeat(101)]: "opus",
      }),
    ).toEqual({ coder: "opus" });
    const many = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`kind-${index}`, "opus"]),
    );
    expect(Object.keys(readSubagentModels(many) ?? {})).toHaveLength(32);
    for (const value of [undefined, null, {}, [], ["opus"], "opus", 3]) {
      expect(readSubagentModels(value)).toBeUndefined();
    }
  });

  test("sets and clears one kind without touching the others", () => {
    const before = { coder: "opus" };
    const both = withSubagentModel(before, "debugger", "haiku");
    expect(both).toEqual({ coder: "opus", debugger: "haiku" });
    expect(before).toEqual({ coder: "opus" });
    expect(withSubagentModel(both, "coder", undefined)).toEqual({
      debugger: "haiku",
    });
    expect(
      withSubagentModel({ coder: "opus" }, "coder", undefined),
    ).toBeUndefined();
  });

  test("a kind named like an object property is unset until it is set", () => {
    expect(subagentModelFor({ coder: "opus" }, "constructor")).toBeUndefined();
    const named = withSubagentModel({}, "constructor", "opus");
    expect(subagentModelFor(named, "constructor")).toBe("opus");
  });

  test("compares entries, not identity or order", () => {
    expect(sameSubagentModels({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(
      true,
    );
    expect(sameSubagentModels({ a: "1" }, { a: "2" })).toBe(false);
    expect(sameSubagentModels({ a: "1" }, { a: "1", b: "2" })).toBe(false);
    expect(sameSubagentModels({ a: "1" }, { b: "1" })).toBe(false);
    expect(sameSubagentModels(undefined, { a: "1" })).toBe(false);
    expect(sameSubagentModels(undefined, undefined)).toBe(true);
  });
});

describe("kindDefaultModel", () => {
  const kind = (overrides: Partial<Subagent>) =>
    ({
      name: "coder",
      model: "inherit",
      config_overrides: {},
      ...overrides,
    }) as Subagent;

  test("config.yaml, then Settings, then the definition", () => {
    expect(kindDefaultModel(kind({}))).toBeUndefined();
    expect(kindDefaultModel(kind({ model: "opus" }))).toBe("opus");
    expect(
      kindDefaultModel(kind({ model: "opus", model_setting: "haiku" })),
    ).toBe("haiku");
    expect(
      kindDefaultModel(
        kind({ model_setting: "haiku", config_overrides: { model: "qwen" } }),
      ),
    ).toBe("qwen");
    // config.yaml can also say "inherit", and that wins over Settings too.
    expect(
      kindDefaultModel(
        kind({
          model_setting: "haiku",
          config_overrides: { model: "inherit" },
        }),
      ),
    ).toBeUndefined();
  });
});
