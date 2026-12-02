## Why

TTRPG maps are used to answer "how far is it from A to B?", such as travel days, spell ranges and supply lines. Today a map has no notion of real distance, so a GM has to measure by eye. GitHub issue #3 asks for a map scale and a way to measure along a path. Settling the stored scale now matters, because later features (fog of war, overlays) will build on the file format.

## What Changes

- A `.map` file MAY carry an optional `scale`: a unit label and how much of that unit one image pixel covers. A map without it behaves exactly as today.
- A **Measure** mode in the toolbar, with a panel hanging from it: click to lay down points along a route; the panel shows the last segment and the total. The route is never saved and creates no feature.
- A map without a scale is not measured: choosing Measure goes straight to setting one.
- **Set scale**: draw a line between two points of known separation, then enter the real distance and a unit. A second way, typing "the map's width is N units", sets the same value.
- The scale is a map edit: it goes through the document, is undoable, is saved in the file, and is refused while the view is locked, and its buttons are shown disabled. Measuring (on a map that has a scale) works while locked.
- Older plugin versions reject a file that has a `scale` (their schema is strict). Files without one are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `map-file`: adds the optional `scale` field, its validation, and its place in canonical serialization.
- `map-editing`: adds the Measure mode, the Set scale action, and how both behave under the lock.

## Impact

- `src/core/schema.ts`, `serialize.ts` (field and key order), a new pure `src/core/measure.ts` (distance, calibration, formatting) with tests.
- `src/core/document.ts`: an operation to set or clear the scale, undoable.
- `src/ui/toolbar.ts` and a new measure layer in `src/ui/`; `src/obsidian/mapView.ts` wires the mode, the readout and the set-scale dialog.
- `styles.css` (scoped under `.mythical-map-view`), README and `docs/reference.md`.
- No new dependencies. Map version stays 1.
