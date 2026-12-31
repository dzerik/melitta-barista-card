// All outbound calls to Home Assistant (services + Sommelier WebSocket API).
// The melitta_barista service/WS message names are an external contract —
// they live only here.

import type { HomeAssistant } from "custom-card-helpers";
import { freestyleHoppers, type ResolvedParameters } from "./contract-wiring";
import { SERVICE_DOMAIN } from "./const";
import type { RecipeChange } from "./machine-recipe";
import { toServicePayload, type RecipeComponents } from "./recipe";
import type { FavoriteSource, FavoritesPayload } from "./favorites";
import type { SommelierFavorite, SommelierHoppers, SommelierQuickRecipe } from "./types";

export function pressButton(hass: HomeAssistant, prefix: string, suffix: string): Promise<unknown> {
  return pressEntityButton(hass, `button.${prefix}_${suffix}`);
}

export function pressEntityButton(hass: HomeAssistant, entityId: string): Promise<unknown> {
  return hass.callService("button", "press", { entity_id: entityId });
}

export function selectOption(
  hass: HomeAssistant, prefix: string, suffix: string, option: string,
): Promise<unknown> {
  return selectEntityOption(hass, `select.${prefix}_${suffix}`, option);
}

/** Set the exact HA option on a resolved select, including a renamed entity. */
export function selectEntityOption(hass: HomeAssistant, entityId: string, option: string): Promise<unknown> {
  return hass.callService("select", "select_option", {entity_id: entityId, option});
}

export function toggleSwitch(
  hass: HomeAssistant, prefix: string, key: string, turnOn: boolean,
): Promise<unknown> {
  return hass.callService("switch", turnOn ? "turn_on" : "turn_off", {
    entity_id: `switch.${prefix}_${key}`,
  });
}

/** Write a number entity (contract-mode settings, UI Contract §9.1.6 rule 4). */
export function setNumber(
  hass: HomeAssistant, prefix: string, suffix: string, value: number,
): Promise<unknown> {
  return hass.callService("number", "set_value", {
    entity_id: `number.${prefix}_${suffix}`, value,
  });
}

/** HA resolves any integration entity to its own config entry. Avoid a guessed sibling button. */
function recipeTarget(hass: HomeAssistant, prefix: string): string {
  const connection = `sensor.${prefix}_connection`;
  return hass.states?.[connection]?.attributes.entry_id ? connection : `button.${prefix}_brew`;
}

export function brewDirectkey(
  hass: HomeAssistant, prefix: string, category: string, twoCups: boolean,
): Promise<unknown> {
  return hass.callService(SERVICE_DOMAIN, "brew_directkey", {
    entity_id: recipeTarget(hass, prefix),
    category,
    two_cups: twoCups,
  });
}

/** Brew the draft with the hopper choices still supported by the current machine. */
export function brewFreestyle(
  hass: HomeAssistant, prefix: string, name: string, rc: RecipeComponents, params?: ResolvedParameters,
): Promise<unknown> {
  const payload = toServicePayload(rc);
  for (const [component, field] of [[rc.c1, "blend1"], [rc.c2, "blend2"]] as const) {
    if (component.blend && params && freestyleHoppers(params, component.process).includes(component.blend)) {
      payload[field] = component.blend;
    }
  }
  return hass.callService(SERVICE_DOMAIN, "brew_freestyle", {
    entity_id: recipeTarget(hass, prefix),
    name,
    ...payload,
  });
}

export function saveDirectkey(
  hass: HomeAssistant, prefix: string,
  category: string, profileId: number, rc: RecipeComponents,
): Promise<unknown> {
  return hass.callService(SERVICE_DOMAIN, "save_directkey", {
    entity_id: recipeTarget(hass, prefix),
    category,
    profile_id: profileId,
    ...toServicePayload(rc),
  });
}

