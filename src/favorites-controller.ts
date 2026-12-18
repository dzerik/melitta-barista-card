// Favorites state and subscription lifecycle for the card. The card only
// docks to this: it forwards hass/entry id/enabled and renders what is here.

import type { HomeAssistant } from "custom-card-helpers";
import { subscribeFavorites } from "./api";
import {
  favoriteLabel,
  isChangedAtMachine,
  type Favorite,
  type FavoritesPayload,
} from "./favorites";
import type { UiContract } from "./contract";
import type { DirectKeyData } from "./types";
import { localize, localizeOptional } from "./localize/localize";

const NOTICE_MS = 6000;

export class FavoritesController {
  payload: FavoritesPayload | null = null;
  tabActive = false;
  /** The user picked a tab themselves; later lists never move them. */
  tabTouched = false;
  initialSwitchDone = false;
  selectedId: string | null = null;
  sorting = false;
  notice: string | null = null;

  private _gen = 0;
  private _key: string | null = null;
  private _unsub: (() => void) | null = null;
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly _requestUpdate: () => void) {}

  /** Idempotent: call on every update; only an entry/enabled change acts. */
  connect(hass: HomeAssistant | undefined, entryId: string | null | undefined, enabled: boolean): void {
    const key = enabled && hass && entryId ? entryId : null;
    if (key === this._key) return;
    this._teardown();
    this._key = key;
    this._resetState();
    if (key === null || !hass) return;
    const gen = this._gen;
    subscribeFavorites(hass, key, (p) => {
      if (gen === this._gen) this._onPayload(p);
    }).then((unsub) => {
      // The card left (or moved to another entry) while the request was open.
      if (gen !== this._gen) unsub();
      else this._unsub = unsub;
    }).catch(() => { /* no feed: the tab and stars simply stay hidden */ });
  }

  disconnect(): void {
    this._teardown();
    this._key = null;
    this._resetState();
  }

  /** The favorites tab itself was tapped. */
  selectTab(): void {
    this.tabActive = true;
    this.tabTouched = true;
    this._requestUpdate();
  }

  /** A profile tab was tapped (the card switches the profile if needed). */
  leaveTab(): void {
    this.tabActive = false;
    this.tabTouched = true;
    this._requestUpdate();
  }

  select(id: string): void {
    this.selectedId = id;
    this._requestUpdate();
  }

  clearSelection(): void {
    if (this.selectedId === null) return;
    this.selectedId = null;
    this._requestUpdate();
  }

  toggleSorting(): void {
    this.sorting = !this.sorting;
    this._requestUpdate();
  }

  /** Run a write call; a failure becomes a visible notice, never a rejection. */
  write(call: () => Promise<unknown>): void {
    this._setNotice(null);
    (async () => { await call(); })().catch((err) => this._setNotice(this._describe(err)));
  }

  private _describe(err: unknown): string {
    const e = err as { code?: unknown; message?: unknown } | null;
    const code = typeof e?.code === "string" ? e.code : null;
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
    this.payload = p;
    if (p.favorites.length === 0) {
      this.tabActive = false;
      this.selectedId = null;
      this.sorting = false;
    } else {
      if (!this.initialSwitchDone) {
        this.initialSwitchDone = true;
        if (!this.tabTouched) this.tabActive = true;
      }
      if (this.selectedId !== null && !p.favorites.some((f) => f.id === this.selectedId)) {
        this.selectedId = null;
      }
    }
    this._requestUpdate();
  }

  private _teardown(): void {
    this._gen++;
    const unsub = this._unsub;
    this._unsub = null;
    unsub?.();
    if (this._noticeTimer) { clearTimeout(this._noticeTimer); this._noticeTimer = null; }
  }

  private _resetState(): void {
    this.payload = null;
    this.tabActive = false;
    this.tabTouched = false;
    this.initialSwitchDone = false;
    this.selectedId = null;
    this.sorting = false;
    this.notice = null;
  }
}

export interface FavoritesViewContext {
  contract: UiContract | null;
  dk: DirectKeyData | null;
  /** Current profile names by slot (renamed profiles show their new name). */
  profileNames: Record<number, string>;
  localizeCategory: (category: string) => string;
}

export interface FavoritesView {
  labels: Record<string, string>;
  changed: Record<string, boolean>;
  missingSnapshot: Record<string, boolean>;
}

type Rec = Record<string, unknown>;

/** Live DirectKey slot of a favorite; base recipes have no live data on the card. */
export function liveFor(fav: Favorite, dk: DirectKeyData | null): Rec | undefined {
  const s = fav.source;
  if (s.kind !== "directkey") return undefined;
  return dk?.profiles[s.profile]?.[s.category] as unknown as Rec | undefined;
}

export function favoritesView(favorites: Favorite[], ctx: FavoritesViewContext): FavoritesView {
  const view: FavoritesView = { labels: {}, changed: {}, missingSnapshot: {} };
  for (const fav of favorites) {
    const live = liveFor(fav, ctx.dk);
    view.labels[fav.id] = favoriteLabel(fav, live, ctx.profileNames, ctx.localizeCategory, ctx.contract);
    view.changed[fav.id] = isChangedAtMachine(fav, live);
    view.missingSnapshot[fav.id] = fav.snapshot === null;
  }
  return view;
}
