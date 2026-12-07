<!--
Bead conventions (for loop + beads implementation). Same rules as add-map-core-v1.
- Epic bead: "add-pin-presets: Pin presets and a preset library". Skip it in `bd ready`; work only on its children.
- Each `X.Y` task is exactly one bead. Bead title = "X.Y <task title>". Bead description = "OpenSpec change add-pin-presets, task X.Y. See design.md and specs/<capability>/spec.md."
- `Depends:` lists the beads that must be closed first (use `bd dep add`). A bead is ready when all its dependencies are closed. `none` means the epic only.
- `Accept:` lists the acceptance criteria. Every bead ALSO requires `npm run check` (tsc + eslint + vitest + production build) to pass.
- `Spec:` names the spec file and the requirements the bead covers. The spec wins over the code; if the spec is wrong, stop and report.
- `Verify: auto` means automated tests cover the acceptance criteria, and a loop may close the bead itself (label `verify-auto`).
- `Verify: manual` means a human must run the listed checklist in `test-vault/`. A loop finishes the code, then labels the bead `needs-human-verify` (and `verify-manual`) and leaves it open; it never closes the bead itself.
- One commit per bead, message `<X.Y> <bead title> (<bead id>)`. When a bead closes, tick its checkbox here.
- Order that can run in parallel: 1.2, 1.3 and 1.4 after 1.1; 2.2 and 2.1 after the core beads they name; 3.2 and 3.4 after 2.2.
-->

## 1. Core: file format and logic (pure TypeScript, no obsidian or leaflet imports)

- [x] 1.1 Map schema v2: `pinPresets` and `pin.preset` (`core/schema.ts`)
  - Depends: none
  - Spec: map-file "Feature model", "Pin presets in the file"
  - Accept: `CURRENT_VERSION` is 2; `pinPresetSchema` is `{ id, name (non-empty), from? (string), style? (pinStyleSchema) }`; the document schema takes an optional non-empty `pinPresets` array; the pin schema takes an optional `preset` string; a cross-check rejects duplicate preset ids with an error naming the id; a `preset` that names no entry is NOT an error; types `PinPreset` and `PinPresetStyle` are exported; existing tests that assert version 1 are updated; tests cover each map-file scenario (valid presets, duplicate ids, invalid colour, empty name, unknown preset reference loads)
  - Verify: auto
- [x] 1.2 Migration v1 to v2 and canonical serialization (`core/parse.ts`, `core/serialize.ts`)
  - Depends: 1.1
  - Spec: map-file "Versioning and migration", "Pin presets in the file", "Map scale"
  - Accept: `MIGRATIONS[1]` exists and changes only `version`; a v1 text parses to a v2 model with every feature unchanged; version 3 and `future-version.map` (99) still fail with the upgrade message; `stringifyMap` writes `version: 2`, puts `pinPresets` after `viewport` and before `features`, orders preset keys `id, name, from, style` and pin keys with `preset` placed after `link`, and omits `pinPresets` when empty or absent; property test `stringify(parse(stringify(m))) === stringify(m)` includes maps with presets; a map with no presets serializes exactly as a v2 map did before apart from `version`; the `scale` doc comment that says the version stays 1 is corrected
  - Verify: auto
- [x] 1.3 Style resolution with presets (`core/style.ts`)
  - Depends: 1.1
  - Spec: plugin-settings "Style resolution order"
  - Accept: `resolveStyle` takes an optional preset lookup `(id) => PinStyle | undefined` and resolves pins as override, pin `style`, preset style, plugin default (design D4); an unknown preset id resolves as no preset; labels, regions, paths and folders are unchanged; tests cover partial style, preset fills the gaps, override beats preset, missing preset, and that the feature is not mutated
  - Verify: auto
