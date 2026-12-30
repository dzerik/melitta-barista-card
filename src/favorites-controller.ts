// Favorites state and subscription lifecycle for the card. The card only
// docks to this: it forwards hass/entry id/enabled and renders what is here.

import type { HomeAssistant } from "custom-card-helpers";
import * as api from "./api";
import { BrewGuard } from "./brew-guard";
import {
  MAX_FAVORITES,
  favoriteCaption,
  favoriteLabel,
  findFavorite,
  isChangedAtMachine,
  isUnavailable,
  type Favorite,
  type FavoriteSource,
  type FavoritesPayload,
} from "./favorites";
import type { UiContract } from "./contract";
import type { DirectKeyData } from "./types";
import type { StarProps } from "./sections/favorite-star";
import type { FavoritesSectionProps, FavoritesTabProps } from "./sections/favorites";
import { localize, localizeOptional } from "./localize/localize";

const NOTICE_MS = 6000;
/** Waits between failed subscribe attempts; the last one repeats. */
const RETRY_MS = [2000, 5000, 15000, 30000, 60000];
/** Subscribe errors that waiting does not fix. */
const FINAL_ERRORS: unknown[] = ["unsupported", "unauthorized"];
/** Error codes that share the message of another one. */
const ERROR_ALIAS: Record<string, string> = {
  stale_revision: "invalid_order", // both: someone else changed the list first
  client_not_ready: "no_device",
  entry_not_found: "no_device",
};

export interface EditDraft {
  id: string;
  name: string;
  caption: string;
  /** The caption line is switched off (stored as ""). */
  hidden: boolean;
  /** List revision the draft is based on; see `_onPayload`. */
  revision: string;
}

export class FavoritesController {
  payload: FavoritesPayload | null = null;
  tabActive = false;
  /** The user picked a tab themselves; later lists never move them. */
  tabTouched = false;
  initialSwitchDone = false;
  selectedId: string | null = null;
  /** The tile whose hint (changed, no longer available) is open. */
  openHintId: string | null = null;
  sorting = false;
  /** Drag in progress (sort mode): the dragged favorite and the tile under the pointer. */
  dragId: string | null = null;
  dropIndex: number | null = null;
  notice: string | null = null;
  /** Open name/caption dialog, or null. */
  editDraft: EditDraft | null = null;

  private _gen = 0;
  private _hass: HomeAssistant | undefined;
  private _key: string | null = null;
  /** User and connection of the feed; another login must not see the old list. */
  private _userId: string | undefined;
  private _conn: unknown;
  /** List revision a drag started with. */
  private _dragRevision: string | null = null;
  private _unsub: (() => void) | null = null;
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Bumped per subscribe attempt; only the newest one may deliver. */
  private _attempt = 0;
  private _retries = 0;
  private _retryTimer: ReturnType<typeof setTimeout> | null = null;
  private _offReady: (() => void) | null = null;

  /** `_onSelect`: a favorite was selected, so the card drops its other selection. */
  constructor(
    private readonly _requestUpdate: () => void,
    private readonly _onSelect: () => void = () => {},
    private readonly _guard = new BrewGuard(),
  ) {}

  /** Idempotent: call on every update; only an entry, user, connection or enabled change acts. */
  connect(hass: HomeAssistant | undefined, entryId: string | null | undefined, enabled: boolean): void {
    this._hass = hass;
    const key = enabled && hass && entryId ? entryId : null;
    const userId = hass?.user?.id;
    const conn = hass ? api.favConnection(hass) : undefined;
    if (key === this._key && (key === null || (userId === this._userId && conn === this._conn))) return;
    this._teardown();
    this._key = key;
    this._userId = userId;
    this._conn = conn;
    this._resetState();
    if (key === null || !hass) return;
    const gen = this._gen;
    this._offReady = api.onConnectionReady(hass, () => this._onReconnect(gen));
    this._subscribe(gen);
  }

