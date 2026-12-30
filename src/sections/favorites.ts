// Favorites tab: tile grid of the cross-profile favorites plus the tab itself.

import { html, nothing, TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { DK_LABELS } from "../const";
import { renderDrinkIcon } from "../drink-icon";
import type { CupStyle } from "../glass-model";
import { computeIconGeometry, type IconSpec } from "../icons";
import { isUnavailable, type Favorite } from "../favorites";
import { localize } from "../localize/localize";

const ICON_CHANGED = "M12 4V1L8 5l4 4V6a6 6 0 0 1 5.25 8.9l1.46 1.46A8 8 0 0 0 12 4zm0 14a6 6 0 0 1-5.25-8.9L5.29 7.64A8 8 0 0 0 12 20v3l4-4-4-4v3z";
const ICON_ALERT = "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z";
const ICON_CLOSE = "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";

export interface FavoritesTabProps {
  active: boolean;
  label: string;
  onSelect: () => void;
}

export interface FavoritesSectionProps {
  favorites: Favorite[];
  /** Display name per favorite id. */
  labels: Record<string, string>;
  /** Small caption line above the name; null = none. */
  captions: Record<string, string | null>;
  /** The machine's live recipe no longer matches the stored snapshot. */
  changed: Record<string, boolean>;
  /** No snapshot stored yet (nothing to brew until it is taken over). */
  missingSnapshot: Record<string, boolean>;
  selectedId: string | null;
  twoCups: boolean;
  sorting: boolean;
  /** Drag in progress: the dragged favorite and the tile under the pointer. */
  dragId: string | null;
  dropIndex: number | null;
  /** Without the tab bar (show_profiles: false) the section names itself. */
  withHeading: boolean;
  onTileClick: (id: string) => void;
  onToggleTwoCups: () => void;
  /** Long press on a tile, or its context menu: show what is in the drink. */
  onLongPressStart?: (id: string) => void;
  onLongPressCancel?: () => void;
  onDetails?: (id: string) => void;
  onAcceptChange: (id: string) => void;
  /** The tile whose hint text is open; the others show only their badge. */
  openHintId: string | null;
  onToggleHint: (id: string) => void;
  /** Hint of an unavailable favorite: its recipe tile and star are gone. */
  onRemove: (id: string) => void;
  onToggleSorting: () => void;
  /** Pencil in edit mode: open the name/caption dialog. */
  onEdit: (id: string) => void;
  /** Accessible label of a tile's pencil. */
  editLabel: (drink: string) => string;
  onReorder: (ids: string[]) => void;
  onDragStart: (id: string) => void;
  onDragOver: (index: number | null) => void;
  onDragEnd: () => void;
  renderIcon: (fav: Favorite, size: number, uid: string) => TemplateResult;
}

/** The leftmost profile-tab-bar entry. */
export function renderFavoritesTab(tab: FavoritesTabProps): TemplateResult {
  return html`
    <button class="profile-tab" ?data-active=${tab.active}
      @click=${() => tab.onSelect()}>
      ${tab.label}
      ${tab.active ? html`<span class="profile-tab-indicator"></span>` : nothing}
    </button>
  `;
}

/** Move the id at `from` to position `to`; invalid or equal indices leave the list as is. */
export function moveFavorite(ids: string[], from: number, to: number): string[] {
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < ids.length;
  if (from === to || !ok(from) || !ok(to)) return ids.slice();
  const out = ids.slice();
  const [moved] = out.splice(from, 1);
  out.splice(to, 0, moved);
  return out;
}

/** Index of the tile rect containing the point, or null (the »2x« tile is never in `rects`). */
export function dropIndexAt(rects: DOMRect[], x: number, y: number): number | null {
  const i = rects.findIndex((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  return i < 0 ? null : i;
}

interface PointerLike {
  pointerId: number;
  clientX: number;
  clientY: number;
  currentTarget: unknown;
  isPrimary?: boolean;
  pointerType?: string;
  button?: number;
  preventDefault?: () => void;
}

/** A second finger never drives the drag. */
const secondary = (e: PointerLike) => e.isPrimary === false;

/** Drop target under the pointer, from the favorite tiles' bounding rects only (no elementFromPoint: shadow DOM). */
function targetUnder(e: PointerLike): number | null {
  const grid = (e.currentTarget as Element).closest(".fav-grid");
  if (!grid) return null;
  const rects = Array.from(grid.querySelectorAll(".fav-card")).map((el) => el.getBoundingClientRect());
  return dropIndexAt(rects, e.clientX, e.clientY);
}

function dragHandlers(props: FavoritesSectionProps, id: string, index: number) {
  const end = (e: PointerLike, drop: boolean) => {
    if (props.dragId !== id || secondary(e)) return;
    const to = drop ? targetUnder(e) : null;
    try { (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); } catch { /* already released */ }
    if (to !== null && to !== index) {
      props.onReorder(moveFavorite(props.favorites.map((f) => f.id), index, to));
    }
    props.onDragEnd();
  };
  return {
    down: (e: PointerLike) => {
      // Only the primary pointer, and for a mouse only the main button.
      if (secondary(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.preventDefault) e.preventDefault();
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      props.onDragStart(id);
    },
    move: (e: PointerLike) => {
      if (props.dragId !== id || secondary(e)) return;
      props.onDragOver(targetUnder(e));
    },
    up: (e: PointerLike) => end(e, true),
    cancel: (e: PointerLike) => end(e, false),
  };
}

/** Pencil of edit mode: its own button beside the tile, never inside it. */
export function renderFavoriteEditButton(p: { label: string; onEdit: () => void }): TemplateResult {
  const stop = (e: Event) => e.stopPropagation();
  return html`
    <button type="button" class="fav-edit-btn" aria-label=${p.label} title=${p.label}
      @click=${(e: Event) => { stop(e); p.onEdit(); }}
      @pointerdown=${stop}
      @pointerup=${stop}>
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
      </svg>
    </button>
  `;
}

export function renderFavorites(props: FavoritesSectionProps): TemplateResult | typeof nothing {
  if (props.favorites.length === 0) return nothing;
  return html`
    ${props.withHeading ? html`<div class="section-title">${localize("favorites.title")}</div>` : nothing}
    <div class="dk-grid fav-grid" ?data-sorting=${props.sorting}>
      ${/* Keyed: a button stays bound to its favorite when the order changes during a tap. */
      repeat(props.favorites, (fav) => fav.id, (fav, index) => {
        const id = fav.id;
        const isSelected = props.selectedId === id;
        const unavailable = isUnavailable(fav);
        const needsSnapshot = !unavailable && props.missingSnapshot[id] === true;
        const isChanged = !unavailable && props.changed[id] === true;
        const label = props.labels[id] ?? id;
        const caption = props.captions?.[id] ?? null;
        const drag = props.sorting ? dragHandlers(props, id, index) : null;
        const showHint = unavailable || (!needsSnapshot && isChanged);
        const hint = localize(unavailable ? "favorites.unavailable_hint" : "favorites.changed_hint");
        const hintOpen = showHint && !props.sorting && props.openHintId === id;
        const tile = html`
          <button type="button" class="dk-card fav-card"
            ?disabled=${hintOpen}
            aria-hidden=${hintOpen ? "true" : nothing}
            ?data-selected=${isSelected}
            ?data-changed=${isChanged}
            ?data-unavailable=${unavailable}
            aria-disabled=${unavailable && !props.sorting ? "true" : nothing}
            ?data-dragging=${props.dragId === id}
            ?data-drop-target=${props.dragId !== null && props.dragId !== id && props.dropIndex === index}
            @pointerdown=${drag ? drag.down : () => { if (!hintOpen && !unavailable) props.onLongPressStart?.(id); }}
            @pointermove=${drag ? drag.move : nothing}
            @pointerup=${drag ? drag.up : () => props.onLongPressCancel?.()}
            @pointerleave=${drag ? nothing : () => props.onLongPressCancel?.()}
            @contextmenu=${(e: Event) => {
              if (props.sorting || hintOpen || unavailable || !props.onDetails) return;
              e.preventDefault();
              props.onDetails(id);
            }}
            @pointercancel=${drag ? drag.cancel : () => props.onLongPressCancel?.()}
            @click=${() => {
              if (props.sorting || hintOpen || unavailable) return;
              if (needsSnapshot) props.onAcceptChange(id);
              else props.onTileClick(id);
            }}>
            ${props.renderIcon(fav, 64, `fav-${id}`)}
            <span class="dk-card-label fav-label">
              ${caption ? html`<span class="fav-caption">${caption}</span>` : nothing}
              <span class="fav-name">
                ${isSelected && !needsSnapshot
                  ? localize("directkey.brew_drink", { drink: label })
                  : label}
              </span>
            </span>
            ${needsSnapshot
              ? html`<span class="fav-hint">${localize("favorites.accept_snapshot")}</span>`
              : nothing}
          </button>
        `;
        const pencil = props.sorting
          ? renderFavoriteEditButton({ label: props.editLabel(label), onEdit: () => props.onEdit(id) })
          : nothing;
        if (!showHint && !props.sorting) return tile;
        // Badge, hint and pencil are their own buttons beside the tile (no
        // button in a button). The badge opens the hint, which covers the
        // tile, so its text never meets the label. The hint applies the
        // change (or removes a favorite whose source is gone), the pencil
        // opens the dialog, the tile itself still brews or drags.
        return html`
          <div class="fav-tile-wrap" ?data-hint-open=${hintOpen}
            @keydown=${(event: KeyboardEvent) => {
              if (!hintOpen || event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(".fav-badge")?.focus();
              props.onToggleHint(id);
            }}>
            ${tile}
            ${pencil}
            ${showHint ? html`<button type="button" class="fav-badge"
              aria-label=${`${label}: ${hint}`} title=${hint}
              aria-expanded=${hintOpen ? "true" : "false"}
              ?disabled=${props.sorting}
              @click=${() => { if (!props.sorting) props.onToggleHint(id); }}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path fill="currentColor" d=${hintOpen ? ICON_CLOSE : unavailable ? ICON_ALERT : ICON_CHANGED}/>
              </svg>
            </button>` : nothing}
            ${hintOpen ? html`<button type="button" class="fav-hint fav-hint-btn"
              @click=${() => { if (unavailable) props.onRemove(id); else props.onAcceptChange(id); }}>
              ${hint}
            </button>` : nothing}
          </div>
        `;
      })}

      ${props.favorites.some(f => f.source.kind === "recipe" || f.source.kind === "directkey") ? html`
      <button type="button" class="dk-card" ?data-selected=${props.twoCups}
        ?disabled=${props.sorting}
        @click=${() => { if (!props.sorting) props.onToggleTwoCups(); }}>
        <div class="dk-2x">2x</div>
        <span class="dk-card-label">
          ${props.twoCups ? localize("directkey.two_cups_on") : localize("directkey.two_cups")}
        </span>
      </button>` : nothing}
    </div>
    <div class="fav-bar">
      ${props.sorting ? html`<span class="fav-sort-hint">${localize("favorites.sort_hint")}</span>` : nothing}
      <button type="button" class="fav-sort-btn" ?data-active=${props.sorting}
        aria-pressed=${props.sorting ? "true" : "false"}
        aria-label=${props.sorting ? localize("favorites.sort_done") : localize("favorites.sort")}
        title=${props.sorting ? localize("favorites.sort_done") : localize("favorites.sort")}
        @click=${() => props.onToggleSorting()}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path fill="currentColor" d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"/>
        </svg>
      </button>
    </div>
  `;
}

export interface FavoriteIconDeps {
  /** Composition icon specs per profile and category (from recipes/list). */
  dkIcons: Record<number, Record<string, unknown>> | null;
  cupStyle?: CupStyle;
  recipeIcon: (name: string, size: number, uid: string) => TemplateResult;
}

/** Same preference order as a DirectKey tile: composition spec, then category glyph. */
export function renderFavoriteIcon(
  fav: Favorite, label: string, size: number, uid: string, deps: FavoriteIconDeps,
): TemplateResult {
  const s = fav.source;
  if (s.kind !== "directkey") return deps.recipeIcon(label, size, uid);
  const spec = deps.dkIcons?.[s.profile]?.[s.category];
  if (spec && typeof spec === "object" && computeIconGeometry(spec as IconSpec, 48) !== null) {
    return renderDrinkIcon(spec as IconSpec, size, uid, deps.cupStyle);
  }
  return renderDrinkIcon(undefined, size, uid, deps.cupStyle,
    DK_LABELS[s.category as keyof typeof DK_LABELS] ?? s.category);
}