- [x] 1.4 Preset functions (`core/presets.ts`)
  - Depends: 1.1
  - Spec: pin-presets "Map presets", "Manage map presets"
  - Accept: pure, immutable `addPreset(map, { name, style, from? })` (new id from `newId` over the map's preset ids, appended), `replacePreset`, `removePreset(map, id, "bake" | "unset")` (bake copies the preset style under each pin's own style and clears `preset`; unset only clears `preset`), `presetUsage(map, id)`, `findPreset`, and `presetStyleLookup(map)`; each returns `{ ok, map }` or `{ ok: false, error }` like `features.ts`; removing the last preset deletes the `pinPresets` key; tests cover bake, unset, rename, usage count and an unknown id
  - Verify: auto
- [x] 1.5 Document ops: `upsertPreset`, `deletePreset`, `batch` (`core/document.ts`, `core/features.ts`)
  - Depends: 1.4
  - Spec: pin-presets "Map presets" (lock, undo, one step)
  - Accept: the `Op` union gains `upsertPreset`, `deletePreset` (with `mode`) and `batch` (design D5); `batch` applies its ops in order to the immutable map, pushes ONE undo snapshot and emits one change, returns the id of the first inserted feature, and applies nothing when any step fails; every op is refused when locked and returns the lock error; `FeaturePatch` can set a pin's `preset` and clear it with `undefined`; tests cover undo of a batch in one step, a failing step applies nothing, a locked refusal for each new op, and set and clear of `preset` through `update`
  - Verify: auto
- [x] 1.6 Library logic (`core/presetLibrary.ts`)
  - Depends: 1.4, 1.5
  - Spec: pin-presets "Update from library", "Save to library", "Preset library"
  - Accept: type `LibraryPreset { id, name, style }`; `libraryStatus(preset, library)` returns `none`, `missing`, `same` or `differs` comparing only stored fields, ignoring key order (design D7); `differingPresets(map, library)`; `useLibraryPreset(map, library, libraryId)` returns the existing map preset whose `from` matches, else an `upsertPreset` op with a new map id, the library name and style and `from`; `updateFromLibrary(map, library, presetId)` (style only, keeps name and `from`) and `updateAllFromLibrary` as ops; `saveToLibrary(library, preset)` returns the new library (replace style when `from` names an entry, else add an entry with a new id) and the `from` to set; `seedPresets(library)` returns presets with new ids and `from`; tests cover each status, reuse instead of a duplicate, update keeps the name, push to an existing and to a new entry, and that `from` is never cleared
  - Verify: auto
- [x] 1.7 Place a pin with a preset; save a pin as a preset (`core/create.ts`, `core/presets.ts`)
  - Depends: 1.5, 1.6
  - Spec: pin-presets "Choose a preset when placing pins", "Save a pin's style as a preset"
  - Accept: `createFeatureOp` takes an optional preset choice (a map preset id, or a library id with the library) and returns an `insert` op with `preset` set and no `style`, or a `batch` of `upsertPreset` and `insert` for a library choice not yet in the map; with no choice it returns what it returns today; labels ignore the choice; `savePinAsPreset(map, pinId, name)` returns a `batch` that adds a preset holding the pin's own style laid over its current preset style (no defaults, no overrides) and updates the pin (`preset` set, `style` cleared), and refuses a pin with no style and no preset or an empty name; tests cover each pin-presets scenario for these two functions
  - Verify: auto
- [x] 1.8 New map with presets (`core/newMap.ts`)
  - Depends: 1.1, 1.6
  - Spec: pin-presets "Add the library to new maps"
  - Accept: `newMapDocument(image, presets?)` includes `pinPresets` only when the list is non-empty and the version is 2; the document passes `validateMap`; tests cover with and without presets
  - Verify: auto

## 2. Settings and style wiring (Obsidian layer)

- [ ] 2.1 Settings: library and "Add the library to new maps" (`obsidian/settings.ts`)
  - Depends: 1.6
  - Spec: plugin-settings "Settings tab"
  - Accept: `MythicalMapsSettings` gains `presetLibrary: LibraryPreset[]` (default empty) and `seedNewMaps: boolean` (default false); `mergeSettings` keeps valid entries, repairs or drops an entry with a bad id, empty name or bad style field, drops duplicate ids, and never throws; `settingsVersion` handling is unchanged; tests cover defaults, a valid library, an invalid entry and a duplicate id
  - Verify: auto
