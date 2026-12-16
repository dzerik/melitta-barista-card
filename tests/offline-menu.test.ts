import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeAssistant } from "custom-card-helpers";
import { OfflineMenu } from "../src/offline-menu";

const recipe = (state: string) => ({
  entity_id: "select.coffee_recipe", state,
  attributes: state === "unavailable" ? {} : { options: ["Espresso", "Cappuccino"] },
}) as HomeAssistant["states"][string];

describe("last observed menu", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("restores a known menu after reload only for the same visible entity and scope", () => {
    const menu = new OfflineMenu();
    const seen = recipe("Espresso"), offline = recipe("unavailable");
    menu.updateScope("user-a:machine-a", true);
    menu.observe([seen], true);
    menu.observe([offline], true);
    const fresh = new OfflineMenu();
    fresh.updateScope("user-a:machine-a", true);
    expect(fresh.display(offline, true)?.attributes.options).toEqual(seen.attributes.options);
    expect(fresh.display(offline, false)).toBe(offline);
    expect(fresh.display(undefined, true)).toBeUndefined();
    fresh.updateScope("user-b:machine-a", true);
    expect(fresh.display(offline, true)).toBe(offline);
  });

  it("uses fresh HA values when available and handles malformed stored data", () => {
    const menu = new OfflineMenu(), seen = recipe("Espresso"), offline = recipe("unavailable");
    localStorage.setItem("scope", "42");
    menu.updateScope("scope", true);
    expect(menu.display(offline, true)).toBe(offline);
    menu.observe([seen], true);
    const fresh = recipe("Cappuccino");
    expect(menu.display(fresh, true)).toBe(fresh);
  });
});
