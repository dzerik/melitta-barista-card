// Cross-profile favorites: model helpers. The websocket client lives in api.ts.

import type { UiContract } from "./contract";
import { SHOTS_TO_STRING } from "./recipe";

export const MAX_FAVORITES = 8;

export type DirectKeyCategory =
  | "espresso" | "cafe_creme" | "cappuccino" | "latte_macchiato"
  | "milk_froth" | "milk" | "water";

export type FavoriteSource =
  | { kind: "directkey"; profile: number; category: DirectKeyCategory }
  | { kind: "recipe"; recipe_type: number };

export interface FavoriteSnapshot {
  name: string;
  recipe_type: number;
  c1: Record<string, unknown>;
  c2: Record<string, unknown>;
}

export interface Favorite {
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
  return contract?.capabilities?.supports_favorites === true;
}

export function isUnavailable(fav: Favorite | undefined): boolean {
  return fav?.available === false;
}

export function sourceKey(source: FavoriteSource): string {
  return source.kind === "directkey"
    ? `dk:${source.profile}:${source.category}`
    : `r:${source.recipe_type}`;
}

export function findFavorite(list: Favorite[], source: FavoriteSource): Favorite | undefined {
  const key = sourceKey(source);
  return list.find((f) => sourceKey(f.source) === key);
}

/**
 * recipe_type = recipe_id - 200, with recipe_id taken from contract.recipes
 * (matched by name) — never from the list position, which differs per model.
 */
export function recipeSourceForName(
  name: string, contract: UiContract | null | undefined,
): FavoriteSource | null {
  const r = contract?.recipes?.find((x) => x.name === name);
  return r ? { kind: "recipe", recipe_type: r.recipe_id - 200 } : null;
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

export function isChangedAtMachine(fav: Favorite, current: Rec | undefined): boolean {
  const snap = fav.snapshot;
  if (!snap || !current) return false;
  const liveType = current.recipe_type ?? configuredRecipe(current)?.type;
  if (liveType !== undefined && snap.recipe_type !== liveType) return true;
  // Only keys present in the snapshot component are compared; a missing or
  // empty snapshot component never yields a false "changed".
  return (["c1", "c2"] as const).some((comp) => {
    const saved = snap[comp] ?? {};
    return COMPARED.some((k) => saved[k] !== undefined && saved[k] !== liveValue(current, comp, k));
  });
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
  // A live DirectKey slot with a configured drink reads exactly like its tile
  // (the localized configured name), never the raw English machine name.
  if (s.kind === "directkey" && current && configuredRecipe(current)) {
    return directKeyLabel(s.category, current);
  }
  const liveName = current?.name ?? (current ? configuredRecipe(current)?.name : undefined);
  if (typeof liveName === "string" && liveName) return liveName;
  if (fav.snapshot?.name) return fav.snapshot.name;
  if (s.kind === "directkey") {
    return `${profileNames[s.profile] ?? `#${s.profile}`} · ${directKeyLabel(s.category)}`;
  }
  return contract?.recipes?.find((r) => r.recipe_id - 200 === s.recipe_type)?.name ?? `#${s.recipe_type}`;
}

/** Caption line above the drink name: own text, hidden (""), or the profile name of a DirectKey favorite. */
export function favoriteCaption(fav: Favorite, profileNames: Record<number, string>): string | null {
  if (fav.caption === "") return null;
  if (fav.caption) return fav.caption;
  return fav.source.kind === "directkey" ? profileNames[fav.source.profile] ?? null : null;
}
