import { describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { renderCareAlerts } from "../src/sections/care-alerts";

const text = (t: TemplateResult) => t.strings.join("|") + "|" + JSON.stringify(t.values);
const opts = (over = {}) => ({ armed: null as string | null, canStart: () => true, onPress: vi.fn(), ...over });
const item = { label: "easy clean", action: "easy_clean" };

describe("renderCareAlerts", () => {
  it("renders a startable item as a button", () => {
    const [t] = renderCareAlerts([item], opts());
    expect(t.strings.join("")).toContain('<button type="button" class="action-alert"');
    expect(t.values).toContain("false");
    expect(text(t)).toContain("Tap to start");
  });
  it("renders a plain status without action or when not startable", () => {
    for (const [it_, o] of [[{ label: "x" }, opts()], [item, opts({ canStart: () => false })]] as const) {
      const [t] = renderCareAlerts([it_], o);
      expect(t.strings.join("")).toContain('<div class="action-alert" role="status">');
      expect(t.strings.join("")).not.toContain("<button");
    }
  });
  it("shows the armed state", () => {
    const [t] = renderCareAlerts([item], opts({ armed: "easy_clean" }));
    expect(t.values).toContain("true");
    expect(t.values).toContain(true);
    expect(text(t)).toContain("Tap again to start");
  });
  it("ignores another armed action", () => {
    const [t] = renderCareAlerts([item], opts({ armed: "other_action" }));
    expect(t.values).toContain("false");
    expect(t.values).not.toContain(true);
  });
  it("prevents a held Enter key from confirming the first activation", () => {
    const [t] = renderCareAlerts([item], opts());
    const keydown = t.values[t.strings.findIndex(s => s.endsWith("@keydown="))] as (e: unknown) => void;
    const preventDefault = vi.fn();
    keydown({key: "Enter", repeat: false, preventDefault});
    expect(preventDefault).not.toHaveBeenCalled();
    keydown({key: "Enter", repeat: true, preventDefault});
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });
  it("click stops propagation and presses once", () => {
    const o = opts();
    const [t] = renderCareAlerts([item], o);
    const fn = t.values[t.strings.findIndex(s => s.endsWith("@click="))] as (e: unknown) => void;
    const e = { stopPropagation: vi.fn() };
    fn(e);
    expect(o.onPress).toHaveBeenCalledTimes(1);
    expect(o.onPress).toHaveBeenCalledWith("easy_clean");
    expect(e.stopPropagation).toHaveBeenCalledTimes(1);
  });
});
