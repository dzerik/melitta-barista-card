// Cross-profile favorites: model helpers. The websocket client lives in api.ts.

import type { UiContract } from "./contract";
import { SHOTS_TO_STRING } from "./recipe";
import { serverString } from "./server-i18n";

export const MAX_FAVORITES = 8;

export type DirectKeyCategory =
  | "espresso" | "cafe_creme" | "cappuccino" | "latte_macchiato"
  | "milk_froth" | "milk" | "water";

export type FavoriteSource =
  | { kind: "catalog"; recipe_id: number; name_key: string }
  | { kind: "mycoffee"; slot: number }
  | { kind: "directkey"; profile: number; category: DirectKeyCategory }
  | { kind: "recipe"; recipe_type: number };

export interface FavoriteSnapshot {
  name: string;
  recipe_type: number;
  c1: Record<string, unknown>;
  c2: Record<string, unknown>;
}

export interface Favorite {
  current_name?: string | null;
  id: string;
  source: FavoriteSource;
  snapshot: FavoriteSnapshot | null;
  /** `false`: the source does not exist on this machine model; it cannot be brewed. */
  available?: boolean;
  /** Own drink name; replaces the name from the machine. */
  name?: string;
  /** Own caption line; "" = hidden, absent = automatic. */
  caption?: string;
}

export interface FavoritesPayload {
  favorites: Favorite[];
  revision: string;
  max: number;
}

/** Absent on integrations older than the favorites feature. */
export function supportsFavorites(contract: UiContract | null | undefined): boolean {
  const caps = contract?.capabilities;
  return caps?.supports_favorites === true || caps?.favorite_sources?.includes("catalog") === true;
}

export function isUnavailable(fav: Favorite | undefined): boolean {
  return fav?.available === false;
}

export function sourceKey(source: FavoriteSource): string {
  if (source.kind === "catalog") return `c:${source.recipe_id}:${source.name_key}`;
  if (source.kind === "mycoffee") return `m:${source.slot}`;
  return source.kind === "directkey"
    ? `dk:${source.profile}:${source.category}`
    : `r:${source.recipe_type}`;
}

export function findFavorite(list: Favorite[], source: FavoriteSource): Favorite | undefined {
  const key = sourceKey(source);
  return list.find((f) => sourceKey(f.source) === key);
}

/**
 * Resolve the select's numeric slot against contract.recipes. Older servers
 * only supply names. List positions vary by model and cannot identify drinks.
 */
export function recipeSourceForName(
  name: string, contract: UiContract | null | undefined, recipes?: unknown,
): FavoriteSource | null {
  const cached = (recipes as Record<string, { recipe_id?: unknown }> | undefined)?.[name];
  const slot = cached?.recipe_id;
  // Only older integrations omit slot IDs on the recipe select.
  const r = contract?.recipes?.find((x) => slot === undefined ? x.name === name : x.recipe_id === slot);
  if (contract?.capabilities?.favorite_sources?.includes("catalog")) {
    return r?.name_key ? {kind: "catalog", recipe_id: r.recipe_id, name_key: r.name_key} : null;
  }
  return r && r.recipe_id >= 200 ? { kind: "recipe", recipe_type: r.recipe_id - 200 } : null;
}

const COMPARED = ["process", "intensity", "aroma", "temperature", "shots", "portion_ml"] as const;

type Rec = Record<string, unknown>;

function configuredRecipe(current: Rec): { type?: number; name?: string } | undefined {
  return current.configured_recipe as { type?: number; name?: string } | undefined;
}

/** Live value in snapshot token format (shots arrive as numbers 0-3 on the card). */
function liveValue(current: Rec, comp: "c1" | "c2", key: string): unknown {
  const v = current[`${comp}_${key}`];
  return key === "shots" && typeof v === "number" ? SHOTS_TO_STRING[v] : v;
}

