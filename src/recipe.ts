// Shared component fields for Freestyle brewing and DirectKey editing.
// toServicePayload serializes the fields accepted by both services.

import type { Process, Intensity, Aroma, Temperature, Shots } from "./const";
import type { DirectKeyRecipe } from "./types";

export type MilkMode = "warm_milk" | "milk_froth";

export interface ComponentSpec {
  process: Process;
  intensity: Intensity;
  aroma: Aroma;
  temperature: Temperature;
  shots: Shots;
  /** Explicit local choice; absence preserves the legacy shots value. */
  milk_mode?: MilkMode;
  /** Explicit bean hopper for Freestyle coffee. */
  blend?: string;
  portion_ml: number;
}

export interface RecipeComponents {
  c1: ComponentSpec;
  c2: ComponentSpec;
}

export const SHOTS_TO_STRING: Record<number, Shots> = {
  0: "none", 1: "one", 2: "two", 3: "three",
};

export function defaultComponent1(): ComponentSpec {
  return {
    process: "coffee",
    intensity: "medium",
    aroma: "standard",
    temperature: "normal",
    shots: "one",
    portion_ml: 40,
  };
}

export function defaultComponent2(): ComponentSpec {
  return {
    process: "none",
    intensity: "medium",
    aroma: "standard",
    temperature: "normal",
    shots: "none",
    portion_ml: 0,
  };
}

export function defaultRecipe(): RecipeComponents {
  return { c1: defaultComponent1(), c2: defaultComponent2() };
}

export function fromDkRecipe(r: DirectKeyRecipe): RecipeComponents {
  return {
    c1: {
      process: (r.c1_process as Process) || "coffee",
      intensity: (r.c1_intensity as Intensity) || "medium",
      aroma: (r.c1_aroma as Aroma) || "standard",
      temperature: (r.c1_temperature as Temperature) || "normal",
      shots: SHOTS_TO_STRING[r.c1_shots] || "one",
      portion_ml: r.c1_portion_ml || 40,
    },
    c2: {
      process: (r.c2_process as Process) || "none",
      intensity: (r.c2_intensity as Intensity) || "medium",
      aroma: (r.c2_aroma as Aroma) || "standard",
      temperature: (r.c2_temperature as Temperature) || "normal",
      shots: SHOTS_TO_STRING[r.c2_shots] || "none",
      portion_ml: r.c2_portion_ml || 0,
    },
  };
}

/** Read flat `c1_*`/`c2_*` fields; recipes report shots as words, DirectKey slots as numbers. */
export function fromRecipeFields(raw: Record<string, unknown>): RecipeComponents {
  const read = (comp: "c1" | "c2", fallback: ComponentSpec): ComponentSpec => {
    const field = (key: string) => raw[`${comp}_${key}`];
    const word = <T extends string>(key: string, other: T): T => {
      const value = field(key);
      return typeof value === "string" && value ? value as T : other;
    };
    const shots = field("shots");
    const blend = field("blend");
    return {
      process: word("process", fallback.process),
      intensity: word("intensity", fallback.intensity),
      aroma: word("aroma", fallback.aroma),
      temperature: word("temperature", fallback.temperature),
      shots: typeof shots === "number" ? SHOTS_TO_STRING[shots] ?? fallback.shots : word("shots", fallback.shots),
      portion_ml: Number(field("portion_ml")) || 0,
      ...(typeof blend === "string" && blend ? { blend } : {}),
    };
  };
  return { c1: read("c1", defaultComponent1()), c2: read("c2", defaultComponent2()) };
}

/** Serialize the legacy service fields, resolving explicit milk modes locally. */
export function toServicePayload(rc: RecipeComponents): Record<string, string | number> {
  return {
    process1: rc.c1.process,
    intensity1: rc.c1.intensity,
    aroma1: rc.c1.aroma,
    portion1_ml: rc.c1.portion_ml,
    temperature1: rc.c1.temperature,
    shots1: effectiveShots(rc.c1),
    process2: rc.c2.process,
    intensity2: rc.c2.intensity,
    aroma2: rc.c2.aroma,
    portion2_ml: rc.c2.portion_ml,
    temperature2: rc.c2.temperature,
    shots2: effectiveShots(rc.c2),
  };
}

/** Resolve only explicit milk choices, preserving inactive and legacy shots. */
export function effectiveShots(spec: ComponentSpec): Shots {
  if (spec.process === "milk") {
    if (spec.milk_mode === "warm_milk") return "one";
    if (spec.milk_mode === "milk_froth") return "none";
  }
  return spec.shots;
}

/** Display a legacy recipe without turning its derived mode into an override. */
export function displayedMilkMode(spec: ComponentSpec): MilkMode {
  return spec.milk_mode ?? (spec.shots === "none" ? "milk_froth" : "warm_milk");
}
