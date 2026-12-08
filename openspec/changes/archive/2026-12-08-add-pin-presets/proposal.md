## Why

A GM who fills a map with pins places many pins of one kind: forty towns, ten dungeons. Today every new pin gets the plugin-wide default style. To give pins another icon and colour, the user types the glyph and the hex colour into the properties form for each pin, one at a time. The only shortcut is to change the global default, which restyles every pin on every map.

## What Changes

- A map can hold named **pin presets**: a name and a pin style (glyph, colour, shape, size; any subset). A pin can reference one preset by id. The pin's own `style` still wins field by field, so a pin can be a one-off exception.
- A **preset library** in the plugin settings holds presets that any map can use. A library preset is **copied into the map** when it is first used. The map stays self-contained, and a shared map renders the same on every machine. A map preset records the library preset it came from (`from`).
- **Toolbar:** Pin mode has a preset dropdown, with this map's presets and then the library's presets that this map does not have yet. Every pin placed takes the chosen preset.
- **Properties form:** a pin has a Preset dropdown. **Save as preset** turns a styled pin into a preset (name, and scope: this map, the library, or both).
- **Preset manager:** rename, edit, and delete a map's presets. Deleting a preset that pins use asks whether to copy its style onto those pins or leave them unstyled.
- **Update from library:** a map preset that differs from its library original shows a badge. The user can update it (style only, never the name), update all, or keep it. **Save to library** sends a map preset's style the other way.
- A setting can copy the whole library into every new map. It is off by default.
- **BREAKING:** the `.map` format moves to **version 2**. This is the first real migration. A v1 file opens and is saved as v2. An older plugin refuses a v2 file with its existing "upgrade the plugin" message and does not modify it. This reverses the "version stays 1" rule that `add-distance-scale` used for `scale`, because presets change what a pin means, not only what a map may hold.
- Not included: presets for labels, regions and paths, reordering presets, detaching a preset from its library original, updating many maps at once from the library, and any per-pin check in **Find broken pins**.

## Capabilities

### New Capabilities

- `pin-presets`: map presets and their use on pins, the preset library, copy-on-use, update from and save to the library, and seeding new maps.

### Modified Capabilities

- `map-file`: format version 2 with the v1 to v2 migration, the optional `pinPresets` list, the pin's `preset` reference, and canonical key order.
- `plugin-settings`: the preset library and the seed toggle in the settings, and the style resolution order gains the preset layer.

## Impact

- `src/core/schema.ts`, `parse.ts`, `serialize.ts`, `style.ts`, `features.ts`, `document.ts`, `create.ts`, `newMap.ts`, `properties.ts`, and new `presets.ts` and `presetLibrary.ts`, all with tests.
- `src/obsidian/settings.ts`, `settingsTab.ts`, `styleOverrides.ts`, `mapView.ts`, `panelView.ts`, `newMapCommand.ts`, and new modals for Save as preset, the manager, the delete choice and the update comparison.
- `src/ui/toolbar.ts`, `propertiesForm.ts`, `featureRenderer.ts` (missing-preset marker), `styles.css`, `test/mocks/obsidian.ts`, test-vault fixtures, README and `docs/reference.md`.
- Maps saved by this version cannot be opened by older plugin versions. The README and release notes must say so.
- No new dependencies. The rename listener is unchanged.
