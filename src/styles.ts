import { css } from "lit";

export const cardStyles = css`
  dl.retained { margin: 0; padding: 0 16px; max-height: 22rem; overflow: auto; }
  .retained > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px;
    padding: 6px 0; border-top: 1px solid var(--divider-color); }
  .retained dt, .retained dd { margin: 0; overflow-wrap: anywhere; }
  .retained dd { text-align: end; }
  .retained time { display: block; font-size: .8em; color: var(--secondary-text-color); }
  :host {
    --mbc-bg: var(--ha-card-background, var(--card-background-color, #1a1a1a));
    --mbc-text: var(--primary-text-color, #e5e5e5);
    --mbc-text2: var(--secondary-text-color, #a3a3a3);
    --mbc-border: rgba(255, 255, 255, 0.06);
    --mbc-surface: rgba(255, 255, 255, 0.03);
    --mbc-surface-hover: rgba(255, 255, 255, 0.06);
    --mbc-accent: var(--primary-color, #03a9f4);
    --mbc-error: var(--error-color, #f44336);
    --mbc-success: var(--state-active-color, #4caf50);
    --mbc-warning: var(--warning-color, #ff9800);
    --mbc-radius: 12px;
    --mbc-tile-border: color-mix(in srgb, var(--mbc-text) 16%, transparent);
    --mbc-tile-surface: color-mix(in srgb, var(--mbc-text) 4%, var(--mbc-bg));
    --mbc-tile-hover: color-mix(in srgb, var(--mbc-text) 8%, var(--mbc-bg));
    --mbc-tile-selected: color-mix(in srgb, var(--mbc-text) 12%, var(--mbc-bg));
    --mbc-glass-edge: color-mix(in srgb, var(--mbc-text) 72%, transparent);
    --mbc-glass-rim: color-mix(in srgb, var(--mbc-text) 72%, transparent);
    --mbc-glass-shadow: rgba(0, 0, 0, .45);
  }
  /* Everything textual is sized in em, so one font-size on the card scales the
     whole body; --mbc-scale (set from the scale config option) additionally
     drives the px-sized bits — icons, icon buttons and tile grid minimums.
     At scale 1 the font-size resolves to 1em, i.e. exactly what the theme gives. */
  ha-card {
    overflow: hidden;
    background: var(--mbc-bg);
    font-size: calc(var(--mbc-scale, 1) * 1em);
  }

  /* Form controls do not inherit type from their container: the UA stylesheet
     pins buttons and inputs to its own font (13.33px in Chrome), so every label
     inside a tile or button ignored both the theme size and --mbc-scale. */
  button,
  input,
  select,
  textarea {
    font-family: inherit;
    font-size: inherit;
  }

  /* -- No device / Offline -- */
  .no-device {
    padding: 40px 20px;
    text-align: center;
    color: var(--mbc-text2);
  }
  .no-device ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 48px); opacity: 0.3; }
  .no-device p { margin: 8px 0 0; }
  .no-device .hint { font-size: 0.8em; opacity: 0.6; }

  .machine-controls { border: 0; min-inline-size: 0; padding: 0; margin: 0; }
  ha-card[data-offline] .stats-section { filter: grayscale(1); }
  .machine-controls[inert] { filter: grayscale(1); opacity: .85; }
  .machine-controls[inert] *, .machine-controls[inert] *::after { animation-play-state: paused !important; }
  .offline-section {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    color: var(--mbc-text2);
    font-size: 0.85em;
  }
  .offline-section ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 20px); }

  /* -- Header -- */
  .card-header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px 0;
  }
  .machine-name {
    flex: 1 1 160px;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.7em;
    font-weight: 500;
    color: var(--mbc-text2);
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .connection-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
    transition: background 0.3s;
  }
  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    max-width: 100%;
  }
  .brand-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 0.6em;
    font-weight: 700;
    letter-spacing: 0.14em;
    line-height: 1.7;
    text-transform: uppercase;
    user-select: none;
    flex: 0 1 auto;
    min-width: 0;
    white-space: nowrap;
  }
  .brand-badge-logo {
    display: block;
    height: 1.4em;
    width: auto;
    max-width: 100%;
    object-fit: contain;
  }

  .section-title {
    font-size: 0.65em;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.15em;
    color: var(--mbc-text2);
    padding: 12px 16px 6px;
    opacity: 0.7;
  }

  /* -- Status -- */
  .status-section { padding: 8px 16px 12px; }
  .state-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .state-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 0.8em;
    font-weight: 500;
    letter-spacing: 0.03em;
  }

  @keyframes progress-shimmer {
    0% { opacity: 0; transform: translateX(-40px); }
    50% { opacity: 1; }
    100% { opacity: 0; transform: translateX(40px); }
  }

  /* -- Action alert -- */
  .action-alert {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    margin: 0 12px 8px;
    border-radius: var(--mbc-radius);
    background: color-mix(in srgb, var(--mbc-error) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--mbc-error) 20%, transparent);
    color: var(--mbc-error);
    font-size: 0.82em;
    font-weight: 500;
  }
  .action-alert ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 18px); flex-shrink: 0; }
  button.action-alert {
    width: calc(100% - 24px);
    box-sizing: border-box;
    color: var(--mbc-text);
    overflow-wrap: anywhere;
    font: inherit;
    font-size: 0.82em;
    font-weight: 500;
    text-align: left;
    appearance: none;
    -webkit-appearance: none;
    cursor: pointer;
  }
  button.action-alert ha-icon { color: var(--mbc-error); }
  button.action-alert:focus-visible { outline: 2px solid var(--mbc-error); outline-offset: 2px; }
  .action-alert[data-armed] {
    background: color-mix(in srgb, var(--mbc-error) 22%, transparent);
    border-color: var(--mbc-error);
  }
  .action-alert-hint { margin-left: auto; font-weight: 600; text-align: right; }

  /* -- Brewing view -- */
  .brewing-view {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    margin: 0 12px 8px;
    border-radius: var(--mbc-radius);
    background: var(--mbc-surface);
    border: 1px solid var(--mbc-border);
    animation: brewing-fade-in 0.3s ease both;
  }
  @keyframes brewing-fade-in {
    from { opacity: 0; transform: scale(0.97); }
    to { opacity: 1; transform: scale(1); }
  }
  .brewing-icon-wrap {
    flex-shrink: 0;
    animation: brewing-pulse 2s ease-in-out infinite;
  }
  @keyframes brewing-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.6; }
  }
  .brewing-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .brewing-recipe {
    font-size: 0.85em;
    font-weight: 600;
    color: var(--mbc-text);
  }
  .brewing-activity {
    font-size: 0.72em;
    color: var(--mbc-text2);
  }
  .brewing-progress {
    height: 3px;
    background: rgba(255,255,255,0.08);
    border-radius: 2px;
    overflow: hidden;
    margin-top: 2px;
  }
  .brewing-progress-fill {
    height: 100%;
    border-radius: 2px;
    background: var(--mbc-warning);
    transition: width 0.5s ease;
    position: relative;
  }
  .brewing-progress-fill::after {
    content: "";
    position: absolute;
    top: 0; right: 0; bottom: 0;
    width: 30px;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.3));
    animation: progress-shimmer 1.5s infinite;
  }
  .brewing-percent {
    font-size: 0.65em;
    font-weight: 700;
    color: var(--mbc-warning);
    font-variant-numeric: tabular-nums;
  }
  .brewing-cancel {
    flex-shrink: 0;
    width: calc(var(--mbc-scale, 1) * 32px);
    height: calc(var(--mbc-scale, 1) * 32px);
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--mbc-error) 30%, transparent);
    background: color-mix(in srgb, var(--mbc-error) 8%, transparent);
    color: var(--mbc-error);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s ease;
    padding: 0;
  }
  .brewing-cancel ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 16px); }
  .brewing-cancel:hover { background: color-mix(in srgb, var(--mbc-error) 18%, transparent); }
  .brewing-cancel:active { transform: scale(0.9); }

  /* -- Cleaning view (shares the brewing view layout) -- */
  .cleaning-view .brewing-icon-wrap {
    width: calc(var(--mbc-scale, 1) * 64px);
    height: calc(var(--mbc-scale, 1) * 64px);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--info-color, #2196f3);
    --mdc-icon-size: calc(var(--mbc-scale, 1) * 40px);
  }
  .cleaning-view[data-waiting] .brewing-icon-wrap { animation: none; }
  .cleaning-view .brewing-progress { background: color-mix(in srgb, var(--info-color, #2196f3) 18%, transparent); }
  .cleaning-view .brewing-progress-fill { background: var(--info-color, #2196f3); }
  .cleaning-view .brewing-percent { color: var(--mbc-text2); }
  .cleaning-progress-run {
    width: 35%;
    height: 100%;
    border-radius: 2px;
    background: var(--info-color, #2196f3);
    animation: cleaning-run 1.8s ease-in-out infinite;
  }
  @keyframes cleaning-run {
    from { transform: translateX(-100%); }
    to { transform: translateX(290%); }
  }
  @media (prefers-reduced-motion: reduce) {
    .cleaning-view, .cleaning-view .brewing-icon-wrap { animation: none; }
    .cleaning-view .brewing-progress-fill::after { animation: none; }
    .cleaning-view .brewing-progress-fill { transition: none; }
    .cleaning-progress-run { width: 100%; opacity: 0.5; animation: none; }
  }

  /* -- Profile tab bar -- */
  .profile-tabs {
    display: flex;
    overflow-x: auto;
    background: rgba(0,0,0,0.3);
    scrollbar-width: none;
  }
  .profile-tabs::-webkit-scrollbar { display: none; }
  .profile-tab {
    flex: 1;
    min-width: calc(var(--mbc-scale, 1) * 70px);
    padding: 10px 12px;
    border: none;
    background: transparent;
    color: rgba(255,255,255,0.35);
    font-size: 0.6em;
    font-weight: 500;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
    position: relative;
    font-family: inherit;
    transition: color 0.2s;
  }
  .profile-tab[data-active] {
    color: #ffffff;
  }
  .profile-tab-indicator {
    position: absolute;
    bottom: 0;
    left: 12px;
    right: 12px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent);
  }
  .profile-tabs-version {
    flex: 0 0 auto;
    align-self: center;
    margin-left: auto;
    padding: 0 12px;
    font-size: 0.55em;
    letter-spacing: 0.08em;
    color: var(--mbc-text2);
    opacity: 0.5;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    user-select: none;
  }

  /* -- DirectKey grid -- */
  .dk-grid {
    display: grid;
    /* auto-fit (not auto-fill) collapses the empty trailing tracks, so the
       tiles stretch to fill the row instead of leaving dead cells beside the
       last one. The minimum is capped at the container width for narrow
       dashboards with a large configured scale. */
    grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--mbc-scale, 1) * 88px)), 1fr));
    gap: 8px;
    padding: 4px 12px 12px;
  }
  .dk-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 10px 5px 8px;
    min-height: calc(var(--mbc-scale, 1) * 132px);
    gap: 3px;
    background: var(--mbc-tile-surface);
    color: var(--mbc-text);
    border: 1px solid var(--mbc-tile-border);
    border-radius: var(--mbc-radius);
    cursor: pointer;
    overflow: hidden;
    transition: background .2s, border-color .2s;
    font-family: inherit;
  }
  .dk-card:hover { background: var(--mbc-tile-hover); }
  .dk-card:active { transform: scale(0.98); }
  .dk-card[data-selected] {
    background: var(--mbc-tile-selected);
    border-color: color-mix(in srgb, var(--mbc-text) 55%, transparent);
  }
  .dk-card:focus-visible,
  .recipe-card:focus-visible {
    outline: 2px solid var(--mbc-accent);
    outline-offset: 2px;
  }
  .dk-2x {
    display: flex;
    align-items: center;
    justify-content: center;
    width: calc(var(--mbc-scale, 1) * 48px);
    height: calc(var(--mbc-scale, 1) * 55px);
    font-size: 1.6em;
    font-weight: 700;
    color: var(--mbc-text);
    opacity: 0.35;
  }
  .dk-card[data-selected] .dk-2x { opacity: 1; }
  .dk-card-label {
    width: 100%;
    margin-top: auto;
    text-align: center;
    font-size: 0.6875em;
    line-height: 1.25;
    padding: 5px 2px 2px;
    font-weight: 500;
    color: var(--mbc-text2);
    transition: color .2s;
    z-index: 2;
    overflow: hidden;
    /* Two lines, centred: a wrapped label beats an ellipsis that hides which
       drink the slot holds ("Молочная пе…" reads the same as "Молочное м…"). */
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 2.5em;
    overflow-wrap: anywhere;
  }
  .dk-card[data-selected] .dk-card-label {
    color: var(--mbc-text);
    font-weight: 500;
  }
  .dk-recipe-info {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    font-size: 0.6875em;
    line-height: 1.2;
    color: var(--mbc-text2);
  }
  .dk-recipe-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .dk-recipe-ml {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .dk-recipe-ml-unit {
    font-size: 0.8em;
    font-weight: 400;
    color: var(--mbc-text2);
  }
  .intensity-dots {
    display: inline-flex;
    gap: 2px;
  }
  .intensity-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--mbc-text) 20%, transparent);
  }
  .intensity-dot[data-on] { background: var(--mbc-text); }

  /* -- All Recipes divider -- */
  .recipes-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 16px;
    background: var(--mbc-bg);
  }
  .recipes-divider-line {
    flex: 1;
    height: 1px;
    background: var(--mbc-border);
  }
  .recipes-divider-text {
    font-size: 0.6875em;
    letter-spacing: 0;
    font-weight: 500;
    color: var(--mbc-text2);
    opacity: .9;
  }

  /* -- Recipe grid -- */
  .recipe-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--mbc-scale, 1) * 88px)), 1fr));
    gap: 8px;
    padding: 4px 12px 12px;
  }
  .recipe-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 10px 5px 8px;
    font: inherit;
    color: var(--mbc-text);
    width: 100%;
    appearance: none;
    border-radius: var(--mbc-radius);
    background: var(--mbc-tile-surface);
    border: 1px solid var(--mbc-tile-border);
    cursor: pointer;
    transition: background .2s, border-color .2s;
    position: relative;
    overflow: hidden;
  }
  /* A long press shows the recipe, not the browser's text selection or callout. */
  .recipe-card, .dk-card { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .recipe-card:hover { background: var(--mbc-tile-hover); }
  .recipe-card:active { transform: scale(0.98); }
  /* Locked while favorites are edited; the offline fieldset dims on its own. */
  .recipe-card[disabled], .dk-card[disabled] { opacity: .4; cursor: default; }
  .recipe-card[data-selected] {
    border-color: color-mix(in srgb, var(--mbc-text) 55%, transparent);
    background: var(--mbc-tile-selected);
  }
  .recipe-card[data-selected]::before {
    content: "✓";
    position: absolute;
    top: 5px; right: 7px;
    font-size: .6875em;
    color: var(--mbc-text);
  }
  .recipe-name {
    font-size: 0.6875em;
    color: var(--mbc-text2);
    font-weight: 500;
    margin-top: 3px;
    text-align: center;
    line-height: 1.25;
    min-height: 3.75em;
    overflow-wrap: anywhere;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }
  @media (prefers-reduced-motion: reduce) {
    .recipe-card, .dk-card { transition: none; }
    .recipe-card:active, .dk-card:active { transform: none; }
  }

  /* -- Favorites: star overlay and notice -- */
  .fav-tile-wrap {
    position: relative;
    display: flex;
    min-width: 0;
  }
  .fav-tile-wrap > .dk-card,
  .fav-tile-wrap > .recipe-card {
    flex: 1;
    min-width: 0;
  }
  .fav-star {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 1;
    /* The glyph stays small; the transparent button is the touch target. */
    width: max(36px, calc(var(--mbc-scale, 1) * 36px));
    height: max(36px, calc(var(--mbc-scale, 1) * 36px));
    padding: 5px 0 0 7px;
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    border: none;
    background: transparent;
    color: var(--mbc-text2);
    font: inherit;
    font-size: .6875em;
    line-height: 1;
    cursor: pointer;
    appearance: none;
  }
  .fav-star[data-active] { color: var(--mbc-star, color-mix(in srgb, #f5b301 60%, var(--mbc-text))); }
  .fav-star:disabled { opacity: .35; cursor: default; }
  .fav-star:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -4px; border-radius: var(--mbc-radius); }
  .fav-hint {
    font-size: .5625em;
    color: var(--mbc-text2);
    text-align: center;
    line-height: 1.25;
  }
  .fav-card[data-changed] { border-color: var(--mbc-star, color-mix(in srgb, #f5b301 60%, var(--mbc-text))); }
  /* Dim the content, not the tile: the hint beside it stays readable. */
  .fav-card[data-unavailable] { cursor: default; }
  .fav-card[data-unavailable] > * { opacity: .45; }
  /* The badge takes the corner of the star on recipe tiles. */
  .fav-badge {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 3;
    width: max(36px, calc(var(--mbc-scale, 1) * 36px));
    height: max(36px, calc(var(--mbc-scale, 1) * 36px));
    padding: 6px 0 0 6px;
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    border: none;
    background: transparent;
    color: var(--mbc-star, color-mix(in srgb, #f5b301 60%, var(--mbc-text)));
    cursor: pointer;
    appearance: none;
  }
  .fav-badge:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -4px; border-radius: var(--mbc-radius); }
  .fav-grid[data-sorting] .fav-badge { pointer-events: none; }
  /* The opened hint takes over its whole tile: text and label never share space. */
  .fav-tile-wrap[data-hint-open] > .fav-card > * { visibility: hidden; }
  .fav-hint-btn {
    position: absolute;
    inset: 1px;
    z-index: 2;
    padding: 28px 6px 8px;
    border: none;
    border-radius: calc(var(--mbc-radius) - 1px);
    background: transparent;
    color: var(--mbc-text);
    font-family: inherit;
    font-size: .6875em;
    overflow-wrap: anywhere;
    overflow-y: auto;
    cursor: pointer;
    appearance: none;
  }
  .fav-hint-btn:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -2px; }
  .fav-notice {
    margin: 4px 12px 8px;
    padding: 8px 12px;
    font-size: .75em;
    color: var(--mbc-text);
    border: 1px solid var(--mbc-error);
    border-radius: var(--mbc-radius);
  }

  /* -- Favorites: sort mode -- */
  .fav-bar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 0 12px 8px;
  }
  .fav-sort-hint { font-size: .6875em; color: var(--mbc-text2); }
  .fav-sort-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: max(36px, calc(var(--mbc-scale, 1) * 36px));
    height: max(36px, calc(var(--mbc-scale, 1) * 36px));
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--mbc-radius);
    background: transparent;
    color: var(--mbc-text2);
    cursor: pointer;
    appearance: none;
  }
  .fav-sort-btn[data-active] { color: var(--mbc-text); border-color: var(--mbc-tile-border); }
  .fav-sort-btn:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -2px; }
  .fav-grid[data-sorting] .fav-card {
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .fav-grid[data-sorting] .fav-card[data-dragging] { opacity: .5; cursor: grabbing; }
  .fav-grid[data-sorting] .fav-card[data-drop-target] {
    border-color: var(--mbc-text);
    box-shadow: 0 0 0 2px var(--mbc-text);
  }
  .fav-grid[data-sorting] .dk-card:not(.fav-card) { opacity: .4; cursor: default; }

  /* -- Favorites: caption line, pencil, name dialog -- */
  .fav-card .fav-label {
    flex-direction: column;
    gap: 1px;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
  .fav-caption, .fav-name {
    display: block;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .fav-caption { font-weight: 400; }
  .fav-edit-btn {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 3;
    width: max(36px, calc(var(--mbc-scale, 1) * 36px));
    height: max(36px, calc(var(--mbc-scale, 1) * 36px));
    padding: 5px 7px 0 0;
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    border: none;
    background: transparent;
    color: var(--mbc-text);
    cursor: pointer;
    appearance: none;
  }
  .fav-edit-btn:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -4px; border-radius: var(--mbc-radius); }
  .fav-edit-body { display: flex; flex-direction: column; gap: 12px; }
  .fav-field { display: flex; flex-direction: column; gap: 4px; }
  .fav-field-label { font-size: .75em; color: var(--mbc-text2); }
  .fav-input {
    width: 100%;
    box-sizing: border-box;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid var(--mbc-border);
    background: var(--mbc-surface);
    color: var(--mbc-text);
    font: inherit;
    font-size: .85em;
  }
  .fav-input:disabled { opacity: .4; }
  .fav-input:focus-visible { outline: 2px solid var(--mbc-text); outline-offset: -1px; }
  .fav-hide-btn {
    align-self: flex-start;
    padding: 6px 12px;
    border-radius: 8px;
    border: 1px solid var(--mbc-border);
    background: transparent;
    color: var(--mbc-text2);
    font: inherit;
    font-size: .75em;
    cursor: pointer;
  }
  .fav-hide-btn[data-active] { color: var(--mbc-text); background: var(--mbc-surface); }

  /* -- Brew button -- */
  .brew-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    padding: 10px 16px;
    border: none;
    border-radius: var(--mbc-radius);
    background: var(--mbc-text);
    color: var(--mbc-bg);
    font-size: 0.85em;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
    letter-spacing: 0.02em;
  }
  .brew-btn ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 18px); }
  .brew-btn:hover:not(:disabled) { opacity: 0.88; }
  .brew-btn:active:not(:disabled) { transform: scale(0.97); }
  .brew-btn:disabled { opacity: 0.3; cursor: not-allowed; }

  /* -- Freestyle -- */
  .freestyle-section {
    padding: 4px 12px 12px;
    container: freestyle / inline-size;
  }
  .freestyle-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .freestyle-preview {
    min-width: 0;
    margin: 0;
    padding: 12px 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .freestyle-glass {
    width: min(100%, calc(var(--mbc-scale, 1) * 220px));
    /* The shared icon reserves space below the base for compact catalog tiles. */
    aspect-ratio: 100 / 88;
    overflow: hidden;
  }
  .freestyle-glass svg { display: block; width: 100%; max-width: 100%; height: auto; }
  .freestyle-caption {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 100%;
    text-align: center;
  }
  .freestyle-drink-name {
    font-size: 0.85em;
    font-weight: 500;
    color: var(--mbc-text);
    overflow-wrap: anywhere;
  }
  .freestyle-volume {
    font-size: 0.8em;
    color: var(--mbc-text2);
    font-variant-numeric: tabular-nums;
  }
  @container freestyle (min-width: 640px) {
    .freestyle-layout { grid-template-columns: minmax(180px, 0.8fr) minmax(0, 1.6fr); }
  }
  .freestyle-name-row { margin-bottom: 10px; }
  .freestyle-name-input {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--mbc-border);
    border-radius: 8px;
    background: var(--mbc-surface);
    color: var(--mbc-text);
    font-size: 0.85em;
    font-family: inherit;
    box-sizing: border-box;
    transition: border-color 0.2s;
  }
  .freestyle-name-input:focus { outline: none; border-color: var(--mbc-accent); }

  .freestyle-components {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--mbc-scale, 1) * 190px)), 1fr));
    gap: 12px;
  }
  .freestyle-component {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .component-title {
    font-size: 0.65em;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--mbc-text2);
    opacity: 0.7;
    margin-bottom: 2px;
  }

  .segment-picker {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .segment-label,
  .portion-label {
    font-size: 0.75em;
    color: var(--mbc-text2);
  }
  /* A recessed track; long labels wrap to a second row instead of being cut. */
  .segment-options {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 3px;
    border-radius: 11px;
    background: color-mix(in srgb, var(--mbc-text) 8%, var(--mbc-bg));
  }
  .segment-opt {
    flex: 1 1 auto;
    padding: 6px 2px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: var(--mbc-text2);
    font-size: 0.72em;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.15s, color 0.15s;
  }
  .segment-opt[data-active] {
    background: color-mix(in srgb, var(--mbc-accent) 18%, var(--mbc-bg));
    border-color: var(--mbc-accent);
    color: var(--mbc-text);
    font-weight: 600;
  }
  .segment-opt:hover:not([data-active]) { background: color-mix(in srgb, var(--mbc-text) 6%, transparent); }
  .segment-opt:focus-visible { outline: 2px solid var(--mbc-accent); outline-offset: 1px; }

  .portion-row {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .portion-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .portion-value {
    font-size: 0.8em;
    font-weight: 600;
    color: var(--mbc-text);
    font-variant-numeric: tabular-nums;
  }
  /* The input is as tall as its thumb; the visible track is a centred background. */
  .portion-slider {
    width: 100%;
    margin: 0;
    height: 22px;
    -webkit-appearance: none;
    appearance: none;
    background: linear-gradient(to right,
      var(--mbc-accent) var(--mbc-fill, 0%),
      color-mix(in srgb, var(--mbc-text) 22%, var(--mbc-bg)) var(--mbc-fill, 0%)) center / 100% 4px no-repeat;
    outline: none;
    cursor: pointer;
  }
  .portion-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid var(--mbc-bg);
    background: var(--mbc-accent);
    box-shadow: 0 1px 3px rgba(0,0,0,0.35);
  }
  .portion-slider::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--mbc-bg);
    background: var(--mbc-accent);
    box-shadow: 0 1px 3px rgba(0,0,0,0.35);
  }
  .portion-slider:focus-visible { outline: 2px solid var(--mbc-accent); outline-offset: 2px; border-radius: 6px; }

  .freestyle-disabled { opacity: 0.25; pointer-events: none; }
  .freestyle-brew-row { margin-top: 10px; }

  /* -- Settings -- */
  .settings-grid {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 12px 12px;
  }
  .setting-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: var(--mbc-radius);
    background: var(--mbc-surface);
    border: 1px solid var(--mbc-border);
    transition: background 0.2s;
  }
  .setting-icon {
    --mdc-icon-size: calc(var(--mbc-scale, 1) * 18px);
    color: var(--mbc-text2);
    opacity: 0.6;
    flex-shrink: 0;
  }
  .setting-info { flex: 1; min-width: 0; }
  .setting-label {
    font-size: 0.82em;
    font-weight: 500;
    color: var(--mbc-text);
  }
  .setting-desc {
    font-size: 0.68em;
    color: var(--mbc-text2);
    opacity: 0.7;
    margin-top: 1px;
  }
  .setting-value {
    font-size: 0.82em;
    font-weight: 600;
    color: var(--mbc-text);
    white-space: nowrap;
  }

  .toggle-track {
    position: relative;
    width: calc(var(--mbc-scale, 1) * 36px);
    height: calc(var(--mbc-scale, 1) * 20px);
    border-radius: calc(var(--mbc-scale, 1) * 10px);
    background: rgba(255,255,255,0.12);
    cursor: pointer;
    transition: background 0.2s;
    flex-shrink: 0;
    border: none;
    padding: 0;
  }
  .toggle-track[data-on] { background: var(--mbc-text); }
  .toggle-thumb {
    position: absolute;
    top: calc(var(--mbc-scale, 1) * 2px); left: calc(var(--mbc-scale, 1) * 2px);
    width: calc(var(--mbc-scale, 1) * 16px); height: calc(var(--mbc-scale, 1) * 16px);
    border-radius: 50%;
    background: rgba(255,255,255,0.5);
    transition: transform 0.2s, background 0.2s;
    box-shadow: 0 1px 3px rgba(0,0,0,0.3);
  }
  .toggle-track[data-on] .toggle-thumb {
    transform: translateX(calc(var(--mbc-scale, 1) * 16px));
    background: var(--mbc-bg);
  }

  /* -- Stats -- */
  .reading-details { margin: 6px 12px; font-size: .82em; }
  .reading-details summary { padding: 9px 0; cursor: pointer; color: var(--mbc-text2); }
  .reading-details dl { padding: 0; }
  .reading-details dt ha-icon { --mdc-icon-size: 1.15em; margin-inline-end: 6px; }
  .reading-details dd { font-variant-numeric: tabular-nums; }
  .reading-details > div { max-height: 22rem; overflow: auto; }
  .reading-details > div dl { max-height: none; overflow: visible; }
  .stats-section .reading-details { margin: 4px 0 0; }
  .stats-card[data-zero] { opacity: .75; }
  .stats-card progress { width: 85%; height: 5px; margin-top: 6px; accent-color: var(--mbc-accent); }
  .stats-card ha-icon { --mdc-icon-size: 1.35em; color: var(--mbc-text2); }
  .stats-card[data-due] { color: var(--mbc-warning); border-color: currentColor; }
  .stats-card[data-due] ha-icon { color: inherit; }
  .stats-section { padding: 4px 12px 12px; }
  .stats-total {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 12px 0 16px;
    border-bottom: 1px solid var(--mbc-border);
    margin-bottom: 10px;
  }
  .stats-total-number {
    font-size: 2.5em;
    font-weight: 200;
    color: var(--mbc-text);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .stats-total-label {
    font-size: 0.6em;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.2em;
    color: var(--mbc-text2);
    opacity: 0.7;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--mbc-scale, 1) * 80px)), 1fr));
    gap: 4px;
  }
  .stats-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 4px 6px;
    border-radius: var(--mbc-radius);
    background: var(--mbc-surface);
    border: 1px solid var(--mbc-border);
    position: relative;
    overflow: hidden;
  }
  .stats-card[data-top] {
    border-color: rgba(255,255,255,0.12);
    background: rgba(255,255,255,0.05);
  }
  .stats-card[data-top]::after {
    content: "";
    position: absolute;
    top: 4px;
    right: 4px;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--mbc-accent);
  }
  .stats-recipe-name {
    font-size: 0.625em;
    min-height: 2.4em;
    line-height: 1.2;
    display: grid;
    align-content: center;
    color: var(--mbc-text2);
    font-weight: 500;
    margin-top: 2px;
    text-align: center;
    overflow-wrap: anywhere;
    max-width: 100%;
    flex: 1;
  }
  .stats-recipe-count {
    font-size: 1em;
    font-weight: 300;
    color: var(--mbc-text2);
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
  }
  .stats-card[data-top] .stats-recipe-count {
    color: var(--mbc-text);
  }
  .stats-empty {
    text-align: center;
    padding: 20px;
    color: var(--mbc-text2);
    font-size: 0.8em;
    opacity: 0.6;
  }
  .stats-unavailable {
    text-align: center;
    padding: 20px;
    color: var(--mbc-text2);
    font-size: 0.8em;
  }

  /* -- Maintenance -- */
  .maint-section { padding: 4px 12px 12px; }
  .maint-group-title {
    font-size: 0.6em;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.2em;
    color: var(--mbc-text2);
    opacity: 0.6;
    margin-bottom: 6px;
    margin-top: 8px;
  }
  .maint-group-title:first-child { margin-top: 0; }
  .maint-grid {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 8px;
  }
  .maint-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: var(--mbc-radius);
    background: var(--mbc-surface);
    border: 1px solid var(--mbc-border);
    transition: all 0.2s;
  }
  .maint-card[data-due] { border-color: var(--warning-color, #d78b00); }
  .maint-card[data-due] .maint-icon { color: var(--warning-color, #d78b00); }
  .maint-card[data-confirming] {
    border-color: color-mix(in srgb, var(--mbc-error) 30%, transparent);
    background: color-mix(in srgb, var(--mbc-error) 5%, transparent);
  }
  .maint-icon {
    --mdc-icon-size: calc(var(--mbc-scale, 1) * 18px);
    color: var(--mbc-text2);
    opacity: 0.6;
    flex-shrink: 0;
  }
  .maint-info { flex: 1; min-width: 0; }
  .maint-label {
    font-size: 0.82em;
    font-weight: 500;
    color: var(--mbc-text);
  }
  .maint-desc {
    font-size: 0.68em;
    color: var(--mbc-text2);
    opacity: 0.7;
    margin-top: 1px;
  }
  .maint-btn {
    flex-shrink: 0;
    padding: 5px 12px;
    border-radius: 8px;
    border: 1px solid var(--mbc-border);
    background: var(--mbc-surface);
    color: var(--mbc-text2);
    font-size: 0.72em;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s;
  }
  .maint-btn:hover:not(:disabled) { background: var(--mbc-surface-hover); }
  .maint-btn:active:not(:disabled) { transform: scale(0.95); }
  .maint-btn:disabled { opacity: 0.3; cursor: not-allowed; }
  .maint-btn[data-confirm] {
    border-color: color-mix(in srgb, var(--mbc-error) 40%, transparent);
    background: color-mix(in srgb, var(--mbc-error) 10%, transparent);
    color: var(--mbc-error);
  }

  /* -- Recipe Edit Dialog -- */
  .edit-overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,0.6);
    backdrop-filter: blur(4px);
  }
  .edit-dialog {
    /* The card-wide tints are fixed white and vanish on light themes. */
    --mbc-border: var(--mbc-tile-border);
    --mbc-surface: var(--mbc-tile-surface);
    --mbc-surface-hover: var(--mbc-tile-hover);
    outline: none;
    width: 90%;
    max-width: 480px;
    max-height: 85vh;
    border-radius: 16px;
    background: var(--mbc-bg);
    border: 1px solid var(--mbc-border);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .edit-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 12px 12px 20px;
    border-bottom: 1px solid var(--mbc-border);
  }
  .edit-title {
    flex: 1;
    min-width: 0;
    font-size: 1.1em;
    font-weight: 600;
    color: var(--mbc-text);
  }
  .edit-close {
    flex: none;
    width: max(36px, calc(var(--mbc-scale, 1) * 36px));
    height: max(36px, calc(var(--mbc-scale, 1) * 36px));
    border-radius: 50%;
    border: none;
    background: var(--mbc-surface);
    color: var(--mbc-text2);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s;
    padding: 0;
  }
  .edit-close ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 18px); }
  .edit-close:hover { background: var(--mbc-surface-hover); }
  .edit-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 20px;
  }
  .edit-component {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .edit-component + .edit-component {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--mbc-border);
  }
  .edit-component .component-title {
    font-size: 0.95em;
    text-transform: none;
    letter-spacing: normal;
    color: var(--mbc-text);
    opacity: 1;
    margin: 0;
  }
  .edit-dialog .segment-opt { padding: 8px 6px; font-size: 0.8em; }
  .edit-dialog :is(.segment-label, .portion-label) { font-size: 0.8em; }
  .edit-dialog .portion-value { font-size: 0.9em; }
  .edit-cup {
    margin: 0 0 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .edit-cup figcaption {
    /* The drawing leaves room below the cup. */
    margin-top: -14px;
    font-size: 0.9em;
    color: var(--mbc-text2);
    font-variant-numeric: tabular-nums;
  }
  .edit-hint {
    margin: 0 0 16px;
    font-size: 0.85em;
    line-height: 1.4;
    text-align: center;
    color: var(--mbc-text2);
  }

  /* -- Question before writing a machine recipe -- */
  .change-question { margin: 0; line-height: 1.45; color: var(--mbc-text); }
  .change-group { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--mbc-border); }
  .change-group h4 { margin: 0 0 4px; font-size: 0.8em; font-weight: 500; color: var(--mbc-text2); }
  .change-group dl { margin: 0; }
  .change-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 16px;
    padding: 6px 0;
    font-size: 0.9em;
  }
  .change-row dt { color: var(--mbc-text2); }
  .change-row dd {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .change-row del { color: var(--mbc-text2); text-decoration: none; }
  .change-row ins { color: var(--mbc-text); font-weight: 600; text-decoration: none; }
  .change-row ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 14px); color: var(--mbc-text2); }
  .change-error { margin: 16px 0 0; font-size: 0.85em; line-height: 1.4; color: var(--error-color, #db4437); }

  /* -- Recipe details -- */
  .details-ingredients { list-style: none; margin: 0; padding: 0; }
  .details-ingredient { padding: 14px 0; border-top: 1px solid var(--mbc-border); }
  .details-ingredient:last-child { padding-bottom: 0; }
  .details-ingredient-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 1.05em;
    font-weight: 600;
  }
  .details-ml { font-variant-numeric: tabular-nums; }
  .details-facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(var(--mbc-scale, 1) * 120px), 1fr));
    gap: 10px 16px;
    margin: 10px 0 0;
  }
  .details-fact dt { font-size: 0.75em; color: var(--mbc-text2); }
  .details-fact dd {
    margin: 2px 0 0;
    font-size: 0.9em;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .edit-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid var(--mbc-border);
  }
  /* Two long labels: side by side where they fit, otherwise full width below each other. */
  .edit-footer.wide > button { flex: 1 1 auto; padding-block: 10px; }
  .edit-btn-cancel {
    padding: 8px 16px;
    border-radius: 8px;
    border: 1px solid var(--mbc-border);
    background: transparent;
    color: var(--mbc-text2);
    font-size: 0.8em;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s;
  }
  .edit-btn-cancel:hover { background: var(--mbc-surface); }
  .edit-btn-cancel:disabled, .edit-btn-reset:disabled { opacity: 0.4; cursor: not-allowed; }
  .edit-btn-reset {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 20px auto 0;
    padding: 8px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--mbc-text2);
    font: inherit;
    font-size: 0.8em;
    cursor: pointer;
  }
  .edit-btn-reset:hover:not(:disabled) { background: var(--mbc-surface); }
  .edit-btn-reset ha-icon { --mdc-icon-size: calc(var(--mbc-scale, 1) * 16px); }
  .edit-btn-save {
    padding: 8px 16px;
    border-radius: 8px;
    border: none;
    background: var(--mbc-text);
    color: var(--mbc-bg);
    font-size: 0.8em;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s;
  }
  .edit-btn-save:hover { opacity: 0.88; }
  .edit-btn-save:active { transform: scale(0.97); }
  .edit-btn-save:disabled { opacity: 0.4; cursor: not-allowed; }

`;
