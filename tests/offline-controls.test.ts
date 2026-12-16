import { describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { MelittaBaristaCard } from "../src/melitta-barista-card";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));

function markup(value: unknown): string {
  if (Array.isArray(value)) return value.map(markup).join("");
  const template = value as TemplateResult | undefined;
  if (template?.strings) return template.strings.map((s, i) => s + markup(template.values[i])).join("");
  return typeof value === "string" ? value : "";
}

function view(offline: boolean, hide?: boolean) {
  const card = new MelittaBaristaCard();
  card.setConfig({type: "custom:melitta-barista-card", entity_prefix: "test",
    show_profiles: false, show_maintenance: true, show_settings: true, hide_offline_controls: hide});
  const setting = {entity_id: "number.test_custom", state: "0", attributes: {
    friendly_name: "Stored setting", reading_entry_id: "my-machine", reading_section: "settings",
    last_read: "2026-12-16T10:00:00Z",
  }};
  card.hass = {locale: {language: "en"}, states: {
    "sensor.test_connection": {state: offline ? "Disconnected" : "Connected", attributes: {entry_id: "my-machine"}},
    "sensor.test_state": {state: offline ? "unavailable" : "Ready", attributes: {}},
    "select.test_recipe": {state: "Espresso", attributes: {options: ["Espresso"]}},
    "button.test_descaling": {state: "unknown", attributes: {}},
    [setting.entity_id]: setting,
  }} as never;
  Object.assign(card, {_offline: offline});
  return markup((card as unknown as {render(): TemplateResult}).render());
}

describe("offline display preference", () => {
  it("keeps the existing menu by default and restores it while online", () => {
    expect(view(true)).toContain("recipe-card");
    expect(view(false, true)).toContain("recipe-card");
  });

  it("hides controls and retains enabled sections' confirmed readings including zero", () => {
    const html = view(true, true);
    expect(html).not.toContain("recipe-card");
    expect(html).not.toContain("machine-controls");
    expect(html).toContain("Stored setting");
    expect(html).toContain("<dd>0");
    expect(html).not.toContain("<summary>");
  });
});