/** Integrations before `save_recipe` can only brew a changed machine recipe. */
export function canSaveRecipe(hass: HomeAssistant): boolean {
  return Boolean(hass.services?.[SERVICE_DOMAIN]?.save_recipe);
}

/** Change single fields of a machine recipe; the machine keeps all others. */
export function saveRecipe(
  hass: HomeAssistant, prefix: string, recipeId: number, changes: RecipeChange[],
): Promise<unknown> {
  return hass.callService(SERVICE_DOMAIN, "save_recipe", {
    entity_id: `button.${prefix}_brew`,
    recipe_id: recipeId,
    ...Object.fromEntries(changes.map(({ field, to }) => [field, to])),
  });
}

/** Restore the factory settings of one machine recipe. */
export function resetRecipe(hass: HomeAssistant, prefix: string, recipeId: number): Promise<unknown> {
  return hass.callService(SERVICE_DOMAIN, "reset_recipe", {
    entity_id: `button.${prefix}_brew`,
    recipe_id: recipeId,
  });
}

// -- Sommelier WebSocket API --

const WS = {
  favoritesList: `${SERVICE_DOMAIN}/sommelier/favorites/list`,
  hoppersGet: `${SERVICE_DOMAIN}/sommelier/hoppers/get`,
  generate: `${SERVICE_DOMAIN}/sommelier/generate`,
  brew: `${SERVICE_DOMAIN}/sommelier/brew`,
  favoritesBrew: `${SERVICE_DOMAIN}/sommelier/favorites/brew`,
} as const;

export async function somListFavorites(hass: HomeAssistant): Promise<SommelierFavorite[]> {
  const res = await hass.callWS<{ favorites: SommelierFavorite[] }>({ type: WS.favoritesList });
  return res.favorites;
}

export function somGetHoppers(hass: HomeAssistant): Promise<SommelierHoppers> {
  return hass.callWS<SommelierHoppers>({ type: WS.hoppersGet });
}

export async function somGenerateSurprise(hass: HomeAssistant): Promise<SommelierQuickRecipe | null> {
  const res = await hass.callWS<{ session: { recipes: SommelierQuickRecipe[] } }>({
    type: WS.generate,
    mode: "surprise_me",
    count: 1,
  });
  return res.session.recipes[0] ?? null;
}

export function somBrew(hass: HomeAssistant, recipeId: string): Promise<unknown> {
  return hass.callWS({ type: WS.brew, recipe_id: recipeId });
}

export function somBrewFavorite(hass: HomeAssistant, favoriteId: string): Promise<unknown> {
  return hass.callWS({ type: WS.favoritesBrew, favorite_id: favoriteId });
}

/** Brew a single machine phase of a recipe or favorite (wizard backend). */
export function somBrewPhase(
  hass: HomeAssistant,
  target: { recipeId?: string; favoriteId?: string },
  phaseIndex: number,
): Promise<unknown> {
  return hass.callWS({
    type: `${SERVICE_DOMAIN}/sommelier/brew_phase`,
    ...(target.recipeId ? { recipe_id: target.recipeId } : {}),
    ...(target.favoriteId ? { favorite_id: target.favoriteId } : {}),
    phase_index: phaseIndex,
  });
}

/**
 * Per-profile DirectKey icon specs from `recipes/list` (UI Contract §2.1 names
 * that command an icon surface).
 *
 * The tile grid itself is driven by the frozen `directkey_recipes` select
 * attribute, which is push-updated but carries no icon — so a slot always drew
 * the generic glyph for its category, identical whatever the slot actually
 * brews. The spec is composition-derived and built on the server, so the card
 * reads it rather than re-deriving the normative geometry (§4.10) locally.
 *
 * Non-admin and entry-scoped. Resolves to an empty map on any failure: a
 * missing spec costs the drawn composition and nothing else.
 */
