import { parameterEnabledFor, type ResolvedParameters } from "./contract-wiring";
import type { RecipeComponents } from "./recipe";

/** Scale positive, active portions together on the machine's per-component grids. */
export function freestyleCup(
  base: RecipeComponents, params: ResolvedParameters, targetMl: number | null,
) {
  if (!params.rendered.portion_ml || (params.portionUnit ?? "ml").toLowerCase() !== "ml") return null;

  const active = [];
  let total = 0;
  let min = 0;
  let max = 0;
  let minScale = 0;
  let maxScale = Infinity;
  for (const key of ["c1", "c2"] as const) {
    const { process, portion_ml: ml } = base[key];
    if (process === "none" || ml === 0) continue;
    if (!parameterEnabledFor(params, "portion_ml", process) || !Number.isSafeInteger(ml) || ml < 0) return null;
    const range = params.limits[key];
    if (![range.min, range.max, range.step].every(Number.isSafeInteger) || range.min < 0 || range.step <= 0) return null;
    const first = range.min || range.step; // Keep a positive ingredient active.
    const last = range.min + Math.floor((range.max - range.min) / range.step) * range.step;
    if (last < first) return null;
    active.push({ key, ml, first, last, step: range.step });
    total += ml;
    min += first;
    max += last;
    minScale = Math.max(minScale, first / ml);
    maxScale = Math.min(maxScale, last / ml);
  }
  if (minScale > maxScale) return null;
  if (targetMl === null || !total) return { recipe: base, total, min, max };

  const scale = Math.min(maxScale, Math.max(minScale, targetMl / total));
  const recipe = { ...base };
  for (const { key, ml, first, last, step } of active) {
    const units = (ml * scale - first) / step;
    // Account for binary floating-point error at exact half steps.
    const rounded = Math.round(units + Number.EPSILON * Math.max(1, Math.abs(units)) * 4);
    recipe[key] = { ...base[key], portion_ml: Math.min(last, Math.max(first, first + rounded * step)) };
  }
  return { recipe, total, min, max };
}
