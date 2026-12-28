import { describe, expect, it } from "vitest";
import { collectStats } from "../src/sections/stats";
import type { UiContract } from "../src/contract";

const recipe = (name_key: string, name: string) => ({name_key, name});
const contract = {recipes: [recipe("coffee", "Lungo"), recipe("espresso", "Espresso"),
  recipe("chilled_lungo", "Chilled Lungo"), recipe("chilled_americano", "Chilled Americano")]} as UiContract;
const stat = (suffix: string, state: string, reading_key?: string) => ({
  entity_id: "sensor.nivona_nivo_9101_" + suffix, state,
  attributes: {reading_key, friendly_name: "Custom name", reading_section:"stats"},
}) as never;
const data = (stats: never[]) => collectStats(undefined, stats, "nivona_nivo_9101", contract);

describe("machine stats", () => {
  it("uses the same descending drink order as total_cups without counting operations twice", () => {
    const remote = stat("remote_starts", "35");
    const result = data([remote, stat("coffee","1"), stat("chilled_americano","4"),
      stat("total_beverages","6"), stat("chilled_coffee","0"), stat("espresso","1")]);
    expect(result.total).toBe(6);
    expect(result.drinks.map(d => [d.name, d.count])).toEqual([
      ["Chilled Americano",4], ["Lungo",1], ["Espresso",1], ["Chilled Lungo",0],
    ]);
    expect(result.other).toEqual([remote]);
    const old = collectStats({state:"6",attributes:{Lungo:1, "Chilled Americano":4}});
    expect(old.drinks[0].name).toBe(result.drinks[0].name);
    expect(old.total).toBe(6);
  });
  it("uses semantic keys on renamed entities, preserves zero and does not invent a total", () => {
    const invalid = stat("coffee", "12broken"), unknown = stat("custom_espresso", "7");
    const r = data([stat("custom","0","espresso"), invalid, unknown]);
    expect(r.drinks.map(d => [d.name,d.count])).toEqual([["Espresso",0]]);
    expect(r.total).toBeNull();
    expect(r.other).toEqual([invalid, unknown]);
    expect(data([stat("renamed","0","total_beverages")]).total).toBe(0);
  });
  it("uses the real scope of a 79x coffee-only counter and keeps offline drinks", () => {
    const m = collectStats(undefined, [stat("total_beverages","3","total_coffee_brews"),
        stat("americano","3","cappuccino")], "nivona_nivo_9101");
    expect(m.total).toBe(3);
    expect(m.coffeeOnly).toBe(true);
    expect(m.drinks[0].name).toBe("Cappuccino");
  });
});