export async function fetchDirectKeyIcons(
  hass: HomeAssistant, entryId: string,
): Promise<Record<number, Record<string, unknown>>> {
  try {
    const res = await hass.callWS<{
      directkey?: { profile_id: number; recipes?: { category?: string; icon?: unknown }[] }[];
    }>({ type: `${SERVICE_DOMAIN}/recipes/list`, entry_id: entryId });
    const out: Record<number, Record<string, unknown>> = {};
    for (const profile of res?.directkey ?? []) {
      const byCategory: Record<string, unknown> = {};
      for (const row of profile.recipes ?? []) {
        if (typeof row.category === "string" && row.category !== "" && row.icon) {
          byCategory[row.category] = row.icon;
        }
      }
      out[profile.profile_id] = byCategory;
    }
    return out;
  } catch {
    return {};
  }
}

// -- Cross-profile favorites (melitta_barista/favorites/*) -------------------

const FAV = "melitta_barista/favorites";

interface FavoritesConnection {
  subscribeMessage?: (
    cb: (e: FavoritesPayload) => void, msg: object, options?: { resubscribe?: boolean },
  ) => Promise<() => unknown>;
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
}

/** The websocket connection behind `hass`; its identity changes with a new login. */
export const favConnection = (hass: HomeAssistant): FavoritesConnection | undefined =>
  (hass as unknown as { connection?: FavoritesConnection }).connection;

/**
 * Live favorites feed. Rejects with the server error (e.g. `unknown_command`
 * while HA is still starting); without a connection the unsubscribe is a no-op.
 * No automatic resubscribe: the library would retry once without error
 * handling after a reconnect, so the caller resubscribes on `onConnectionReady`.
 * The returned unsubscribe never throws or rejects.
 */
export async function subscribeFavorites(
  hass: HomeAssistant, entryId: string, onPayload: (p: FavoritesPayload) => void,
): Promise<() => void> {
  const conn = favConnection(hass);
  if (!conn?.subscribeMessage) return () => {};
  const unsub = await conn.subscribeMessage(
    onPayload, { type: `${FAV}/subscribe`, entry_id: entryId }, { resubscribe: false },
  );
  return () => {
    try {
      Promise.resolve(unsub()).catch(() => { /* socket already gone */ });
    } catch { /* socket already gone */ }
  };
}

/** Call `onReady` whenever the websocket is back after a reconnect; returns the remover. */
export function onConnectionReady(hass: HomeAssistant, onReady: () => void): () => void {
  const conn = favConnection(hass);
  if (!conn?.addEventListener || !conn.removeEventListener) return () => {};
  const listener = () => onReady();
  conn.addEventListener("ready", listener);
  return () => conn.removeEventListener?.("ready", listener);
}

export function addFavorite(hass: HomeAssistant, entryId: string, source: FavoriteSource): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/add`, entry_id: entryId, source });
}

export function removeFavorite(hass: HomeAssistant, entryId: string, id: string): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/remove`, entry_id: entryId, favorite_id: id });
}

export function reorderFavorites(
  hass: HomeAssistant, entryId: string, ids: string[], revision: string,
): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/reorder`, entry_id: entryId, favorite_ids: ids, revision });
}

export function refreshFavoriteSnapshot(hass: HomeAssistant, entryId: string, id: string): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/refresh_snapshot`, entry_id: entryId, favorite_id: id });
}

export function brewFavorite(
  hass: HomeAssistant, entryId: string, id: string, twoCups: boolean,
): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/brew`, entry_id: entryId, favorite_id: id, two_cups: twoCups });
}

/**
 * Own drink name and caption; null = automatic, caption "" = hidden. The server
 * rejects an outdated `revision` (`stale_revision`).
 */
export function setFavoriteLabel(
  hass: HomeAssistant, entryId: string, id: string, name: string | null, caption: string | null,
  revision: string,
): Promise<unknown> {
  return hass.callWS({ type: `${FAV}/label`, entry_id: entryId, favorite_id: id, name, caption, revision });
}
