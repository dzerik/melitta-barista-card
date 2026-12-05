import { describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import { setLanguage } from "../src/localize/localize";

vi.hoisted(() => { Object.assign(globalThis, { window: { customCards: [] } }); });

const autoOff = "auto_off_after";
const energy = "energy_saving";
const labels = ["9 min", "30 min", "1 h", "4 h", "8 h", "Off"];

function descriptor(key: string, domain: string = "select", options = labels) {
  return {
    setting: key, control: domain, group: "power", writable: true,
    entity: { domain, entity_suffix: key },
    options: options.map((label, value) => ({ label, value, token: label === "Off" ? "off" : null })),
  };
}

function fixture(entries: ReturnType<typeof descriptor>[] | null, manufacturer = "Melitta") {
  const card = new MelittaBaristaCard();
  card.setConfig({type: "custom:melitta-barista-card", entity_prefix: "test"});
  const states: Record<string, {state: string; attributes: Record<string, unknown>}> = {};
  const callService = vi.fn();
  card.hass = {states, locale: {language: "ru"}, callService,
    entities: {"sensor.test_state": {device_id: "device"}},
    devices: {device: {manufacturer}},
  } as never;
  setLanguage(card.hass);
  const view = card as unknown as {_contract: unknown; _renderSettings(): TemplateResult};
  view._contract = entries && {settings: entries, machine: {brand: manufacturer.toLowerCase()}};
  return {card, states, callService, render: () => view._renderSettings()};
}

function templates(value: unknown): TemplateResult[] {
  if (Array.isArray(value)) return value.flatMap(templates);
  const template = value as TemplateResult | undefined;
  return template?.strings ? [template, ...template.values.flatMap(templates)] : [];
}

function text(value: unknown): string {
  return templates(value).flatMap(t => t.values.filter(v => typeof v === "string")).join(" ");
}

function findTemplate(view: TemplateResult, html: string) {
  return templates(view).find(t => t.strings.some(s => s.includes(html)));
}

describe("Melitta timer settings", () => {
  it.each([true, false])("renders the live presets and writes the unmodified label (contract %s)", (hasContract) => {
    const {states, callService, render} = fixture(hasContract ? [descriptor(autoOff), descriptor(energy)] : null);
    states["select.test_auto_off_after"] = {state: "8 h", attributes: {options: [...labels.slice(0, -1), "16 h"]}};
    states["select.test_energy_saving"] = {state: "3 min", attributes: {options: ["3 min", "30 min"]}};
    const view = render();
    const options = templates(view).filter(t => t.strings.some(s => s.includes("<option value=")));
    expect(options.map(t => t.values[0])).toEqual([...labels.slice(0, -1), "16 h", "3 min", "30 min"]);
    const selected = options.find(t => t.values[0] === "8 h")!;
    expect(selected.values).toContain(true);
    expect(text(selected)).toMatch(/8\s*ч/);
    expect(text(view)).toContain("3 мин");
    expect(text(view)).not.toContain("Минут до выключения");
    const onChange = findTemplate(view, "<select ")!.values.find(v => typeof v === "function") as Function;
    onChange({target: {value: "16 h"}});
    expect(callService).toHaveBeenCalledWith("select", "select_option", {entity_id:"select.test_auto_off_after", option:"16 h"});
  });

  it("resolves a renamed timer on the same machine and ignores a colliding entity ID", () => {
    const {card, states, callService, render} = fixture([descriptor(autoOff)]);
    Object.assign(card.hass, {entities: {
      "sensor.test_state": {device_id: "device"},
      "select.test_auto_off_after": {device_id: "other", translation_key: autoOff, platform: "melitta_barista"},
      "select.night_timer": {device_id: "device", translation_key: autoOff, platform: "melitta_barista"},
    }});
    states["select.test_auto_off_after"] = {state: "Off", attributes: {options: ["Off"]}};
    states["select.night_timer"] = {state: "8 h", attributes: {options: ["4 h", "8 h"]}};
    const view = render();
    expect(text(view)).toContain("8 ч");
    const control = findTemplate(view, "<select ")!;
    const handler = control.values.find(v => typeof v === "function") as Function;
    handler({target: {value: "4 h"}});
    expect(callService).toHaveBeenCalledWith("select", "select_option", {entity_id:"select.night_timer", option:"4 h"});
    delete states["select.night_timer"];
    expect(templates(render())).toHaveLength(0);
  });

  it("uses contract presets before live options load and translates Off", () => {
    const {states, render} = fixture([descriptor(autoOff)]);
    states["select.test_auto_off_after"] = {state: "Off", attributes: {}};
    const options = templates(render()).filter(t => t.strings.some(s => s.includes("<option value=")));
    expect(options.map(t => t.values[0])).toEqual(labels);
    expect(text(options.at(-1))).toMatch(/Выкл/i);
  });

  it.each(["unknown", "unavailable"])("does not display the first preset for %s", state => {
    const {states, render} = fixture([descriptor(autoOff)]);
    states["select.test_auto_off_after"] = {state, attributes: {options: labels}};
    expect(text(render())).toContain("—");
  });

  it.each([true, false])("replaces old Melitta controls with an upgrade hint (contract %s)", hasContract => {
    const {states, render} = fixture(hasContract ? [descriptor(autoOff, "number"), descriptor(energy, "switch")] : null);
    states["number.test_auto_off_after"] = {state: "4", attributes: {unit_of_measurement: "min"}};
    states["switch.test_energy_saving"] = {state: "on", attributes: {}};
    const view = render();
    expect(text(view)).toContain("0.97.0");
    expect(findTemplate(view, "toggle-track")).toBeUndefined();
    expect(findTemplate(view, "<input")).toBeUndefined();
    expect(text(view)).not.toContain("4 мин");
  });

  it("leaves a different brand's switch control usable", () => {
    const {states, render} = fixture([descriptor(energy, "switch")], "Nivona");
    states["switch.test_energy_saving"] = {state: "on", attributes: {}};
    expect(findTemplate(render(), "toggle-track")).toBeDefined();
    expect(text(render())).not.toContain("0.97.0");
  });

  it("does not fall back to obsolete timers when the contract select is missing", () => {
    const {states, render} = fixture([descriptor(autoOff), descriptor(energy)]);
    states["number.test_auto_off_after"] = {state: "4", attributes: {}};
    states["switch.test_energy_saving"] = {state: "on", attributes: {}};
    expect(templates(render())).toHaveLength(0);
  });
});
