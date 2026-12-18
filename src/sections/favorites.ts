// Favorites tab: tile grid of the cross-profile favorites plus the tab itself.

import { html, nothing, TemplateResult } from "lit";
import type { Favorite } from "../favorites";
import { localize } from "../localize/localize";

export interface FavoritesTabProps {
  active: boolean;
  label: string;
  onSelect: () => void;
}

export interface FavoritesSectionProps {
  favorites: Favorite[];
  /** Display name per favorite id. */
  labels: Record<string, string>;
  /** The machine's live recipe no longer matches the stored snapshot. */
  changed: Record<string, boolean>;
  /** No snapshot stored yet (nothing to brew until it is taken over). */
  missingSnapshot: Record<string, boolean>;
  selectedId: string | null;
  twoCups: boolean;
  sorting: boolean;
  /** Without the tab bar (show_profiles: false) the section names itself. */
  withHeading: boolean;
  onTileClick: (id: string) => void;
  onToggleTwoCups: () => void;
  onAcceptChange: (id: string) => void;
  onToggleSorting: () => void;
  onReorder: (ids: string[]) => void;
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

export function renderFavorites(props: FavoritesSectionProps): TemplateResult | typeof nothing {
  if (props.favorites.length === 0) return nothing;
  return html`
    ${props.withHeading ? html`<div class="section-title">${localize("favorites.title")}</div>` : nothing}
    <div class="dk-grid fav-grid">
      ${props.favorites.map((fav) => {
        const id = fav.id;
        const isSelected = props.selectedId === id;
        const needsSnapshot = props.missingSnapshot[id] === true;
        const isChanged = props.changed[id] === true;
        const label = props.labels[id] ?? id;
        return html`
          <button type="button" class="dk-card fav-card"
            ?data-selected=${isSelected}
            ?data-changed=${isChanged}
            @click=${() => {
              if (needsSnapshot || isChanged) props.onAcceptChange(id);
              else props.onTileClick(id);
            }}>
            ${props.renderIcon(fav, 64, `fav-${id}`)}
            <span class="dk-card-label">
              ${isSelected && !needsSnapshot && !isChanged
                ? localize("directkey.brew_drink", { drink: label })
                : label}
            </span>
            ${needsSnapshot
              ? html`<span class="fav-hint">${localize("favorites.accept_snapshot")}</span>`
              : isChanged
                ? html`<span class="fav-hint">${localize("favorites.changed_hint")}</span>`
                : nothing}
          </button>
        `;
      })}

      <!-- 2x toggle -->
      <button type="button" class="dk-card" ?data-selected=${props.twoCups}
        @click=${() => props.onToggleTwoCups()}>
        <div class="dk-2x">2x</div>
        <span class="dk-card-label">
          ${props.twoCups ? localize("directkey.two_cups_on") : localize("directkey.two_cups")}
        </span>
      </button>
    </div>
  `;
}