  /**
   * One subscribe attempt. A failure (e.g. HA still starting) retries with
   * backoff while entry and enabled stay the same; until then the tab and
   * stars stay hidden. `FINAL_ERRORS` are not retried and drop the list of an
   * earlier feed, e.g. when access was revoked during a reconnect.
   */
  private _subscribe(gen: number): void {
    const hass = this._hass;
    const key = this._key;
    if (gen !== this._gen || !hass || key === null) return;
    this._clearRetry();
    const attempt = ++this._attempt;
    const live = () => gen === this._gen && attempt === this._attempt;
    api.subscribeFavorites(hass, key, (p) => {
      if (live()) this._onPayload(p);
    }).then((unsub) => {
      // The card left, moved to another entry or resubscribed meanwhile.
      if (!live()) { unsub(); return; }
      this._retries = 0;
      this._unsub = unsub;
    }, (err: unknown) => {
      if (!live()) return;
      if (FINAL_ERRORS.includes((err as { code?: unknown } | null)?.code)) {
        this._resetState();
        this._requestUpdate();
        return;
      }
      const delay = RETRY_MS[Math.min(this._retries, RETRY_MS.length - 1)];
      this._retries++;
      this._retryTimer = setTimeout(() => {
        this._retryTimer = null;
        this._subscribe(gen);
      }, delay);
    });
  }

  /** The websocket is back (e.g. after an HA restart); the old feed died with the old socket. */
  private _onReconnect(gen: number): void {
    if (gen !== this._gen) return;
    // Never call the old unsubscribe: its command id belongs to the closed
    // socket and may name another subscription on the new one.
    this._unsub = null;
    this._retries = 0;
    this._subscribe(gen);
  }

  private _clearRetry(): void {
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
  }

  disconnect(): void {
    this._teardown();
    this._key = null;
    this._resetState();
  }

  get favorites(): Favorite[] {
    return this.payload?.favorites ?? [];
  }

  /** The tab lives inside the profile bar: no bar (show_profiles: false) means no tab. */
  tabShown(showProfiles: boolean, profileTabCount: number): boolean {
    return showProfiles && this.favorites.length > 0 && profileTabCount >= 1;
  }

  /** Props of the leftmost tab, or undefined while there is none. */
  tabProps(showProfiles: boolean, profileTabCount: number): FavoritesTabProps | undefined {
    if (!this.tabShown(showProfiles, profileTabCount)) return undefined;
    return { active: this.tabActive, label: localize("favorites.title"), onSelect: () => this.selectTab() };
  }

  /** Props of the tile grid; the card contributes only what it owns. */
  sectionProps(
    view: FavoritesView,
    ui: Pick<FavoritesSectionProps, "twoCups" | "withHeading" | "onToggleTwoCups" | "renderIcon">,
  ): FavoritesSectionProps {
    // A live update can remove the badge while its hint is open.
    const id = this.openHintId;
    if (id !== null) {
      const current = this.favorites.find(f => f.id === id);
      if (!current || (!isUnavailable(current) && (!view.changed[id] || view.missingSnapshot[id]))) {
        this.openHintId = null;
      }
    }
    return {
      favorites: this.favorites, ...view, ...ui,
      selectedId: this.selectedId,
      sorting: this.sorting,
      dragId: this.dragId,
      dropIndex: this.dropIndex,
      onTileClick: (id) => this.tap(id, ui.twoCups),
      openHintId: this.openHintId,
      onToggleHint: (id) => this.toggleHint(id),
      onAcceptChange: (id) => this.accept(id),
      onRemove: (id) => this.remove(id),
      onToggleSorting: () => this.toggleSorting(),
      onEdit: (id) => this.openEdit(id),
      editLabel: (drink) => localize("favorites.edit_tile", { drink }),
      onReorder: (ids) => this.reorder(ids),
      onDragStart: (id) => this.dragStart(id),
      onDragOver: (index) => this.dragOver(index),
      onDragEnd: () => this.dragEnd(),
    };
  }

