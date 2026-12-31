# Changelog

## [Unreleased]

- Save an adapted machine recipe on the machine, or restore its factory settings, from the editor. The card first lists what will change and asks for confirmation, because the recipe changes for everyone and at the machine itself. A favorite opened this way takes over the saved recipe. Needs an integration with the `save_recipe` action; otherwise the editor keeps brewing the draft once.

## [2.21.2-beta.1] — 2026-12-30

- First beta with corner badges for changed and unavailable favorites (#24, thanks @PPP01). Opening the hint clears the drink selection and disables the covered tile. Escape returns focus to the badge.
- Use the integration's measured minimum for previews and Freestyle sizing. Preserve stored DirectKey amounts when other fields change.

## [2.21.1] — 2026-12-30

- Show a corner badge for changed or unavailable favorites. Opening it clears selection and disables the covered tile, including keyboard and long-press actions. Escape returns focus to the badge. Thanks to @PPP01 for #24.
- Respect the machine's reported dispense minimum in the cup preview and Freestyle sizing. Preserve smaller DirectKey amounts when editing other fields.

## [2.21.0] — 2026-12-30

- Press and hold a drink tile (or open its context menu) to see what is in it: each ingredient in order with amount, intensity, aroma, temperature, shots and bean hopper. Works on profile recipes, all machine recipes and favorites, and never starts a drink.
- The pencil in that view opens the editor. Profile recipes are saved as before; machine recipes are adapted and brewed once, leaving the original unchanged. Holding a profile recipe previously opened the editor directly.
- Redesign the recipe editor. It follows light and dark themes, shows the cup while you edit, draws the slider tracks and hides settings that do not apply to an ingredient. The Freestyle section uses the same controls.
- Show the current source behind a favorite. Suppress the release click for MyCoffee even when no composition is available.
- Check the machine, connection, readiness, milk mode and hopper before sending a draft. Keep a newer draft intact if a previous save finishes late.

## [2.20.0] — 2026-12-30

- Fix the DirectKey editor ignoring the stored milk preparation and shots. Warm milk opened as milk froth and coffee as one shot (none for the second ingredient), and saving any other change wrote those values to the machine.
- Show a running cleaning program as prominently as a brew, with a moving bar. A percentage appears only when the machine reports one.
- Do not ask for a confirmation that Home Assistant already gives. Needs an integration that reports `auto_confirming`; older versions show the prompt as before.
- Keep unrelated prompts visible during Easy Clean and honor reduced motion for progress indicators.
- Show a machine-reported, unnumbered bean warning alongside existing hopper warnings.

## [2.19.0] — 2026-12-28

- Show Melitta and Nivona drink statistics in the same grid with classic or glass cups. Keep the actual total separate from overlapping operation counters and expose all readings and timestamps in Details.
- Show Nivona care progress and active MyCoffee slots as tiles. Group inactive slot readings in a collapsible section.
- Star Nivona catalog drinks and enabled MyCoffee slots with integration 0.100.0. Use the same HA-backed lists, sorting, labels and two-tap start as Melitta. Older servers continue to display statistics without enabling unsupported actions.
- Include the Melitta favorites and brew selection safeguards documented in 2.18.0.

## [2.18.0] — 2026-12-28

- Require a local selection even for the current recipe in Home Assistant. Clear it on machine and tab changes. Share a pending request guard across brew controls, including Freestyle and Sommelier.
- Keep error feedback visible while brewing or cleaning. Stop subscriptions when the dashboard closes. Prefer factory slot IDs over drink names when comparing recipes.

- Add favorites. Every recipe and DirectKey tile shows a star that adds the drink to a list of up to eight favorites per machine, shown in a **Favorites** tab at the start of the profile bar and shared across profiles. The first tap on a favorite selects it, the second brews it, and the `2x` tile brews two cups. Requires an integration that reports `supports_favorites`; set `show_favorites: false` to hide the tab and the stars.
- Edit favorites. The button below the Favorites tiles switches to edit mode, where tiles can be reordered by drag and drop with mouse or touch and nothing is brewed anywhere on the card. The pencil on a tile opens a dialog for a custom name and a caption line above the name (by default the profile name of a DirectKey favorite). An empty field falls back to the automatic text, and the caption can be hidden.
- Show a hint on a favorite whose recipe was changed at the machine; tapping it saves the current state, while the tile itself stays brewable. A favorite whose recipe or profile does not exist on the machine is dimmed, cannot be brewed and can be removed from its hint. Failed favorites actions show a localized message above the tiles.
- Ignore the repeats of a held Enter key on all buttons of the card. A held key could select a drink and brew it.
- Clear the selected DirectKey tile when the profile changes. It stayed selected, so a single tap brewed the drink of the new profile.

## [2.17.0] — 2026-12-27

- Keep confirmed readings visible while the machine is offline. Controls are dimmed and locked or can be hidden in the editor. Show reported care reminders and highlight matching actions.
- Translate both confirmation hints in all 29 languages and correct the Easy Clean description to refer to the milk system.
- Cancel a pending confirmation if the machine, warning or availability changes. Guard against key repeat, delayed timers and overlapping maintenance calls.

- Start a due Easy Clean straight from its care notice: tap once to arm it, tap again within five seconds to start.

## [2.17.0-beta.1] — 2026-12-16 (beta)

- Add an editor option to hide machine controls while offline and keep the enabled read-only sections visible.

- Keep the dashboard layout when the machine disconnects. Controls turn grey and lock, and confirmed readings remain available. Previously loaded recipe and profile menus can be shown again after a browser reload.

- Display reported care reminders in the status area and highlight the matching maintenance button when the machine supports that action.

- Show confirmed readings inside the configured sections. Cup counts and settings already on screen appear once. Nivona statistics, care readings and MyCoffee quantities are also available while connected.

## [2.16.0] — 2026-12-14

- In Freestyle, choose the bean hopper separately for each coffee component on supported dual-hopper machines. Cup resizing keeps the chosen hopper. The control follows the machine capabilities and is hidden for milk, water and single-hopper machines (#7).

## [2.15.0] — 2026-12-05

- Melitta Auto Off After and Energy Saving show the delays reported by the machine when used with integration 0.97.0 or later. Times are localized and selecting a delay sends the exact option accepted by Home Assistant. For older Melitta timer controls the card shows an upgrade hint.
- Freestyle cup sizing from the beta is now stable. Scaling a drink updates the active ingredients and the live glass within the machine’s portion limits.
- The brewing view uses the drink and ingredients reported at brew start, including configured DirectKey drinks.

## [2.15.0-beta.1] — 2026-12-01 (beta)

### Added

- Choose a cup size in Freestyle to scale the active ingredients together. The ingredient controls and live glass show the amounts that will be sent to the machine after applying its portion limits and steps.

## [2.14.1-beta.1] — 2026-11-30 (beta)

### Fixed

- Show the drink named by the current machine's brew-start event. Use its reported ingredients for the active cup in both Classic and Dimensional glass styles (#12).
- Show a localized brewing label and a neutral icon for starts with no confirmed drink name, including front-panel starts. Ignore restored events and names left over from earlier brews.
- Pair with integration **0.96.1b3** for the configured drink name when a Melitta DirectKey slot holds a different recipe.

## [2.14.0] — 2026-11-23

### Added

- Choose **Classic** or **Dimensional glass** in the card editor, or use `cup_style: classic` / `cup_style: glass` in YAML. Existing configurations keep the classic appearance.
- Render the new glass style in recipes, profile tiles, Freestyle, the brewing view and statistics, with distinct espresso cups, regular cups and tall glasses, material reflections and independently animated steam.
- Bundle the glass renderer with the card, with no external CDN requests. Share one WebGL context across icons and cards, cache rendered images, and fall back to classic SVG when WebGL is unavailable.

### Changed

- Show coffee and water as one diluted liquid in the glass style, using their volumes to determine concentration while preserving the supplied fill level. Keep milk and milk foam as separate layers.
- Respect reduced-motion preferences and pause steam for hidden icons and browser tabs. Update glass lighting when the dashboard theme changes, including after background color transitions.
- Translate the appearance selector into all supported card languages.

## [2.13.0] — 2026-11-16

### Added

- Show a live Freestyle glass with draft ingredient layers, milk or froth, coffee shading, steam and a localized total volume. Place the preview beside the controls on wide cards and above them on narrow cards.
- Choose warm milk or milk froth independently for either milk component, retaining coffee shots when switching back to coffee.

### Changed

- Refresh recipe and DirectKey tiles with rounded transparent glass, soft lighting, theme-aware surfaces, larger icons, readable labels and keyboard activation.
- Give hot drinks independently shaped and phased steam that persists across HA updates and respects reduced-motion preferences.
- Show the profile's configured DirectKey drink name when supplied by the integration, while preserving the slot used for brewing and editing.

### Fixed

- Keep open recipe editors bound to their original profile when the active profile changes externally.
- Keep SVG definitions distinct for localized recipe names and safely encode punctuation in SVG identifiers.
- Distinguish espresso cups from regular cups with a smaller body, handle and rim on the same baseline, including legacy recipe icons.
- Keep brand wordmarks and logos visible beside long machine names, including on narrow cards and at larger scales.
- Render foam-only portions without falling back to a stock coffee icon, and keep large Freestyle previews inside the available width.

The configured DirectKey names require integration 0.96.0 or its earlier b3+ test builds. Older integrations retain the category-label fallback. This card release targets Melitta; it does not add a Nivona card layout.

## [2.13.0-beta.1] — 2026-11-06 (beta)

### Changed

- Give procedural drink icons rounded transparent glass, soft material lighting and distinct ingredient layers while retaining composition, fill level, foam and crema from the existing icon contract.
- Give each visible hot drink independently shaped and phased steam that remains stable across HA updates and respects reduced-motion preferences.
- Refresh recipe and DirectKey tiles with theme-aware surfaces, larger icons, readable wrapping labels and clearer selection. Recipe tiles support native keyboard activation.

### Fixed

- Keep SVG definitions distinct for localized recipe names and escape punctuation in SVG identifiers.
- Avoid drawing a horizontal chord across the glass opening or a protruding base beneath the cup.

## [2.12.1-beta.3] — 2026-11-05 (beta)

### Fixed

- DirectKey edits keep their original profile when the active profile changes externally. Changing the card target discards the open edit.

## [2.12.1-beta.2] — 2026-11-04 (beta)

### Added

- Choose warm milk or milk froth for either Freestyle or DirectKey recipe
  component (#60). The mode remains independent of coffee shots and uses
  existing service fields, including on older integrations. Untouched legacy
  recipes keep their original values.

## [2.12.1-beta.1] — 2026-11-04 (beta)

### Fixed

- DirectKey tiles and brew prompts show the profile's configured drink name when the integration supplies it, with localized recipe names and an English fallback. Older integrations and unknown drinks keep the category label; brewing and editing still target the same profile slot.
- CI and release builds use the committed dependency lock with `npm ci`, keeping clean installs on the tested dependency set.

Use integration 0.96.0b3 or newer to receive configured drink names.

## [2.12.0] — 2026-09-11

### Changed

- **A profile tile now draws the drink it actually brews.** Every slot used to render the stock glyph for its category, so two profiles whose cappuccino differs looked identical and editing a recipe never changed its picture. The tile now uses the composition-derived icon spec the integration already publishes on `recipes/list` — the same procedural drawing the recipe list uses — and falls back to the category glyph when no spec is available, which keeps pre-contract installs exactly as they were.
- **The composition is visible without selecting the tile.** Millilitres and coffee intensity used to appear only on the selected slot, as an overlay that dimmed the icon to 15% — so reading what a slot brews meant losing sight of the drink. Both are now shown together, permanently.
- **The tiles fill the row.** The grid laid out as many fixed 60px tracks as fit, which left dead cells beside the last tile and squeezed labels into an ellipsis — "Молочная пена" and "Молочное молоко" both read as "Молочн…". Tracks now stretch to fill the row, tiles are tall enough for the icon, the composition and a two-line label, and the label wraps instead of truncating.

## [2.11.1] — 2026-09-11

### Fixed

- **Strings that were never translated.** Every locale file carried all 162 keys, so the completeness test was green — but 42 values across the 28 non-English locales were still the raw English source and the card rendered them as such: Italian labelled the double-shot toggle "2x ON", Spanish counted espresso "Shots", German offered "Easy Clean", and Swedish gave a coffee strength of "Med", which reads as the preposition "with" rather than "medium". They are now written in the language of the file.

### Changed

- **158 further values were rewritten to sound native.** Terminology was aligned with the wording the integration, the panel and the app already ship for the same concept — one language, one word for a thing, whichever surface shows it — and calqued English word order was replaced with what a speaker would actually say in a smart-home app: Czech maintenance prompts moved from the familiar imperative to the polite one the rest of the UI uses, Estonian brewing-unit and strength terms were corrected, sommelier wording was localised rather than left in French-English. Placeholders, markup and sentence structure are unchanged; coffee proper names, Bluetooth, Melitta and Home Assistant stay as they are.

### Added

- **A regression pin for untranslated strings** (`tests/localize-english.test.ts`). Key parity never noticed English leaking into a locale, because the key *was* there. The new test fails when any locale value is byte-identical to its `en.json` source, outside an allowlist that names the exact locales and the reason — coffee proper names, numerals, unit symbols such as `ml` and `min`, and genuine cognates like German "Normal" or Dutch "Water". The allowlist is checked in both directions: an entry whose locale has since been translated fails too, so it cannot quietly widen into a blanket exemption.

## [2.11.0] — 2026-09-10

### Changed

- **Steam is drawn as vapour, not stripes.** The drink icons used to stack a blurred white ribbon under a hard 1px sand-coloured line, which read as three light streaks above the cup. Steam is now four soft puffs that leave the surface, spread as they climb and dissolve before the top of the frame, offset in time so the column never empties and never starts empty. A tall glass sits higher in the icon, so the rise is capped by the headroom it actually has.
- **Steam follows the theme.** It was painted in fixed white and `#D4C4A0`, which all but disappeared on a light dashboard. It now takes the card's own text color, so it reads on either ground.

## [2.10.1] — 2026-09-10

### Fixed

- **Tile labels ignored the scale (and the theme's text size).** The MyCoffee quick-brew tiles, the profile tabs and every other control built on a `<button>` kept their labels at the browser's own 13.33px: the card set `font-family: inherit` on them but never `font-size`, and a button does not inherit type from its container on its own. Icons and tiles grew with `scale` while the words under them stayed put. Form controls now inherit type in both stylesheets (card and sommelier).

### Changed

- As a consequence, label text inside buttons follows the dashboard's text size, which it never did before — at the default scale those labels are ~5% larger than in 2.10.0 on a stock theme, and they now respond to a theme that sets its own size.

## [2.10.0] — 2026-09-09

### Added

- **Text and icon size option.** The new `scale` option (0.8–2, default 1) enlarges the whole card body at once — labels, drink icons, icon buttons and the tile grid, which reflows to fewer, larger columns as the tiles grow. The visual editor exposes it as a slider showing the current percentage. Asked for on the community forum by a user running the card on a kitchen display.

### Compatibility

- A config without `scale` renders byte-identically to 2.9.1: at scale 1 the card's font-size resolves to `1em`, i.e. exactly the size the theme gives it, and every scaled length falls back to its previous pixel value. Out-of-range or malformed values (`"1.25"`, `125`, `null`) are clamped or ignored rather than collapsing the layout.

## [2.9.1] — 2026-09-04

### Fixed

- The sommelier's own instructions are shown again. Recipe steps arrive as authored objects (`{order, phase, action, amount, unit}`), but the card expected plain strings and silently dropped every one — the wizard and the details expander showed only the synthesized "Brew phase 1/2" lines. Steps now render as written, ordered, with quantities and notes; "during" sentences appear with the pour they describe, and a favourite's "why this recipe" is shown when the integration (0.94+) kept it.


## [2.9.0] — 2026-09-04

### Changed

- Machine wording now comes from the integration (0.94+): the brew-guide vocabulary, sommelier error hints and composition values in the step list are served over `i18n/get` and translated once, server-side. The card's own bundles stay as the offline / pre-0.94 fallback, so nothing changes against an older integration.
- Three wizard strings stay card-owned on purpose — the served wording means something else in this layout: the "let the machine finish" note, the dismiss button, and the brew button that carries the pour composition.


All notable changes to the Melitta Barista Card.

## [2.8.0] — 2026-09-03

### Added

UI Contract v3 client (integration ≥ 0.93, all features additive within `contract_version: 1`, detected by field presence — never by version):

- **Settings descriptors** (§9.1): the settings section is catalog-driven when the contract serves `settings` — entries grouped in the normative order (brew, water, power, system, then unknown groups as served), server icons with the `mdi:tune` default, and the label/description/level chains (server per-setting key → server shared `_levels` tier → card bundle → humanized token). Writable numbers gain real controls: segmented level pickers for discrete ladders and slider/box inputs per the served display hint (contract `min`/`max`/`step` cross-checked against live entity attributes), writing through `number.set_value`. Select settings (Nivona water hardness) render as rows writing the served option label through `select.select_option`; `writable: false` entries render read-only. An entry whose bound entity is absent (user-disabled, or the registration lag after a machine-type refinement) is hidden — contract presence never overrides entity absence.
- **DirectKey model** (§9.3): the quick-brew grid is model-driven when the contract serves `directkey` — category set and render order as served (milk froth before milk, matching the machine), served mdi icons for unknown category tokens, and `machine_button: false` tiles (e.g. Milk on the Barista TS, which has no dedicated front-panel key) visually de-emphasized while staying fully brewable over BLE. Category labels prefer the server-served strings in contract mode. The active-profile attribute name comes from the served model.
- **Profile slots** (§9.3): profile tabs are built from the served slot bindings — slot 0 ("My Coffee") always shown, slots 1+ visible only while their activity switch is on, names read from the bound text entities with the select option as fallback. The active tab is identified by its stable slot number, never by label matching, so a mid-session rename cannot mismark the selection. Absent bound entities hide or degrade the affected slot only.

### Compatibility

- Every v3 feature degrades independently to the exact 2.7.0 behaviour: against a 0.92-or-older integration (or a Nivona entry, which serves no `directkey` block) the legacy hardcoded settings tables, category order, and options-driven profile tabs render unchanged. Unknown group, control, and category tokens are tolerated per the contract's open-set rules; malformed served entries are dropped individually and never break the section.

## [2.7.0] — 2026-09-03

### Added

UI Contract v2 client (integration ≥ 0.92, all features additive within `contract_version: 1` and detected by field presence — never by version):

- **Parameter catalogs** (§6.1): the freestyle and recipe-edit forms now build their pickers and portion sliders from the contract `parameters` block with the normative three-tier per-parameter fallback — served descriptor → v1 `vocabularies.freestyle`/`limits.portion_ml` → built-in defaults. Served `applies_to` lists drive per-component enablement (replacing the hardcoded coffee-only rule when the server says otherwise), range descriptors drive slider min/max/step and unit, and families scoped away from freestyle UI (e.g. `brew_override`-only) are not rendered.
- **Action catalog** (§6.2): the maintenance section is catalog-driven when the contract serves `actions` — groups in the normative order (cleaning, filter, power, danger, then unknown groups as served), server icons with the `mdi:cog` default, per-entry `requires` enablement (including switch-off usable while connected-but-not-ready), `available: false` entries hidden (unverified Nivona maintenance processes no longer render pressable buttons), and destructive entries with forced confirm plus danger styling. Presses dispatch through the planned invocation: button entries via the existing button-press path, service entries via `hass.callService` with the `entity_id` anchor always set.
- **Server display strings** (§6.3): in token mode the card fetches machine-domain i18n over `melitta_barista/i18n/get` and prefers server strings per key over its bundled translations for status, activity, action-required, value, action and group labels — re-fetched on HA locale change and on `contract_fingerprint` change, cached per locale by `strings_version`.

### Compatibility

- Every v2 feature degrades independently and never touches v1 behaviour: against a 0.91 integration the card behaves exactly as 2.6.x (v1 vocabularies, legacy maintenance arrays, bundled translations; the i18n command's absence is detected once and not re-probed). Without any contract, the built-in defaults apply unchanged.

## [2.6.1] — 2026-09-03

### Fixed

- Brew steps in the favorite details expander and the step wizard now describe the phase composition — "Brew phase 1/2 — Milk, 160 ml" / "Brew phase 2/2 — Coffee, 40 ml, Strong" — instead of the uninformative bare phase number. Reuses the existing localized value labels, so no new translations were needed.

## [2.6.0] — 2026-09-03

### Added

- Info button on sommelier favorites: expands the recipe description and the full step plan (manual actions interleaved with machine phases), reusing the wizard's step model. Localized in all 29 languages.

## [2.5.0] — 2026-09-02

### Added

- Brand badge in the card header (UI Contract §3.10, integration ≥ 0.91 with the `brand_theme` amendment): a compact wordmark badge tinted with the brand's accent colors served by the integration. When the user has placed their own logo file under Home Assistant's `www/melitta_barista/` directory, the badge shows that image instead, falling back to the wordmark text if it fails to load. The card ships no brand assets and hardcodes no brand colors — everything is data from the contract.

### Compatibility

- Contracts without `brand_theme` (older integrations) render exactly the previous header; malformed theme data degrades to a neutral badge or no badge, never an error. Accent pairs with insufficient text contrast are automatically corrected for legibility.

## [2.4.1] — 2026-09-02

### Fixed

- Multi-phase sommelier recipes no longer one-shot brew from the card: recipes with several machine phases or manual steps (attach milk, add syrup, ...) now open a compact step-by-step wizard that brews each phase separately via `sommelier/brew_phase`, pausing for the user actions the recipe requires. Single-phase recipes keep the legacy instant brew.
- Sommelier generation errors now surface the backend pre-flight codes (`no_llm_agent`, `no_llm_agent_selected`, `llm_agent_missing`) as localized, actionable hints instead of a generic failure message.

### Added

- "Why this recipe?" expander on generated quick recipes when the sommelier provides reasoning.
- All 29 locales gained the new wizard/error strings.

## [2.4.0] — 2026-09-02

### Added

- UI Contract v1 client (integration ≥ 0.91): when the integration advertises `contract_version` on the connection sensor, the card switches to token-based status handling — machine state, activity, and required actions are derived from stable machine-readable tokens instead of matching English display strings, with localized labels for all 29 languages (including the new filter and evaporation states).
- Contract document fetch over WebSocket (`melitta_barista/ui_contract/get`): freestyle pickers and portion sliders now use the machine's own vocabularies and limits (e.g. 3-level Nivona intensity, single-hopper blend), and the freestyle section is hidden on machines that do not support freestyle brewing. The document is cached per config entry and refreshed automatically when the machine's contract fingerprint changes (reconnect, model refinement, recipe preload).
- Procedural drink icons: recipe tiles and the brewing view render each drink from the per-recipe icon description served by the integration (glass shape, layers, foam, steam) instead of a hardcoded English-name table — machines and recipes the card has never heard of get correct icons.

### Compatibility

- Graceful fallback everywhere: against integrations older than the contract the card behaves exactly as 2.3.x — string-based status matching, built-in option lists and limits, and the name-keyed icon table remain as permanent legacy paths. A failed or unsupported contract fetch degrades only contract-derived features (icons, option lists, limits, capability gating); token status handling and all legacy behaviour stay intact. Transient fetch failures retry automatically on reconnect, without polling.

## [2.3.4] — 2026-09-02

### Fixed

- Profile tabs now use the numeric slot as their stable identity instead of the mutable display label. Profile names load asynchronously from the machine, so a tab rendered as `Profile 1` could be renamed before the click; the old handler then submitted the stale label, which Home Assistant rejected as an invalid option. The card now resolves the current `select` option for the slot at click time; invalid slots are ignored with a console warning. Contributed by @Chreece (#6).

## [2.3.3] — 2026-07-08

### Fixed

- CI builds failed on a fresh install: migrated from the unmaintained `rollup-plugin-typescript2` to the official `@rollup/plugin-typescript` (the old plugin silently skipped TypeScript transformation with current Rollup releases).

## [2.3.2] — 2026-07-08

### Added

- Card version indicator at the right edge of the profile tab bar.
- CI: tests workflow (vitest + build) and release workflow that attaches the built bundle to GitHub releases (enables the downloads counter).
- CHANGELOG.md covering the full release history.
- README: refreshed badges (release, downloads, tests, HACS validate, translations), full options table, localization section.

## [2.3.0] — 2026-07-08

Major quality release: full localization, an AI Sommelier section, two long-standing interaction bugs fixed, and a complete internal decomposition backed by unit tests. Internal version increments 2.1.3–2.2.0 were folded into this release.

### Added

- **Localization: 29 languages** (bg, bs, cs, da, de, el, en, es, et, fi, fr, hr, hu, it, lt, lv, mk, nb, nl, pl, pt, ro, ru, sk, sl, sr, sv, tr, uk) — mirrors the language list of the melitta_barista integration and reuses its terminology for machine states, cleaning and settings. The language follows the Home Assistant profile setting and switches on the fly, falling back regional → base language → English.
- **AI Sommelier section** (`show_sommelier`): bean hopper tags, top favorites with one-tap brew, and a "Surprise me" recipe generator backed by the integration's Sommelier WebSocket API.
- Unit tests (vitest, 83 tests): recipe service-payload round-trip, machine-state derivation, DirectKey parsing, localization completeness (every language file must match the en.json key set and preserve placeholders).
- Source maps for the published bundle.

### Fixed

- **Maintenance confirm buttons never worked**: the click event bubbled to the section container, which immediately reset the confirmation state — Easy Clean, Intensive Clean, Descaling, Evaporating and Switch Off could not be started at all.
- **Double-click on a DirectKey tile started an unintended brew** before opening the recipe editor (browsers deliver two `click` events before `dblclick`). Editing is via long-press; the `dblclick` handler was removed.
- **"Enter manually..." in the card editor did nothing**: the manual prefix input never appeared when devices were auto-detected. The entity prefix is now also trimmed.
- Sensors in `unavailable`/`unknown` state no longer render fake values ("0 min", "Low", an empty progress bar, alert text "unavailable").
- Sommelier: load errors now show a Retry button instead of a silently empty section; brew/generate failures surface as Home Assistant toasts; duplicate WebSocket requests during the initial load are prevented; favorite brew counter no longer turns into NaN.
- State badge translucent background was invalid CSS (hex-alpha appended to `var()`) and silently dropped — replaced with `color-mix()`.
- Missing `.mbc-section` styles and an undefined CSS variable in the Sommelier section.
- Intensity dots and other hardcoded white-on-dark colors are now theme-aware (light theme support for those elements).
- `getCardSize()`/`getGridOptions()` account for enabled sections instead of a fixed height.
- Guard against double registration in the card picker when the resource is loaded twice.

### Changed

- Card version in the console banner is sourced from package.json (the previous hardcoded constant had drifted).
- Internal: the 1141-line monolith was decomposed into pure modules (recipe model, machine-state derivation, API layer, per-section renderers) and a standalone `<mbc-sommelier>` element; `shouldUpdate` now compares a precomputed list of tracked entity ids instead of scanning all `hass.states`, and internal state updates can no longer be lost.

## [2.1.2] — 2026-03-20

### Added

- Screenshots for all card sections in the README.

## [2.1.1] — 2026-03-20

### Added

- Disclaimer and NOTICE (trademark / non-affiliation statement).

## [2.1.0] — 2026-03-20

### Added

- Milk DirectKey category.
- GitHub community files (contributing, code of conduct, security policy, PR template).

### Fixed

- Icon name mismatch for several recipes.
- Removed the broken Aroma toggle.

## [2.0.0] — 2026-03-09

### Added

- **DirectKey grid**: quick-access drink tiles with recipe preview overlay, 2x (two cups) toggle and long-press recipe editing.
- **Cup statistics** section: total counter and per-recipe stats.
- **Maintenance** section: cleaning, descaling, evaporating, water filter management, switch off — with confirmation flow.
- **Recipe edit dialog** for DirectKey recipes.
- Aroma control in freestyle.

## [1.2.0] — 2026-03-08

### Added

- Unified brewing view with recipe icon, activity text and progress bar.

## [1.1.0] — 2026-03-08

### Added

- `show_header` / `show_status` options, compact header style.

### Changed

- Simplified to a single card class.

## [1.0.0] — 2026-03-08

### Changed

- Premium UI redesign: SVG cup icons, dark surface styling, segment pickers.

## [0.5.0] — 2026-03-07

### Added

- User profile selector.
- Freestyle recipe controls (two components: process, intensity, aroma, temperature, shots, portion).

### Fixed

- Renamed "steam" to "milk" in the freestyle UI.

## [0.4.1] — 2026-03-07

### Fixed

- Progress bar value validation, accessibility improvements, device auto-detection, editor labels.

## [0.4.0] — 2026-03-07

Initial public release: machine status with connection indicator, recipe selector, freestyle builder, machine settings, visual card editor, HACS packaging.
