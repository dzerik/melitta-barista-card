import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
import { MelittaBaristaCard } from "../src/melitta-barista-card";

type Card = any; // private card API under test

const REC = {
  category: 1, c1_process: "coffee", c1_intensity: "strong", c1_aroma: "standard",
  c1_temperature: "normal", c1_shots: 1, c1_portion_ml: 80,
};
const PROFILES = ["My Coffee", "Anna"];

function setup() {
  const callService = vi.fn().mockResolvedValue({});
  const card = new MelittaBaristaCard() as Card;
  card.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "machine" });
  /** Home Assistant reports the profile; null = the profile entity is gone. */
  const report = (active: number | null, entryId: string | undefined = "A") => {
    const old = card.hass;
    card.hass = {
      locale: { language: "en" }, callService, callWS: vi.fn().mockResolvedValue({}),
      states: {
        "sensor.machine_connection": { state: "Connected", attributes: {entry_id: entryId} },
        "sensor.machine_state": { state: "Ready", attributes: {} },
        ...(active === null ? {} : { "select.machine_profile": { state: PROFILES[active], attributes: {
          options: PROFILES, active_profile: active,
          directkey_recipes: { 0: { "Café Crème": REC }, 1: { "Café Crème": REC } },
        } } }),
      },
    };
    card.willUpdate(new Map([["hass", old]]));
  };
  const brews = () => callService.mock.calls.filter((c) => c[1] === "brew_directkey").length;
  report(0);
  return { card, report, brews };
}

describe("DirectKey selection belongs to one profile", () => {
  it("after a profile change the first tap selects and the second brews", () => {
    const { card, report, brews } = setup();
    card._handleDkClick("cafe_creme");
    report(1);
    expect(card._selectedDk).toBeNull();
    card._handleDkClick("cafe_creme");
    expect(brews()).toBe(0);
    card._handleDkClick("cafe_creme");
    expect(brews()).toBe(1);
  });

  it("tapping a profile tab drops the selection before Home Assistant answers", () => {
    const { card, brews } = setup();
    card._handleDkClick("cafe_creme");
    card._selectProfile(1);
    card._handleDkClick("cafe_creme");
    expect(brews()).toBe(0);
  });

  it("other updates of the same profile keep it, also across a gap", () => {
    const { card, report, brews } = setup();
    card._handleDkClick("cafe_creme");
    report(0);
    report(null);
    report(0);
    card._handleDkClick("cafe_creme");
    expect(brews()).toBe(1);
  });
});

it("does not carry a selection to a replacement entry with the same prefix and profile", () => {
  const { card, report, brews } = setup();
  card._handleDkClick("cafe_creme");
  report(null);
  report(0, "B");
  card._handleDkClick("cafe_creme");
  expect(brews()).toBe(0);
  card._handleDkClick("cafe_creme");
  expect(brews()).toBe(1);
});
