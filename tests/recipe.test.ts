import { describe, it, expect } from "vitest";
import {
  defaultRecipe,
  displayedMilkMode,
  fromDkRecipe,
  toServicePayload,
  SHOTS_TO_STRING,
} from "../src/recipe";
import type { DirectKeyRecipe } from "../src/types";

const dkRecipe: DirectKeyRecipe = {
  category: 1,
  c1_process: "coffee",
  c1_intensity: "strong",
  c1_aroma: "intense",
  c1_temperature: "high",
  c1_shots: 2,
  c1_portion_ml: 60,
  c2_process: "milk",
  c2_intensity: "medium",
  c2_aroma: "standard",
  c2_temperature: "normal",
  c2_shots: 0,
  c2_portion_ml: 120,
};

describe("toServicePayload", () => {
  it("emits the exact melitta_barista service contract keys", () => {
    const payload = toServicePayload(defaultRecipe());
    expect(Object.keys(payload).sort()).toEqual([
      "aroma1", "aroma2",
      "intensity1", "intensity2",
      "portion1_ml", "portion2_ml",
      "process1", "process2",
      "shots1", "shots2",
      "temperature1", "temperature2",
    ]);
  });

  it("maps defaults to the historical values", () => {
    expect(toServicePayload(defaultRecipe())).toEqual({
      process1: "coffee", intensity1: "medium", aroma1: "standard",
      portion1_ml: 40, temperature1: "normal", shots1: "one",
      process2: "none", intensity2: "medium", aroma2: "standard",
      portion2_ml: 0, temperature2: "normal", shots2: "none",
    });
  });
});

describe("fromDkRecipe -> toServicePayload round-trip", () => {
  it("preserves every field of a fully populated recipe", () => {
    expect(toServicePayload(fromDkRecipe(dkRecipe))).toEqual({
      process1: "coffee", intensity1: "strong", aroma1: "intense",
      portion1_ml: 60, temperature1: "high", shots1: "two",
      process2: "milk", intensity2: "medium", aroma2: "standard",
      portion2_ml: 120, temperature2: "normal", shots2: "none",
    });
  });

  it("falls back to defaults for missing fields", () => {
    const rc = fromDkRecipe({ category: 0 } as DirectKeyRecipe);
    expect(rc.c1).toEqual({
      process: "coffee", intensity: "medium", aroma: "standard",
      temperature: "normal", shots: "one", portion_ml: 40,
    });
    expect(rc.c2).toEqual({
      process: "none", intensity: "medium", aroma: "standard",
      temperature: "normal", shots: "none", portion_ml: 0,
    });
  });
});

describe("fromDkRecipe shots", () => {
  // The integration reports DirectKey shots as words; numbers are the older form.
  it.each([["none", 0], ["one", 1], ["two", 2], ["three", 3]] as const)(
    "reads %s and %i alike", (word, number) => {
      for (const value of [word, number]) {
        const rc = fromDkRecipe({ ...dkRecipe, c1_shots: value, c2_shots: value });
        expect([rc.c1.shots, rc.c2.shots]).toEqual([word, word]);
      }
    });

  it("keeps warm milk warm when an unrelated setting is saved", () => {
    const rc = fromDkRecipe({ ...dkRecipe, c2_process: "milk", c2_shots: "one" });
    expect(displayedMilkMode(rc.c2)).toBe("warm_milk");
    rc.c1 = { ...rc.c1, portion_ml: 100 };
    expect(toServicePayload(rc).shots2).toBe("one");
  });

  it("keeps froth in the first component when editing the second", () => {
    const rc = fromDkRecipe({ ...dkRecipe, c1_process: "milk", c1_shots: "none" });
    expect(displayedMilkMode(rc.c1)).toBe("milk_froth");
    rc.c2 = { ...rc.c2, portion_ml: 100 };
    expect(toServicePayload(rc).shots1).toBe("none");
  });

  it("falls back for unknown values", () => {
    const rc = fromDkRecipe({ ...dkRecipe, c1_shots: "many" as never, c2_shots: 9 });
    expect([rc.c1.shots, rc.c2.shots]).toEqual(["one", "none"]);
  });
});

describe("SHOTS_TO_STRING", () => {
  it("covers 0-3", () => {
    expect(SHOTS_TO_STRING[0]).toBe("none");
    expect(SHOTS_TO_STRING[1]).toBe("one");
    expect(SHOTS_TO_STRING[2]).toBe("two");
    expect(SHOTS_TO_STRING[3]).toBe("three");
  });
});