- [ ] 2.2 Resolver and renderer use map presets (`obsidian/styleOverrides.ts`, `ui/featureRenderer.ts`, `styles.css`)
  - Depends: 1.3
  - Spec: plugin-settings "Style resolution order"; map-file "Feature model"; pin-presets "Set a pin's preset in the form" (missing preset)
  - Accept: `createStyleResolver` passes the current map's preset lookup to `resolveStyle`, so a preset edit redraws every pin that uses it; a pin with an unknown preset id draws with its own style and the defaults and shows no error; the renderer is still re-rendered from the model only; tests cover a preset edit and a missing preset
  - Verify: auto
- [ ] 2.3 "New map from image" adds the library when the setting is on (`obsidian/newMapCommand.ts`)
  - Depends: 1.8, 2.1
  - Spec: pin-presets "Add the library to new maps"
  - Accept: with `seedNewMaps` on and a non-empty library the written file has the presets with `from`; otherwise it has no `pinPresets`; the file is written with `stringifyMap`; tests with the mock vault cover both settings
  - Verify: auto
- [ ] 2.4 Settings tab: preset library editor and toggle (`obsidian/settingsTab.ts`)
  - Depends: 2.1
  - Spec: pin-presets "Preset library"; plugin-settings "Settings tab"
  - Accept: the tab lists library presets with add, rename, edit (glyph with the existing icon suggestions, colour with the existing picker, shape, size) and delete; deleting changes no map; the "Add the library to new maps" toggle persists; an invalid colour shows an inline error and is not saved; DOM tests with the mock cover add, rename, delete and the toggle
  - Verify: auto

## 3. Using presets in the map view

- [ ] 3.1 Toolbar preset dropdown and placement (`ui/toolbar.ts`, `obsidian/mapView.ts`)
  - Depends: 1.7, 2.1, 2.2
  - Spec: pin-presets "Choose a preset when placing pins"
  - Accept: in Pin mode the toolbar shows a dropdown with "No preset", this map's presets in order, then a "Library" group of library presets not yet used by the map (a library preset whose id is the `from` of a map preset is hidden); the choice is view state only, defaults to none, is not saved, and falls back to none if its preset is deleted; picking writes nothing; a click, Shift-click and "Add pin here" place the pin with the choice through `MapDocument.apply()` (one undo step, including a library preset's copy); the dropdown is usable while locked but placement is refused as it is today; tests cover each scenario in the requirement
  - Verify: auto
- [ ] 3.2 Properties form: Preset field (`core/properties.ts`, `ui/propertiesForm.ts`)
  - Depends: 1.5, 2.2
  - Spec: pin-presets "Set a pin's preset in the form"
  - Accept: a pin's form has a Preset dropdown (None, the map's presets, and "Missing preset (id)" when the reference is dangling) that sets or clears `preset` with an `update` op and does not touch `style`; the glyph, colour, shape and size placeholders and the swatch show the preset's value, else the default; the control is disabled with a reason while locked; one undo step per change; tests cover apply, clear, placeholder, missing preset and lock
  - Verify: auto
- [ ] 3.3 Save as preset dialog (`obsidian/savePresetModal.ts`, `ui/propertiesForm.ts`)
  - Depends: 1.7, 2.1, 3.2
  - Spec: pin-presets "Save a pin's style as a preset"
  - Accept: a "Save as preset" button on a pin's form (disabled with a reason for a pin with no style and no preset, and while locked for the map scopes) opens a modal with a name and a scope (this map, the library, both); an empty name does not save and says a name is needed; "this map" runs `savePinAsPreset`; "library" adds a library entry and writes no map edit; "both" adds the library entry and sets `from` on the new map preset; tests cover each scope and the empty name
  - Verify: auto
