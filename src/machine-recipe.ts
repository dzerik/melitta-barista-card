// Changes to a recipe stored on the machine (DOM-free).

import { freestyleHoppers, parameterEnabledFor, type ResolvedParameters } from "./contract-wiring";
import { displayedMilkMode, effectiveShots, type ComponentSpec, type RecipeComponents } from "./recipe";

export interface RecipeChange {
  /** Field of the `save_recipe` action. */
  field: string;
  component: 1 | 2;
  family: string;
  /** The machine stores the milk preparation as shots. */
  milk?: boolean;
  /** undefined = the setting did not apply before. */
  from?: string | number;
  to: string | number;
}

/** Ids of the recipes every profile shares; only these can be written. */
export function isMachineRecipe(id: unknown): id is number {
  return typeof id === "number" && id >= 200 && id <= 223;
}

type Setting = [family: string, value: string | number];

/** The settings that matter for this ingredient; the machine keeps all others as they are. */
function settings(spec: ComponentSpec, vocab: ResolvedParameters): Setting[] {
  if (spec.process === "none") return [["process", "none"], ["portion_ml", 0]];
  const out: Setting[] = [["process", spec.process], ["portion_ml", spec.portion_ml]];
  if (freestyleHoppers(vocab, spec.process).length) out.push(["blend", spec.blend ?? "hopper_1"]);
  if (spec.process === "milk") {
    out.push(["shots", effectiveShots({ ...spec, milk_mode: displayedMilkMode(spec) })]);
  }
  for (const family of ["intensity", "aroma", "temperature", "shots"] as const) {
    if (family === "shots" && spec.process === "milk") continue;
    if (parameterEnabledFor(vocab, family, spec.process)) out.push([family, spec[family]]);
  }
  return out;
}

export function recipeChanges(
  stored: RecipeComponents, draft: RecipeComponents, vocab: ResolvedParameters,
): RecipeChange[] {
  return ([1, 2] as const).flatMap(component => {
    const before = new Map(settings(stored[`c${component}`], vocab));
    return settings(draft[`c${component}`], vocab)
      .filter(([family, to]) => before.get(family) !== to)
      .map(([family, to]) => ({
        field: family === "portion_ml" ? `portion${component}_ml` : `${family}${component}`,
        component, family, from: before.get(family), to,
        ...(family === "shots" && draft[`c${component}`].process === "milk" ? { milk: true } : {}),
      }));
  });
}
