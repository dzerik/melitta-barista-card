import { describe, expect, it } from "vitest";
import type { HomeAssistant } from "custom-card-helpers";
import type { UiContract } from "../src/contract";
import { myCoffeeSlots } from "../src/mycoffee";
import { favoritesView } from "../src/favorites-controller";
import { recipeSourceForName, sourceKey, supportsFavorites, type Favorite } from "../src/favorites";
import type { Entity } from "../src/sections/retained";

const entity = (entity_id: string, state: string, attrs = {}) =>
  ({entity_id, state, attributes:attrs}) as Entity;
const field = (slot: number, key: string, state: string, attrs = {}) =>
  entity("sensor.renamed_" + slot + key, state, {
    reading_entry_id:"n", mycoffee_slot:slot, reading_key:key, ...attrs,
  });
const slots = (fields:Entity[], buttons:Entity[] = []) => myCoffeeSlots({
  states:Object.fromEntries(buttons.map(b => [b.entity_id,b])),
} as HomeAssistant, fields, "nivo", "n");

describe("MyCoffee", () => {
  it("uses physical slot IDs, model-specific flags and mL, independently of names", () => {
    const ml = {unit_of_measurement:"mL", raw_value:400};
    const result = slots([
      field(0,"enabled","0",{mycoffee_enabled:false}), field(1,"enabled","2",{mycoffee_enabled:true}),
      field(1,"coffee_amount","40",ml), field(1,"milk_amount","110",ml),
      field(1,"milk_foam_amount","30",ml), field(2,"enabled","1",{reading_entry_id:"other"}),
    ], [
      entity("button.renamed","unknown",{mycoffee_entry_id:"n",mycoffee_slot:1,recipe_name:"Latte"}),
      entity("button.other","unknown",{mycoffee_entry_id:"other",mycoffee_slot:1}),
    ]);
    expect(result.count).toBe(2);
    expect([...result.active.keys()]).toEqual([1]);
    expect(result.active.get(1)).toMatchObject({name:"Latte", button:"button.renamed",
      icon:{total_ml:180,foam:{ml:30},layers:[{ml:40},{ml:110}]}});
  });
  it("retains readings while offline without treating raw levels as volume or enabling a start", () => {
    const slot = slots([field(0,"enabled","1"),field(0,"coffee_amount","400")], [
      entity("button.nivo_brew_mycoffee_slot_1","unavailable"),
    ]).active.get(0);
    expect(slot?.name).toBe("MyCoffee 1");
    expect(slot?.button).toBeUndefined();
    expect(slot?.icon).toBeUndefined();
  });
  it("uses one-based suffixes for legacy HA sensors and ignores another machine", () => {
    const rows = [entity("sensor.nivo_mycoffee_slot_1_enabled","1",{reading_entry_id:"n"})];
    const id = "button.nivo_brew_mycoffee_slot_1";
    expect(slots(rows,[entity(id,"unknown")]).active.get(0)?.button).toBe(id);
    expect(slots(rows,[entity(id,"unknown",{mycoffee_entry_id:"other"})]).active.get(0)?.button).toBeUndefined();
  });
});

describe("native favorites", () => {
  const contract = {capabilities:{supports_favorites:false,favorite_sources:["catalog","mycoffee"]},
    recipes:[{recipe_id:0,name_key:"coffee",name:"Lungo"}]} as unknown as UiContract;
  it("keeps the native selector, including 0, and never derives a negative Melitta recipe", () => {
    expect(supportsFavorites(contract)).toBe(true);
    const source = recipeSourceForName("Lungo",contract)!;
    expect(source).toEqual({kind:"catalog",recipe_id:0,name_key:"coffee"});
    expect(sourceKey(source)).not.toBe(sourceKey({kind:"mycoffee",slot:0}));
    const legacy = {...contract,capabilities:{}} as UiContract;
    expect(recipeSourceForName("Lungo",legacy)).toBeNull();
    expect(supportsFavorites(legacy)).toBe(false);
  });
  it("brews live sources without waiting for a Melitta composition snapshot", () => {
    const list = [
      {id:"a",source:recipeSourceForName("Lungo",contract),snapshot:null},
      {id:"b",source:{kind:"mycoffee",slot:0},snapshot:null,current_name:"Breakfast"},
    ] as Favorite[];
    const view = favoritesView(list, {contract,dk:null,profileNames:{},directKeyLabel:x=>x});
    expect(view.labels).toEqual({a:"Lungo",b:"Breakfast"});
    expect(view.missingSnapshot).toEqual({a:false,b:false});
  });
});
