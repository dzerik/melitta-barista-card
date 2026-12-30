// Shared component fields for Freestyle brewing and DirectKey editing.
// toServicePayload serializes the fields accepted by both services.

import {
  FREESTYLE_PROCESSES_WITH_NONE, FREESTYLE_INTENSITIES, FREESTYLE_AROMAS,
  FREESTYLE_TEMPERATURES, FREESTYLE_SHOTS, PORTION_LIMITS,
} from "./const";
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
  milk_mode?: MilkMode | null;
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

/** The integration reports shots as words; numbers are the older form. */
function readShots(value: unknown): Shots | undefined {
  if (typeof value === "number") return SHOTS_TO_STRING[value];
  return FREESTYLE_SHOTS.find(token => token === value);
}

export function fromDkRecipe(r: DirectKeyRecipe): RecipeComponents {
  return fromRecipeFields(r as unknown as Record<string, unknown>);
}

/** Never offer to send a recipe built from missing amounts or unsupported tokens. */
export function hasRecipeFields(raw: Record<string, unknown>): boolean {
  return (["c1", "c2"] as const).every(comp => {
    const field = (key: string) => raw[`${comp}_${key}`];
    const process = field("process");
    if (comp === "c2" && (process === undefined || process === "none")) return true;
    const ml = field("portion_ml");
    const { max, step } = PORTION_LIMITS[comp];
    if (!FREESTYLE_PROCESSES_WITH_NONE.some(t => t === process) || process === "none" ||
        typeof ml !== "number" || ml <= 0 || ml > max || ml % step !== 0) return false;
    if (process === "coffee" && !readShots(field("shots"))) return false;
    return [
      ["intensity", FREESTYLE_INTENSITIES], ["temperature", FREESTYLE_TEMPERATURES],
      ["aroma", FREESTYLE_AROMAS],
    ].every(([key, choices]) => {
      const value = field(String(key));
      return value === undefined || (typeof value === "string" && (choices as readonly string[]).includes(value));
    });
  });
}

/** Read the flat fields shared by the profile and recipe selectors. */
export function fromRecipeFields(raw: Record<string, unknown>): RecipeComponents {
  const read = (comp: "c1" | "c2", fallback: ComponentSpec): ComponentSpec => {
    const field = (key: string) => raw[`${comp}_${key}`];
    const word = <T extends string>(key: string, other: T): T => {
      const value = field(key);
      return typeof value === "string" && value ? value as T : other;
    };
    const shots = readShots(field("shots"));
    const mode = field("milk_mode");
    const milkMode: MilkMode | null | undefined =
      mode === "milk_froth" || mode === "warm_milk" ? mode :
        mode !== undefined || !shots ? null : undefined;
    const blend = field("blend");
    return {
      process: word("process", fallback.process),
      intensity: word("intensity", fallback.intensity),
      aroma: word("aroma", fallback.aroma),
      temperature: word("temperature", fallback.temperature),
      shots: shots ?? fallback.shots,
      ...(field("process") === "milk" && milkMode !== undefined ? { milk_mode: milkMode } : {}),
      portion_ml: Number(field("portion_ml") ?? fallback.portion_ml) || 0,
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