/**
 * The hopper matters for coffee only. Snapshots and `recipes` entries omit the
 * default hopper; a DirectKey slot reports it as null, or has no key at all on
 * integrations without `directkey_blends`, where nothing can be compared.
 */
function blendChanged(fav: Favorite, saved: Rec, current: Rec, comp: "c1" | "c2"): boolean {
  const key = `${comp}_blend`;
  if (saved.process !== "coffee") return false;
  if (fav.source.kind === "directkey" && current[key] === undefined) return false;
  return (saved.blend ?? null) !== (current[key] ?? null);
}

export function isChangedAtMachine(fav: Favorite, current: Rec | undefined): boolean {
  const snap = fav.snapshot;
  if (!snap || !current) return false;
  const liveType = current.recipe_type ?? configuredRecipe(current)?.type;
  if (liveType !== undefined && snap.recipe_type !== liveType) return true;
  // Only keys present in the snapshot component are compared; a missing or
  // empty snapshot component never yields a false "changed".
  return (["c1", "c2"] as const).some((comp) => {
    const saved = snap[comp] ?? {};
    return COMPARED.some((k) => saved[k] !== undefined && saved[k] !== liveValue(current, comp, k))
      || blendChanged(fav, saved, current, comp);
  });
}

function contractRecipe(contract: UiContract | null | undefined, recipeType: number | undefined) {
  return recipeType === undefined
    ? undefined : contract?.recipes?.find((r) => r.recipe_id - 200 === recipeType);
}

/** Catalog name of a base recipe: the lookup key for its icon, never translated. */
export function recipeCatalogName(fav: Favorite, contract?: UiContract | null): string | undefined {
  const s = fav.source;
  if (s.kind === "catalog") {
    return contract?.recipes?.find(r => r.recipe_id === s.recipe_id && r.name_key === s.name_key)?.name;
  }
  return fav.source.kind === "recipe"
    ? contractRecipe(contract, fav.source.recipe_type)?.name ?? fav.snapshot?.name : undefined;
}

export function favoriteLabel(
  fav: Favorite,
  current: Record<string, unknown> | undefined,
  profileNames: Record<number, string>,
  directKeyLabel: (category: string, current?: Rec) => string,
  contract?: UiContract | null,
): string {
  if (fav.name) return fav.name;
  const s = fav.source;
  if (s.kind === "catalog") return recipeCatalogName(fav, contract) ?? s.name_key.replace(/_/g, " ");
  if (s.kind === "mycoffee") return fav.current_name || `MyCoffee ${s.slot + 1}`;
  // A live DirectKey slot reads exactly like its tile: the localized configured
  // name, or the category when the slot no longer holds a known drink. The
  // snapshot name would then name the previous drink.
  if (s.kind === "directkey" && current) return directKeyLabel(s.category, current);
  const nameKey = contractRecipe(
    contract, s.kind === "recipe" ? s.recipe_type : fav.snapshot?.recipe_type)?.name_key;
  const translated = nameKey ? serverString(`recipes.name.${nameKey}`) : undefined;
  if (translated) return translated;
  const liveName = current?.name ?? (current ? configuredRecipe(current)?.name : undefined);
  if (typeof liveName === "string" && liveName) return liveName;
  if (fav.snapshot?.name) return fav.snapshot.name;
  if (s.kind === "directkey") {
    return `${profileNames[s.profile] ?? `#${s.profile}`} · ${directKeyLabel(s.category)}`;
  }
  return contractRecipe(contract, s.recipe_type)?.name ?? `#${s.recipe_type}`;
}

/** Caption line above the drink name: own text, hidden (""), or the profile name of a DirectKey favorite. */
export function favoriteCaption(fav: Favorite, profileNames: Record<number, string>): string | null {
  if (fav.caption === "") return null;
  if (fav.caption) return fav.caption;
  return fav.source.kind === "directkey" ? profileNames[fav.source.profile] ?? null : null;
}