- [ ] 3.4 Preset manager: list, rename, edit, delete (`obsidian/presetManagerModal.ts`, `obsidian/deletePresetModal.ts`, `obsidian/panelView.ts`)
  - Depends: 1.5, 2.2
  - Spec: pin-presets "Manage map presets"
  - Accept: a button in the panel header and a command open the manager for the current map; each row shows name, glyph, colour, shape and size controls, the usage count and the library status; edits are `upsertPreset` ops (one undo step each); delete asks bake or unset only when `presetUsage` is above 0 and uses `deletePreset`; all controls are disabled with a reason while locked; the manager is built in the view's `ownerDocument`; tests cover rename, edit, both delete modes, an unused delete and lock
  - Verify: auto
- [ ] 3.5 Update from library, Save to library, differ count (`obsidian/presetManagerModal.ts`, `obsidian/presetCompareModal.ts`, `obsidian/panelView.ts`)
  - Depends: 1.6, 2.1, 3.4
  - Spec: pin-presets "Update from library", "Save to library"
  - Accept: a row with status `differs` shows a badge, **Update** (opens a modal with both styles side by side and Update or Keep; Update runs the `updateFromLibrary` op) and **Save to library**; `missing` shows "Not in library" and offers no Update; **Update all** asks once with the names and applies one `batch`; the panel header shows the count of differing presets with no popup or notice and updates when the library or the map changes; saving to the library edits settings only and is allowed while locked; tests cover the badge, Update, Keep, both-sides-changed display, missing, Update all in one undo step, push to an existing and a new entry, and the count
  - Verify: auto
- [ ] 3.6 Test vault fixtures for presets
  - Depends: 1.2
  - Spec: all three specs (fixtures for the manual check)
  - Accept: `test-vault/Maps/` gains `presets.map` (v2, three presets, 12 pins using them, one pin with its own colour, one pin with a dangling `preset`, one preset whose `from` has a differing library entry, one whose `from` has no library entry); `v1-for-migration.map` (v1, with pins, no presets); a note `test-vault/Presets.md` listing the library values to enter in the settings tab; a script or notes step that writes a matching `presetLibrary` into the test vault's plugin `data.json` is optional; a test parses every new fixture and checks the expected counts
  - Verify: auto
- [ ] 3.7 Check presets by hand in the test vault
  - Depends: 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6
  - Spec: pin-presets, map-file, plugin-settings
  - Accept: a human runs this checklist in `test-vault/` with `npm run dev`, with no console errors: (1) open `v1-for-migration.map`, confirm it loads and the file on disk is still `version: 1`, then move a pin and confirm the saved file is `version: 2` with nothing else changed; (2) open `future-version.map` and confirm the upgrade message; (3) in settings add three library presets, with the icon suggestions and the colour picker, and confirm an invalid colour is refused; (4) open an empty map, choose a library preset in Pin mode, place five pins, then undo once and confirm the last pin goes (and, after undoing the first pin, the copied preset goes with it); (5) place pins with a map preset by click, Shift-click and "Add pin here"; (6) in the form change a pin's preset, give one pin its own colour, then edit the preset in the manager and confirm all pins except the own-colour pin change; (7) save a hand-styled pin as a preset for this map, then for both, and confirm `from` in the file; (8) delete a used preset with each of bake and unset and undo each; (9) open `presets.map` and confirm the differing badge, the count in the panel, the compare dialog, Update, Keep, Update all, and "Not in library"; (10) confirm the dangling pin shows "Missing preset" and keeps it in the file after a save; (11) lock the map and confirm every preset control is disabled with a reason while the toolbar dropdown and the library settings still work; (12) create a new map with the "Add the library" setting on and off; (13) open a pop-out window and confirm the dropdown and the manager work there
  - Verify: manual

## 4. Docs

- [ ] 4.1 Document presets (README, `docs/reference.md`, release notes)
  - Depends: 3.5
  - Spec: pin-presets, map-file "Versioning and migration"
  - Accept: the README and `docs/reference.md` describe map presets, the library and copy-on-use, Update from library and Save to library, "Add the library to new maps", the missing-preset marker, and that format version 2 cannot be opened by older plugin versions; the release notes say the same in plain words; the `.map` format reference lists `pinPresets`, `pin.preset` and the v1 to v2 migration; the reference's scale section no longer says the version stays 1
  - Verify: auto