  /** Star state for a tile; null while no feed exists or the tile has no source. */
  starProps(source: FavoriteSource | null, drink: string): StarProps | null {
    const payload = this.payload;
    if (!payload || !source) return null;
    const existing = findFavorite(payload.favorites, source);
    const max = payload.max ?? MAX_FAVORITES;
    const full = payload.favorites.length >= max;
    return {
      active: existing !== undefined,
      disabled: existing === undefined && full,
      label: existing
        ? localize("favorites.remove_star", { drink })
        : full ? localize("favorites.full_star", { max }) : localize("favorites.add_star", { drink }),
      onToggle: () => this._call((hass, entryId) => existing
        ? api.removeFavorite(hass, entryId, existing.id)
        : api.addFavorite(hass, entryId, source)),
    };
  }

  /** First tap selects the favorite, the second brews it. */
  tap(id: string, twoCups: boolean): void {
    if (this.sorting || this.openHintId === id) return;
    const favorite = this.favorites.find((f) => f.id === id);
    if (!favorite || isUnavailable(favorite)) return;
    if (this.selectedId !== id) { this.select(id); return; }
    if (this._guard.busy) return;
    this._call((hass, entryId) =>
      this._guard.run(() => api.brewFavorite(hass, entryId, id, twoCups)));
  }

  toggleHint(id: string): void {
    if (this.sorting || !this.favorites.some(f => f.id === id)) return;
    this.selectedId = null;
    this.openHintId = this.openHintId === id ? null : id;
    this._requestUpdate();
  }

  private _closeHint(): void {
    if (this.openHintId === null) return;
    this.openHintId = null;
    this._requestUpdate();
  }

  accept(id: string): void {
    this._closeHint();
    this._call((hass, entryId) => api.refreshFavoriteSnapshot(hass, entryId, id));
  }

  remove(id: string): void {
    this._closeHint();
    this._call((hass, entryId) => api.removeFavorite(hass, entryId, id));
  }

  /** Drop of the running drag; `ids` and the revision both stem from its start. */
  reorder(ids: string[]): void {
    const revision = this._dragRevision;
    if (this.dragId === null || revision === null) return;
    this._call((hass, entryId) => api.reorderFavorites(hass, entryId, ids, revision));
  }

  private _call(fn: (hass: HomeAssistant, entryId: string) => Promise<unknown>): void {
    const hass = this._hass;
    const entryId = this._key;
    if (hass && entryId) this.write(() => fn(hass, entryId));
  }

  /** The favorites tab itself was tapped. */
  selectTab(): void {
    this._onSelect();
    this.tabActive = true;
    this.tabTouched = true;
    this._requestUpdate();
  }

  /** A profile tab was tapped (the card switches the profile if needed); ends edit mode. */
  leaveTab(): void {
    this.selectedId = null;
    this._endSorting();
    this.tabActive = false;
    this.tabTouched = true;
    this._requestUpdate();
  }

  select(id: string): void {
    this.selectedId = id;
    this.openHintId = null;
    this._onSelect();
    this._requestUpdate();
  }

  clearSelection(): void {
    this._closeHint();
    if (this.selectedId === null) return;
    this.selectedId = null;
    this._requestUpdate();
  }

  openEdit(id: string): void {
    const fav = this.favorites.find((f) => f.id === id);
    if (!fav) return;
    this.editDraft = {
      id, name: fav.name ?? "", caption: fav.caption ?? "", hidden: fav.caption === "",
      revision: this.payload?.revision ?? "",
    };
    this._requestUpdate();
  }

  setDraft(patch: Partial<Omit<EditDraft, "id" | "revision">>): void {
    if (!this.editDraft) return;
    this.editDraft = { ...this.editDraft, ...patch };
    this._requestUpdate();
  }

  closeEdit(): void {
    if (!this.editDraft) return;
    this.editDraft = null;
    this._requestUpdate();
  }

  /** Empty means automatic (null); a hidden caption is stored as "". */
  saveEdit(): void {
    const d = this.editDraft;
    if (!d) return;
    this.editDraft = null;
    const name = d.name.trim() || null;
    const caption = d.hidden ? "" : d.caption.trim() || null;
    this._call((hass, entryId) => api.setFavoriteLabel(hass, entryId, d.id, name, caption, d.revision));
    this._requestUpdate();
  }

  toggleSorting(): void {
    const sorting = !this.sorting;
    this._endSorting();
    this.sorting = sorting;
    this._requestUpdate();
  }

