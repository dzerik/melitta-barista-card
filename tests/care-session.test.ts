import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import type { HomeAssistant } from "custom-card-helpers";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  const instance = new MelittaBaristaCard();
  instance.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "m", show_status: true });
  const card = instance as unknown as {
    hass: HomeAssistant;
    willUpdate(changes: Map<string, unknown>): void;
    shouldUpdate(changes: Map<string, unknown>): boolean;
    _pressCareAction(action: string): void;
  };
  const callService = vi.fn(async () => {});
  function update({ entry = "a", buttonEntry = entry, device = "d1", due = true,
      ready = true, available = true, action = "easy_clean", render = true } = {}) {
    const changes = new Map([["hass", card.hass]]);
    const entity = (entity_id: string, state: string, attributes = {}) => ({ entity_id, state, attributes });
    card.hass = { connected: true, locale: {language: "en"}, callService, entities: {
      "sensor.m_connection": {device_id: "d1"}, "button.m_easy_clean": {device_id: device},
    }, states: {
      "sensor.m_connection": entity("sensor.m_connection", "Connected", {entry_id: entry}),
      "sensor.m_state": entity("sensor.m_state", ready ? "Ready" : "Brewing"),
      "button.m_easy_clean": entity("button.m_easy_clean", available ? "unknown" : "unavailable",
        {maintenance_entry_id: buttonEntry, maintenance_action: action}),
      "sensor.care": entity("sensor.care", "on", {reading_entry_id: entry, last_read: "now",
        care_action_due: due ? "easy_clean" : undefined, reading_section: "care"}),
    }} as never;
    if (render) card.willUpdate(changes);
  }
  update();
  return { card, update, callService, tap: () => card._pressCareAction("easy_clean") };
}

describe("Easy Clean confirmation", () => {
  it("allows an unpressed HA button once for two taps on the same machine", () => {
    const {tap, callService, update} = setup();
    tap(); update(); tap(); tap(); tap();
    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService).toHaveBeenCalledWith("button", "press", {entity_id: "button.m_easy_clean"});
  });
  it.each([{entry: "b"}, {due: false}, {ready: false}, {available: false},
           {buttonEntry: "b"}, {device: "d2"}, {action: "descaling"}])(
    "invalidates a pending tap across %j", (change) => {
      const {tap, update, callService} = setup();
      tap(); update(change); update(); tap();
      expect(callService).not.toHaveBeenCalled();
    });
  it("checks the live reminder before the render cycle", () => {
    const {tap, update, callService} = setup();
    tap(); update({due: false, render: false}); tap();
    expect(callService).not.toHaveBeenCalled();
  });
  it("tracks the warning without a device registry record", () => {
    const {card} = setup();
    const before = card.hass;
    const states = {...before.states};
    delete states["sensor.care"];
    card.hass = {...before, states};
    expect(card.shouldUpdate(new Map([["hass", before]]))).toBe(true);
  });
});
