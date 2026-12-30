import { beforeEach, describe, expect, it } from "vitest";
import type { TemplateResult } from "lit";
import { readStatusTokens } from "../src/contract";
import { setLanguage } from "../src/localize/localize";
import { computeMachineStatus } from "../src/machine-state";
import { renderStatus } from "../src/sections/status";

function markup(value: unknown): string {
  if (Array.isArray(value)) return value.map(markup).join("");
  if (value && typeof value === "object") {
    const template = value as TemplateResult;
    return template.strings?.map((s, i) => s + markup(template.values[i])).join("") ?? "";
  }
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

const BRIDGE = { entry_id: "e1", contract_version: 1, contract_fingerprint: "f", connected: true } as never;

function render(attrs: Record<string, unknown>, progress = "0") {
  const tokens = readStatusTokens({
    process_token: "EASY_CLEAN", sub_process_token: null, manipulation_token: "NONE",
    is_brewing: false, awaiting_confirmation: false, ...attrs,
  }, BRIDGE);
  return markup(renderStatus(computeMachineStatus(
    (suffix) => (suffix === "progress" ? progress : null), { tokens, connected: true },
  )));
}

const PROMPT = { manipulation_token: "EASY_CLEAN_CONFIRM", awaiting_confirmation: true };

describe("cleaning view", () => {
  beforeEach(() => { setLanguage({ locale: { language: "en" } } as never); });

  it.each(["CLEANING", "EASY_CLEAN", "INTENSIVE_CLEAN", "DESCALING", "EVAPORATING"])(
    "replaces the badge while %s runs", (process_token) => {
      const out = render({ process_token });
      expect(out).toContain("cleaning-view");
      expect(out).toContain("Running…");
      expect(out).not.toContain("state-badge");
    });

  it.each(["READY", "BUSY", "SWITCH_OFF", "FILTER_INSERT", null])(
    "keeps the badge for %s", (process_token) => {
      const out = render({ process_token });
      expect(out).not.toContain("cleaning-view");
      expect(out).toContain("state-badge");
    });

  it("shows no percentage while the machine reports zero", () => {
    const out = render({});
    expect(out).toContain("cleaning-progress-run");
    expect(out).not.toContain("brewing-percent");
  });

  it("shows the percentage once the machine reports one", () => {
    const out = render({ process_token: "DESCALING" }, "42");
    expect(out).toContain("width: 42%");
    expect(out).toContain("42%</span>");
    expect(out).not.toContain("cleaning-progress-run");
  });

  it("asks the user when nobody else confirms the prompt", () => {
    const out = render(PROMPT);
    expect(out).toContain("action-alert");
    expect(out).not.toContain("Running…");
    expect(out).not.toContain("cleaning-progress-run");
  });

  it("does not ask the user while Home Assistant confirms", () => {
    const out = render({ ...PROMPT, auto_confirming: true });
    expect(out).not.toContain("action-alert");
    expect(out).toContain("Confirming automatically…");
    expect(out).toContain("cleaning-progress-run");
  });

  it("keeps other prompts during a cleaning program", () => {
    expect(render({ manipulation_token: "FILL_WATER" })).toContain("action-alert");
  });

  it.each([
    { manipulation_token: "FILL_WATER" },
    { manipulation_token: "EMPTY_TRAYS" },
    { process_token: "INTENSIVE_CLEAN" },
    { awaiting_confirmation: false },
  ])("keeps a prompt outside the active Easy Clean grant %o", mismatch => {
    expect(render({ ...PROMPT, auto_confirming: true, ...mismatch })).toContain("action-alert");
  });

  it("keeps an unnumbered bean prompt separate from the machine flags", () => {
    const attrs = { process_token: "READY", bean_notice: "FILL_BEANS", info_messages: ["EASY_CLEAN"] };
    const tokens = readStatusTokens(attrs, BRIDGE)!;
    expect(tokens.bean_notice).toBe("FILL_BEANS");
    expect(tokens.info_messages).toEqual(["EASY_CLEAN"]);
    expect(readStatusTokens({ ...attrs, bean_notice: "OTHER" }, BRIDGE)?.bean_notice).toBeUndefined();
  });

  it("offers no cancel button", () => {
    expect(render({})).not.toContain("<button");
  });
});