  private _endSorting(): void {
    this.openHintId = null;
    this.sorting = false;
    this.editDraft = null;
    this._clearDrag();
  }

  private _clearDrag(): void {
    this.dragId = null;
    this.dropIndex = null;
    this._dragRevision = null;
  }

  dragStart(id: string): void {
    this.dragId = id;
    this.dropIndex = null;
    this._dragRevision = this.payload?.revision ?? null;
    this._requestUpdate();
  }

  dragOver(index: number | null): void {
    if (this.dragId === null || index === this.dropIndex) return;
    this.dropIndex = index;
    this._requestUpdate();
  }

  /** Drop, pointercancel and leaving the mode all end here. */
  dragEnd(): void {
    if (this.dragId === null && this.dropIndex === null) return;
    this._clearDrag();
    this._requestUpdate();
  }

  /**
   * Run a write call; a failure becomes a visible notice, never a rejection.
   * A failure that arrives after the entry, user or connection changed is dropped.
   */
  write(call: () => Promise<unknown>): void {
    this._setNotice(null);
    const gen = this._gen;
    (async () => { await call(); })().catch((err) => {
      if (gen === this._gen) this._setNotice(this._describe(err));
    });
  }

  private _describe(err: unknown): string {
    const e = err as { code?: unknown; message?: unknown } | null;
    const raw = typeof e?.code === "string" ? e.code : null;
    const code = raw === null ? null : ERROR_ALIAS[raw] ?? raw;
    const known = code ? localizeOptional(`favorites.error.${code}`) : undefined;
    if (known) return known;
    const message = typeof e?.message === "string" && e.message ? e.message : String(code ?? "");
    return localize("favorites.error.generic", { message });
  }

  private _setNotice(text: string | null): void {
    if (this._noticeTimer) { clearTimeout(this._noticeTimer); this._noticeTimer = null; }
    this.notice = text;
    if (text !== null) {
      this._noticeTimer = setTimeout(() => {
        this._noticeTimer = null;
        this.notice = null;
        this._requestUpdate();
      }, NOTICE_MS);
    }
    this._requestUpdate();
  }

  private _onPayload(p: FavoritesPayload): void {
    this._followRevision(p);
    // The dragged order is outdated: dropping it would undo the other change.
    const dragLost = this.dragId !== null && p.revision !== this._dragRevision;
    if (dragLost) this._clearDrag();
    // Never turn an open "accept change" button into "remove" under a user's finger.
    if (this.openHintId !== null) {
      const current = this.favorites.find(f => f.id === this.openHintId);
      const next = p.favorites.find(f => f.id === this.openHintId);
      if (!current || !next || isUnavailable(current) !== isUnavailable(next)) this.openHintId = null;
    }
    this.payload = p;
    // Only the very first list may move the user; later ones (e.g. from
    // another device) never do, even if the first one was empty.
    const first = !this.initialSwitchDone;
    this.initialSwitchDone = true;
    if (p.favorites.length === 0) {
      this.tabActive = false;
      this.selectedId = null;
      this._endSorting();
    } else {
      if (dragLost) this._setNotice(localize("favorites.error.invalid_order"));
      if (this.editDraft && !p.favorites.some((f) => f.id === this.editDraft!.id)) this.editDraft = null;
      if (first && !this.tabTouched) this.tabActive = true;
      const selected = p.favorites.find((f) => f.id === this.selectedId);
      if (this.selectedId !== null && (!selected || isUnavailable(selected))) {
        this.selectedId = null;
      }
    }
    this._requestUpdate();
  }

  /**
   * An open dialog keeps up with changes elsewhere in the list. If the edited
   * favorite itself was renamed, the draft keeps its old revision, so saving
   * is rejected instead of overwriting the other edit.
   */
  private _followRevision(p: FavoritesPayload): void {
    const d = this.editDraft;
    if (!d || d.revision !== this.payload?.revision) return;
    const before = this.favorites.find((f) => f.id === d.id);
    const now = p.favorites.find((f) => f.id === d.id);
    if (before && now && before.name === now.name && before.caption === now.caption) {
      this.editDraft = { ...d, revision: p.revision };
    }
  }

