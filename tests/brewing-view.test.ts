import { describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { defaultRecipe } from "../src/recipe";
import { freestylePreviewSpec } from "../src/freestyle-preview";
import { renderDrinkIcon } from "../src/drink-icon";
import { MelittaBaristaCard } from "../src/melitta-barista-card";

vi.hoisted(() => { Object.assign(globalThis, { window: { customCards: [] } }); });

function markup(value: unknown): string {
  if (Array.isArray(value)) return value.map(markup).join("");
  if (value && typeof value === "object") {
    const template = value as TemplateResult;
    return template.strings?.map((s, i) => s + markup(template.values[i])).join("") ?? "";
  }
  return typeof value === "string" ? value : "";
}

function fixture() {
  const card = new MelittaBaristaCard();
  card.setConfig({type: "custom:melitta-barista-card", entity_prefix: "test", compact: true});
  const started = "2026-11-20T12:00:00.100Z";
  const event = {
    state: started, attributes: {event_type: "brew_started", source: "ha", recipe_name: "Cappuccino", restored: false},
  };
  const states = {
    "sensor.test_state": {state: "Brewing", last_changed: started, attributes: {}},
    "sensor.test_connection": {state: "Connected", attributes: {}},
    "select.test_recipe": {state: "Hot Water", attributes: {}},
    "event.test_machine_event": event,
  };
  card.hass = {states, locale: {language: "en"}} as never;
  const view = card as unknown as {willUpdate(changed: Map<string, unknown>): void; render(): TemplateResult};
  function render() {
    view.willUpdate(new Map([["hass", undefined]]));
    return markup(view.render());
  }
  return {card, states, event, render};
}

describe("current brew", () => {
  it("uses the start event and keeps its name across a prompt during the same brew", () => {
    const {event, render} = fixture();
    expect(render()).toContain("Cappuccino");
    event.attributes.event_type = "prompt_raised";
    event.attributes.recipe_name = "";
    const duringPrompt = render();
    expect(duringPrompt).toContain("Cappuccino");
    expect(duringPrompt).not.toContain("Hot Water");
  });

  it.each(["restored", "stale", "machine", "absent"])("renders an unnamed %s brew without a guessed drink", (kind) => {
    const {card, event, render} = fixture();
    if (kind === "restored") event.attributes.restored = true;
    if (kind === "stale") event.state = "2026-11-20T11:59:30Z";
    if (kind === "machine") event.attributes.source = "machine";
    if (kind === "absent") delete card.hass.states["event.test_machine_event"];
    const output = render();
    expect(output).not.toContain("Hot Water");
    expect(output).not.toContain("Cappuccino");
    expect(output).toContain("Brewing");
    expect(output).not.toContain("brew-active");
  });

  it("follows a renamed machine event only on the displayed device", () => {
    const {card, render} = fixture();
    const original = card.hass.states["event.test_machine_event"];
    delete card.hass.states["event.test_machine_event"];
    for (const [id, drink] of [["event.other_machine", "Latte"], ["event.mon_cafe", "Ristretto"]]) {
      card.hass.states[id] = {...original, attributes: {...original.attributes,
        event_types: ["brew_started", "brew_finished"], recipe_name: drink}};
    }
    Object.assign(card.hass, {entities: {
      "sensor.test_state": {device_id: "this-machine"},
      "event.other_machine": {device_id: "other-machine"},
      "event.mon_cafe": {device_id: "this-machine"},
    }});
    expect(render()).toContain("Ristretto");
    expect(render()).not.toContain("Latte");
  });

  it("ignores an event belonging to another device even if its ID looks right", () => {
    const {card, render} = fixture();
    Object.assign(card.hass, {entities: {
      "sensor.test_state": {device_id: "this-machine"},
      "event.test_machine_event": {device_id: "other-machine"},
    }});
    expect(render()).not.toContain("Cappuccino");
  });

  it("draws the actual ingredients of a custom brew in the active view", () => {
    const {event, render} = fixture();
    const drink = defaultRecipe();
    drink.c2 = {...drink.c2, process: "milk", milk_mode: "warm_milk", portion_ml: 180};
    Object.assign(event.attributes, {recipe_name: "My morning cup", components: [drink.c1, drink.c2]});
    expect(render()).toContain(markup(renderDrinkIcon(
      freestylePreviewSpec(drink), 64, "brew-active", "classic", "My morning cup",
    )));
  });

  it("drops a known name when the next brew starts", () => {
    const {states, render} = fixture();
    expect(render()).toContain("Cappuccino");
    states["sensor.test_state"].last_changed = "2026-11-20T12:02:01Z";
    expect(render()).not.toContain("Cappuccino");
  });
});
