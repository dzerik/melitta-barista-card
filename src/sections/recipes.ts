// Recipe selector grid and profile tab bar.

import { html, nothing, TemplateResult } from "lit";
import { CARD_VERSION } from "../const";
import { coffeeIconSvg } from "../icons";
import { localize } from "../localize/localize";
import { renderFavoritesTab, type FavoritesTabProps } from "./favorites";
import { renderFavoriteStar, type StarProps } from "./favorite-star";

export interface RecipesSectionProps {
  options: string[];
  title?: string;
  labelFor?: (id: string) => string;
  disabledFor?: (id: string) => boolean;
  selected: string | null;
  /** A DirectKey grid is shown above (changes the divider style). */
  hasDk: boolean;
  /** A DirectKey tile is currently selected (recipe click always re-selects). */
  dkActive: boolean;
  onSelect: (name: string) => void;
  onBrew: () => void;
  /** Long press on a tile, or its context menu: show what is in the drink. */
  onLongPressStart?: (name: string) => void;
  onLongPressCancel?: () => void;
  onDetails?: (name: string) => void;
  /** Favorites are being edited: the tiles neither select nor brew. */
  locked?: boolean;
  /** Star state per recipe name; null (or absent) renders the tile without a star. */
  favoriteFor?: (name: string) => StarProps | null;
  /**
   * Icon renderer supplied by the card (UI Contract §7.2 C-D): prefers the
   * per-recipe IconSpec from the `recipes` attribute / contract catalog over
   * the legacy English-name lookup. Omitted → legacy coffeeIconSvg.
   */
  renderIcon?: (name: string, size: number, uid: string) => TemplateResult;
}

export function renderRecipes(props: RecipesSectionProps): TemplateResult {
  return html`
    ${props.hasDk ? html`
      <div class="recipes-divider">
        <span class="recipes-divider-line"></span>
        <span class="recipes-divider-text">${localize("recipes.all_recipes")}</span>
        <span class="recipes-divider-line"></span>
      </div>
    ` : html`<div class="section-title">${props.title ?? localize("recipes.title")}</div>`}
    <div class="recipe-grid">
      ${props.options.map((name) => {
        const uid = name;
        const isSelected = name === props.selected && !props.dkActive;
        const tile = html`
          <button type="button" class="recipe-card"
            ?data-selected=${isSelected}
            ?disabled=${props.locked === true || props.disabledFor?.(name) === true}
            @pointerdown=${() => props.onLongPressStart?.(name)}
            @pointerup=${() => props.onLongPressCancel?.()}
            @pointerleave=${() => props.onLongPressCancel?.()}
            @pointercancel=${() => props.onLongPressCancel?.()}
            @contextmenu=${(e: Event) => {
              if (!props.onDetails) return;
              e.preventDefault();
              props.onDetails(name);
            }}
            @click=${() => {
              if (isSelected) {
                props.onBrew();
              } else {
                props.onSelect(name);
              }
            }}>
            ${(props.renderIcon ?? coffeeIconSvg)(name, 64, `r-${uid}`)}
            <span class="recipe-name">${props.labelFor?.(name) ?? name}</span>
          </button>
        `;
        const star = props.favoriteFor?.(name) ?? null;
        return star
          ? html`<div class="fav-tile-wrap">${tile}${renderFavoriteStar(star)}</div>`
          : tile;
      })}
    </div>
  `;
}

export interface ProfileTabsProps {
  options: string[];
  selected: string | null;
  onSelect: (slot: number) => void;
  /**
   * Contract-mode tab model (UI Contract §9.3.6 rule 4, Zone C-L): explicit
   * slot identity, resolved labels, and slot-based active detection. When
   * present it replaces the legacy options/selected label-matching render;
   * absent → exactly the 2.7.0 tab bar.
   */
  tabs?: { slot: number; label: string; active: boolean }[];
  /**
   * Leftmost favorites tab. While it is active every profile tab renders
   * inactive and a tap on any of them (even the current profile) reports back.
   */
  favoritesTab?: FavoritesTabProps;
}

export function renderProfileTabs(props: ProfileTabsProps): TemplateResult {
  const favActive = props.favoritesTab?.active === true;
  if (props.tabs !== undefined) {
    return html`
      <div class="profile-tabs">
        ${props.favoritesTab ? renderFavoritesTab(props.favoritesTab) : nothing}
        ${props.tabs.map((t) => {
          const active = t.active && !favActive;
          return html`
          <button class="profile-tab" ?data-active=${active}
            @click=${() => { if (!active) props.onSelect(t.slot); }}>
            ${t.label}
            ${active ? html`<span class="profile-tab-indicator"></span>` : nothing}
          </button>
        `;
        })}
        <span class="profile-tabs-version">v${CARD_VERSION}</span>
      </div>
    `;
  }
  return html`
    <div class="profile-tabs">
      ${props.favoritesTab ? renderFavoritesTab(props.favoritesTab) : nothing}
      ${props.options.map((o, slot) => {
        const active = o === props.selected && !favActive;
        return html`
        <button class="profile-tab" ?data-active=${active}
          @click=${() => { if (!active) props.onSelect(slot); }}>
          ${o}
          ${active ? html`<span class="profile-tab-indicator"></span>` : nothing}
        </button>
      `;
      })}
      <span class="profile-tabs-version">v${CARD_VERSION}</span>
    </div>
  `;
}