  private _teardown(): void {
    this._gen++;
    const unsub = this._unsub;
    this._unsub = null;
    unsub?.();
    this._offReady?.();
    this._offReady = null;
    this._clearRetry();
    this._retries = 0;
    if (this._noticeTimer) { clearTimeout(this._noticeTimer); this._noticeTimer = null; }
  }

  private _resetState(): void {
    this.payload = null;
    this.tabActive = false;
    this.tabTouched = false;
    this.initialSwitchDone = false;
    this.selectedId = null;
    this._endSorting();
    this.notice = null;
  }
}

export interface FavoritesViewContext {
  contract: UiContract | null;
  dk: DirectKeyData | null;
  /** The `recipes` attribute of the recipe select (object keyed by recipe name). */
  recipes?: unknown;
  /** Current profile names by slot (renamed profiles show their new name). */
  profileNames: Record<number, string>;
  /** DirectKey tile label; with the live slot, its localized configured name. */
  directKeyLabel: (category: string, live?: Record<string, unknown>) => string;
}

export interface FavoritesView {
  labels: Record<string, string>;
  /** Caption line per favorite id; null = no line. */
  captions: Record<string, string | null>;
  /** The values without own name/caption (placeholders in the edit dialog). */
  autoLabels: Record<string, string>;
  autoCaptions: Record<string, string | null>;
  changed: Record<string, boolean>;
  missingSnapshot: Record<string, boolean>;
}

type Rec = Record<string, unknown>;

/**
 * Live data of a favorite's source: the DirectKey slot, or the base recipe's
 * entry in the select's `recipes` attribute (same names as contract.recipes).
 */
export function liveFor(
  fav: Favorite, dk: DirectKeyData | null, recipes?: unknown, contract?: UiContract | null,
): Rec | undefined {
  const s = fav.source;
  if (s.kind === "directkey") return dk?.profiles[s.profile]?.[s.category] as unknown as Rec | undefined;
  if (s.kind !== "recipe") return undefined;
  if (typeof recipes !== "object" || recipes === null || Array.isArray(recipes)) return undefined;
  const slot = 200 + s.recipe_type;
  const current = Object.values(recipes).find(item => item?.recipe_id === slot);
  if (current) return current;
  const name = contract?.recipes?.find(r => r.recipe_id === slot)?.name;
  const legacy = name ? (recipes as Rec)[name] : undefined;
  return typeof legacy === "object" && legacy !== null && !("recipe_id" in legacy)
    ? legacy as Rec : undefined;
}

/** Tab count and current names by slot, from the resolved tabs (null = legacy options only). */
export function profileModel(
  tabs: { slot: number; label: string }[] | null, options: string[],
): { count: number; names: Record<number, string> } {
  const names: Record<number, string> = {};
  options.forEach((option, slot) => { names[slot] = option; });
  for (const tab of tabs ?? []) names[tab.slot] = tab.label;
  return { count: tabs ? tabs.length : options.length, names };
}

export function favoritesView(favorites: Favorite[], ctx: FavoritesViewContext): FavoritesView {
  const view: FavoritesView = {
    labels: {}, captions: {}, autoLabels: {}, autoCaptions: {}, changed: {}, missingSnapshot: {},
  };
  for (const fav of favorites) {
    const live = liveFor(fav, ctx.dk, ctx.recipes, ctx.contract);
    view.labels[fav.id] = favoriteLabel(fav, live, ctx.profileNames, ctx.directKeyLabel, ctx.contract);
    view.captions[fav.id] = favoriteCaption(fav, ctx.profileNames);
    const plain = { ...fav, name: undefined, caption: undefined };
    view.autoLabels[fav.id] = favoriteLabel(plain, live, ctx.profileNames, ctx.directKeyLabel, ctx.contract);
    view.autoCaptions[fav.id] = favoriteCaption(plain, ctx.profileNames);
    view.changed[fav.id] = isChangedAtMachine(fav, live);
    view.missingSnapshot[fav.id] = fav.snapshot === null &&
      (fav.source.kind === "directkey" || fav.source.kind === "recipe");
  }
  return view;
}
