# Melitta Barista Card

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=dzerik&repository=melitta-barista-card&category=plugin)

[![GitHub Release](https://img.shields.io/github/v/release/dzerik/melitta-barista-card?style=flat-square)](https://github.com/dzerik/melitta-barista-card/releases)
[![GitHub Downloads](https://img.shields.io/github/downloads/dzerik/melitta-barista-card/total?style=flat-square&label=downloads&cacheSeconds=86400)](https://github.com/dzerik/melitta-barista-card/releases)
[![Tests](https://img.shields.io/github/actions/workflow/status/dzerik/melitta-barista-card/tests.yml?style=flat-square&label=tests)](https://github.com/dzerik/melitta-barista-card/actions/workflows/tests.yml)
[![Validate](https://img.shields.io/github/actions/workflow/status/dzerik/melitta-barista-card/validate.yml?style=flat-square&label=HACS%20validate)](https://github.com/dzerik/melitta-barista-card/actions/workflows/validate.yml)
[![License](https://img.shields.io/github/license/dzerik/melitta-barista-card?style=flat-square)](LICENSE)
[![HACS](https://img.shields.io/badge/HACS-Custom-41BDF5?style=flat-square)](https://hacs.xyz)
[![Home Assistant](https://img.shields.io/badge/HA-2024.1%2B-blue?style=flat-square)](https://www.home-assistant.io/)
[![Translations](https://img.shields.io/badge/translations-29_languages-blueviolet?style=flat-square)](#localization)
[![Built with Lit](https://img.shields.io/badge/built_with-Lit_3-324fff?style=flat-square)](https://lit.dev/)

A custom Lovelace card for the [Melitta Barista Smart](https://github.com/dzerik/melitta-barista-ha) Home Assistant integration. Built with [Lit](https://lit.dev/) and TypeScript.

## Features

- **Auto-detection** -- automatically finds your Melitta device, no manual configuration needed
- **Recipe grid** -- dynamic recipe icons show ingredient layers, fill level, foam and crema in distinct espresso cups, regular cups and tall glasses; DirectKey tiles show configured drink names and quantities
- **Freestyle builder** -- custom drink with two components, intensity, aroma, temperature, shots, milk or froth and portion size, with a live glass preview and total volume
- **AI Sommelier** -- bean hopper overview, favorite recipes with one-tap brew, and a "Surprise me" recipe generator (requires the integration's Sommelier feature)
- **Favorites** -- a leading Favorites tab with your cross-profile favorite drinks: star any recipe or DirectKey tile, tap once to select and again to brew, and in edit mode reorder the tiles by drag and drop or give them a custom name and caption (requires `supports_favorites` or `favorite_sources`)
- **Cup statistics** — Melitta and Nivona share a grid of drink icons with counts and a machine-reported total. Open Details for individual readings and timestamps.
- **MyCoffee** — enabled Nivona slots appear as drink tiles. The cup uses reported amounts in mL. Expand Details to inspect every reported field, including inactive slots.
- **Maintenance** -- easy clean, intensive clean, descaling, evaporating, water filter management
- **Machine settings** -- toggles and sliders for energy saving, auto bean select, rinsing, water hardness, auto-off, brew temperature
- **Real-time status** -- machine state badge, BLE connection indicator, brewing/cleaning progress bar
- **Action alerts** -- fill water, empty trays, insert brew unit, and other required actions
- **29 languages** -- follows your Home Assistant profile language, switches on the fly
- **Visual editor** -- device dropdown in the card editor UI
- **Theme-aware** -- light and dark tiles, responsive labels and scaling, independent animated steam and reduced-motion support

## Screenshots

### Recipes

Recipe grid with user profiles, DirectKey quick-access buttons and composition-driven glass icons. Small espresso cups remain visibly smaller than regular cups.

![Recipes](images/recipes.png)

### Freestyle

Custom drink builder with a live composition preview, two components, adjustable intensity, aroma, temperature, shots, milk preparation mode and portion size. The preview sits beside the controls on wide cards and above them on narrow cards.

![Freestyle](images/freestyle.png)

### Stats

Cup counter dashboard with total count and per-recipe statistics.

![Stats](images/stats.png)

### Maintenance

Cleaning, descaling, evaporating, water filter management, and power off.

![Maintenance](images/maintenance.png)

When the machine requests **Easy Clean**, the status area can start the milk system rinse. Prepare the hose and container as indicated on the machine. Tap the reminder once, then tap it again within five seconds to send the request. Tapping elsewhere on the card cancels confirmation. Other reminders are informational.

Follow the prompts on the machine. It may still require two physical confirmations. The card does not enable automatic confirmation. That is a separate integration setting in version 0.99.0 and later.

### Settings

Machine configuration: toggles (energy saving, auto bean, rinsing) and sliders (water hardness, auto-off, brew temperature).

![Settings](images/settings.png)

## Installation

### Via HACS (recommended)

1. Open HACS in your Home Assistant instance.
2. Go to **Frontend** and select the three-dot menu in the top right corner.
3. Choose **Custom repositories**.
4. Add the repository URL: `https://github.com/dzerik/melitta-barista-card`
5. Select category **Dashboard** and click **Add**.
6. Search for "Melitta Barista Card" in HACS and install it.
7. Refresh your browser (hard reload: Ctrl+Shift+R).

### Manual Installation

1. Download `melitta-barista-card.js` from the [latest release](https://github.com/dzerik/melitta-barista-card/releases).
2. Copy it to your `config/www/` directory.
3. In Home Assistant, go to **Settings** > **Dashboards** > three-dot menu > **Resources**.
4. Add resource: `/local/melitta-barista-card.js` (type: JavaScript Module).
5. Refresh your browser.

## Configuration

The card **automatically detects** your Melitta Barista device -- just add the card and it works:

```yaml
type: custom:melitta-barista-card
```

All options are optional:

```yaml
type: custom:melitta-barista-card
name: My Coffee Machine
show_recipes: true
show_freestyle: true
show_sommelier: true
show_stats: true
show_maintenance: true
show_settings: false
compact: false
scale: 1.25
```

### Options

| Option             | Type    | Default       | Description                                    |
| ------------------ | ------- | ------------- | ---------------------------------------------- |
| `name`             | string  | auto-detected | Card title (auto-filled from device name)      |
| `entity_prefix`    | string  | auto-detected | Entity prefix (auto-detected from integration) |
| `show_header`      | boolean | true          | Show card header with connection indicator     |
| `show_status`      | boolean | true          | Show machine state badge and action alerts     |
| `show_profiles`    | boolean | true          | Show user profile tabs (when >1 profile)       |
| `show_recipes`     | boolean | true          | Show recipe selector when machine is ready     |
| `show_favorites`   | boolean | true          | Show the Favorites tab and the star on every tile (requires `supports_favorites` or `favorite_sources`) |
| `show_freestyle`   | boolean | false         | Show freestyle drink builder                   |
| `show_sommelier`   | boolean | false         | Show AI Sommelier section                      |
| `show_stats`       | boolean | false         | Show cup statistics section                    |
| `hide_offline_controls` | boolean | false | Hide machine controls while disconnected and keep confirmed readings visible |
| `show_maintenance` | boolean | false         | Show maintenance section                       |
| `show_settings`    | boolean | false         | Show machine settings section                  |
| `compact`          | boolean | false         | Compact layout                                 |
| `scale`            | number  | 1             | Text and icon size, `0.8`–`2` (1 = theme size) |
| `cup_style`        | string  | `classic`     | Drink appearance: `classic` or `glass` |

`scale` enlarges (or shrinks) the whole card body — text, icons and the tile grid alike —
which helps on wall tablets and kitchen displays. The visual editor exposes it as a slider.

Choose **Cup appearance → Dimensional glass** in the visual editor, or set
`cup_style: glass` in YAML, to use the new glass cups in recipes, profile tiles,
Freestyle, brewing and statistics. Composition and fill remain dynamic, with
coffee and water shown as one diluted liquid. The glass renderer is bundled
with the card and uses one shared WebGL context. Unsupported graphics devices
automatically show the classic SVG; `cup_style: classic` restores it explicitly.
Values outside `0.8`–`2` are clamped.

If you have multiple Melitta machines, use the visual editor dropdown to select the desired device, or set `entity_prefix` manually.

When the machine is offline, the card keeps its layout and dims the machine controls. Recipes and profiles previously seen in this browser are cached per Home Assistant user and machine. The controls become available again when live status returns. A compatible integration exposes the last confirmed readings in the card. Status shows identity, recipes show MyCoffee slots, statistics show counters, maintenance shows care progress and warnings, and settings show stored values. Additional readings appear beside their corresponding section with the time of the latest successful read or acknowledged write.

### Favorites

Home Assistant keeps a separate ordered list of up to eight drinks per machine and shares it across dashboards. Set `show_favorites: true` if you previously hid the feature.

With integration 0.100.0 or later, Nivona machines with a catalog advertise `favorite_sources`. Star a recipe or an enabled MyCoffee slot. A catalog favorite uses the same temporary adjustments as the regular brew button. A MyCoffee favorite follows the drink saved on the machine. Tap once to select, then again to brew. The card hides the Melitta 2x toggle for these sources. The same editing and sorting controls work on both brands.

#### Melitta profiles and snapshots

For a standard recipe or a DirectKey button, tap once to select and again to start brewing. A recipe that is already selected in Home Assistant still needs a first tap on this card. Switching tabs or machines clears the selection. The card ignores another start while a brew request is pending, including starts from Freestyle and Sommelier. If the machine does not confirm the start, check it before repeating the request.

With an integration that reports the capability `supports_favorites`, every recipe and DirectKey tile shows a star. Starred drinks appear in the **Favorites** tab at the start of the profile bar and work across profiles; a machine holds up to eight favorites. The first tap on a favorite selects it, the second brews it (the `2x` tile brews two cups). Set `show_favorites: false` to hide the tab and the stars.

When the card loads and the list has at least one favorite, the Favorites tab opens first; otherwise the card opens on the current profile. After that, favorites added on another device do not switch the tab. If the last favorite is removed, its tab closes and the current profile is shown. With `show_profiles: false` there is no tab bar: the favorites then appear under their own heading above the DirectKey tiles.

Seeing the favorites needs read access to the machine's entities, changing and brewing them needs control access; administrator rights are not required.

Each favorite shows its drink name and, above it, a caption line. By default the caption is the profile name of a DirectKey favorite; recipe favorites have none. Use the edit button below the tiles to switch to edit mode. There you can drag a tile onto another tile with mouse or touch to move it, and tap the pencil on a tile to open a dialog with a custom **Name** and **Caption** (up to 40 characters each). An empty field falls back to the automatic text, which the dialog shows as a placeholder, and **Hide caption** removes the caption line. Nothing is brewed in edit mode: the other drink tiles are locked, too, and the `2x` tile stays in place. If the list changes on another device while you drag, the drag is cancelled. Tap the button again or switch to a profile to leave edit mode.

When a favorite's recipe, including its bean selection, was changed at the machine since it was starred, a hint appears next to the tile; tap it to save the current state as the favorite. The tile itself still brews. For DirectKey favorites the bean selection is only compared if the integration reports it (attribute `directkey_blends`). If the recipe or profile of a favorite does not exist on the machine, its tile is dimmed and cannot be brewed; tap the hint to remove it. A favorite whose recipe could not be read when it was added shows **Save current state** instead, and its tile saves the state rather than brewing until that is done. If a favorites action fails (for example the list is full, the machine is off or the favorite was removed on another device), a localized message appears above the tiles.

## Localization

The card ships with **29 languages**, mirroring the language list of the integration: Bulgarian, Bosnian, Czech, Danish, German, Greek, English, Spanish, Estonian, Finnish, French, Croatian, Hungarian, Italian, Lithuanian, Latvian, Macedonian, Norwegian Bokmål, Dutch, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Serbian, Swedish, Turkish and Ukrainian.

The UI language follows your Home Assistant profile setting and switches on the fly. Regional variants fall back to the base language, then to English. Translation files live in [`src/localize/languages/`](src/localize/languages/) — corrections and new languages are welcome (every file must contain the same keys as `en.json`; CI enforces this).

## Requirements

- [Melitta Barista Smart](https://github.com/dzerik/melitta-barista-ha) integration installed and configured

## Development

```bash
npm install
npm run build     # Production build (minified, with source map)
npm run dev       # Watch mode for development
npm test          # Unit tests (vitest)
```

See [CHANGELOG.md](CHANGELOG.md) for the release history.

## Disclaimer

This project is an independent, open-source, non-commercial Lovelace card created for personal and home automation purposes. It is **not affiliated with, endorsed by, or connected to Melitta Group Management GmbH & Co. KG** or any of its subsidiaries.

"Melitta", "Barista T Smart", "Barista TS Smart", and the Melitta logo are registered trademarks of Melitta Group Management GmbH & Co. KG. All product names, logos, brands, and graphical assets are the property of their respective owners and are used here solely for identification and interoperability purposes.

This software is not intended for commercial use or the generation of revenue. See [NOTICE](NOTICE) for full legal details.

## License

[MIT](LICENSE)
