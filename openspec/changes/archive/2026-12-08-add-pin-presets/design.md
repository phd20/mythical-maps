## Context

A pin has an optional `style` (`iconGlyph`, `iconColor`, `iconShape`, `iconSize`). `resolveStyle` in `core/style.ts` merges, per field: a frontmatter override, the pin's stored style, then the plugin's default pin style (`settings.defaultPinStyle`). A new pin stores no style (`createFeatureOp`). The only way to give many pins one look is to type the values into each pin's form, or to change the global default.

Constraints from the project rules:

- The `.map` file is the only source of map data, and `core/` imports neither `obsidian` nor `leaflet`.
- Every edit goes through `MapDocument.apply()`, which enforces the lock and keeps whole-map undo snapshots.
- The schema is `z.strictObject`. `migrate()` and `MIGRATIONS` exist in `parse.ts` but are empty. `CURRENT_VERSION` is 1, and `add-distance-scale` added `scale` without a bump.
- A field that does not resolve is shown as broken and is never cleared (as for a pin's `link`).

## Goals / Non-Goals

**Goals:**
- Style many pins at once, and restyle them later by editing one preset.
- Reuse a look across maps through a library, without making a map depend on the library to render.
- Keep a map's presets in sync with the library on request, never silently.
- Leave a map without presets byte-identical to a v2 map today, apart from `version`.

**Non-Goals:**
- Presets for labels, regions and paths. The schema key is `pinPresets`, so other kinds can be added later without a rename.
- Reordering presets; detaching a preset from its library original.
- Updating many maps from the library in one action (the vault-wide rewrite is a separate feature).
- Reading presets from note frontmatter. Frontmatter overrides stay as they are and still win.

## Decisions

**D1. Version 2, and the first migration.** `CURRENT_VERSION` becomes 2. `MIGRATIONS[1]` returns the document unchanged; `migrate()` already sets `version`. A v1 file parses and the next save writes v2. A file with a version above 2 still fails with the "upgrade the plugin" message. Alternative: keep version 1 with an optional field, as `scale` did. Rejected: an old plugin would open a v1-labelled file, drop or reject `pinPresets` and `preset`, and could save the file without them, so pins would lose their look. A version bump makes the older plugin refuse the file, which is safe. The cost is that one save makes a map unreadable by old plugins, and the README and release notes say so. `future-version.map` in the test vault (version 99) stays valid as the failure fixture.

**D2. `pinPresets` is an ordered array, not a map keyed by id.** Each entry is `{ id, name, from?, style }`. An array keeps the user's order for dropdowns with no rank field, serializes deterministically, and matches how `features` is stored. New presets are appended. `style` is a `pinStyleSchema` and may hold any subset of its fields, so an unset field falls through to the default. `id` uses the same 8-character id pattern as features and is generated with `newId` over the map's preset ids. `from` is a library preset id; it is never validated against the library, since the map must load without it. Canonical key order: `id`, `name`, `from`, `style`. The document key order puts `pinPresets` after `viewport` and before `features`. A map with no presets omits the key.

**D3. A pin references a preset with `preset: <id>`.** The pin's own `style` stays and wins per field. Validation rejects duplicate preset ids and an empty `name`. It does **not** reject a `preset` that names no entry: a hand edit or a merge conflict must not make the whole file unreadable, and the project rule says an unresolved reference is shown as broken, not cleared. The renderer draws such a pin with the default style, and the properties form shows the id as a missing preset (D10).

**D4. Resolution gets one layer.** For a pin the order is: frontmatter override, the pin's `style`, the pin's preset style, the plugin default. `resolveStyle` takes an optional lookup `(id) => PinStyle | undefined` (not the whole map), so `core/style.ts` stays small and `createStyleResolver` passes the lookup for the current map. The existing `merge` helper is applied once more. Alternative: copy the preset style onto each pin. Rejected: editing a preset would then not restyle its pins, which is the main reason to have presets.

**D5. New ops, and a `batch` op.** Added to the `Op` union: `upsertPreset` (add or replace by id), `deletePreset` (with `mode: "bake" | "unset"`), and `batch` (a list of ops applied in order, producing **one** undo snapshot and refused as a whole if any step fails or if the map is locked). Using a library preset for the first time needs "add preset, then insert pin"; deleting with `bake` needs "update pins, then delete preset"; "Update all" needs many upserts. Without `batch`, each of these would be several undo steps, and undoing the pin would leave an orphan preset. `apply` returns the id of the first inserted feature, so the view can select the new pin. Preset logic itself stays in pure functions in `core/presets.ts` (`addPreset`, `replacePreset`, `removePreset`, `presetUsage`); `document.ts` only dispatches. `FeaturePatch` must be able to set and clear `preset` (`update` already removes a key whose value is `undefined`).

**D6. The library lives in `data.json`, as copies.** `settings.presetLibrary` is an array of `{ id, name, style }` with ids from `newId`. `mergeSettings` stays defensive: an entry with a bad id, name or style field is dropped or repaired like the other settings. A library preset is never read while rendering. It is read only when the user places a pin with it, opens the manager, or seeds a new map. So a map renders the same with any library, and a shared map carries its own presets. When a library preset is used in a map, the plugin adds a new map preset with a **new map id**, the library's name and style, and `from` set to the library id. If the map already has a preset with that `from`, it is reused and nothing is added. Alternative: a live reference to the library. Rejected: it breaks "the map is the only source", gives dangling references on another machine, and creates id collisions between the two scopes.

**D7. Update from library is a value comparison.** `libraryStatus(preset, library)` returns `none` (no `from`), `missing` (`from` names no library entry), `same`, or `differs`. `same` compares only the defined fields of the two styles, so key order and an explicit default value do not matter beyond equality of the stored fields. There is no revision counter and no timestamp, so there is nothing to drift. **Update** copies the library `style` onto the map preset and leaves `name` and `from` alone. Update changes every pin that uses the preset, because pins hold a reference. **Save to library** is the reverse: it copies the map preset's `style` onto the library entry named by `from`; with no `from` (or `missing`) it creates a library entry with a new id, the preset's name and style, and sets `from` on the map preset. Neither direction ever clears `from`. When both sides changed, the compare dialog shows both styles side by side and the user chooses; the plugin does not merge. A `missing` `from` offers no update and is not cleared.

**D8. Active preset is view state, not file state.** The toolbar dropdown sets an in-memory `activePreset` for that view (a map preset id, or a library id not yet in the map, or none). Picking a library entry **does not write**: the preset is copied into the map at the first placement (D6, in one `batch` with the insert). The choice is not saved and does not survive closing the view. Default is none, so a pin without a preset behaves as today. If the active map preset is deleted or its library original has not been copied, the dropdown falls back to none.

**D9. "Save as preset" stores the pin's own style, not the resolved one.** The new preset gets the pin's current preset style (if it has one) overlaid with the pin's own `style`. It does not take plugin defaults or frontmatter overrides, since freezing those into a preset would be surprising. One `batch` adds the preset and updates the pin: `preset` set, `style` cleared. A pin with no style and no preset cannot be saved (the button is disabled with a reason). The dialog asks for a name and a scope: this map, the library, or both; "both" sets `from`.

**D10. Form, manager and dialogs.** The form gets a Preset dropdown for pins (None, this map's presets; a missing id shows as "Missing preset (id)" and stays selected until changed). The glyph, colour, shape and size fields keep their placeholder, which now shows the preset's value instead of the default, so the user sees what a blank field means. The manager is an Obsidian `Modal`, opened from a button in the panel header and by a command. Per map preset: name, the four style fields, number of pins using it, library status badge, Update, Save to library, Delete. A footer has "Update all" for every `differs` preset, one confirmation listing names. The panel button shows a quiet count of `differs` presets (like the broken-pin count), with no popup. Delete asks which of bake or unset when `presetUsage` is above 0 (as `deleteConfirmModal` does for features). The library is edited in the settings tab: add, rename, edit style, delete (deleting never changes any map).

**D11. Lock.** Every preset change (upsert, delete, update, save as preset, placing a pin) is an edit, so the lock refuses it at the model layer. The buttons are shown disabled with the reason as hover text, as in `add-distance-scale` D6. Choosing a preset in the toolbar and editing the library in settings are not edits to the map, so they work while locked.

**D12. Seeding new maps.** `newMapDocument(image, presets?)` takes optional presets. When `settings.seedNewMaps` is on, `newMapCommand` passes a copy of the whole library (new map ids, `from` set). With the setting off or the library empty, the new file has no `pinPresets` key. The default is off.

## Risks / Trade-offs

- [One save makes a map unreadable by older plugin versions] → the version bump makes the old plugin refuse cleanly, not corrupt; the README and release notes say it; no automatic mass migration, so a map changes only when the user saves it.
- [Library and map copies drift] → by design; the differs badge and the compare dialog make it visible and explicit; values are compared, so nothing needs to be kept in sync by hand.
- [A conflict when both sides changed] → no merge; the dialog shows both and the user picks.
- [A dangling `preset` renders with the default style] → the pin keeps its `preset` id, the form says it is missing, and restoring the preset (undo) restores the look.
- [A preset with only some fields set] → allowed and useful (a colour-only preset); the form shows what each unset field falls back to.
- [`batch` can hide a partial failure] → it is all or nothing: the first failing step returns its error and nothing is applied; tests cover this.
- [Two copies of the same library preset in one map] → prevented in D6 by reusing the map preset whose `from` matches; a user can still create a second manually, which is allowed.

## Migration Plan

- `CURRENT_VERSION` 1 → 2 and `MIGRATIONS[1]` land with the schema bead. Tests cover: a v1 text parses to a v2 model and serializes with `version: 2`; a v2 text round-trips byte-identically; version 3 still fails with the upgrade message.
- Existing v1 fixtures in `test-vault/` stay v1 on disk so the migration can be checked by hand; new fixtures cover presets (v2).
- Rollback: a v1-only plugin cannot open a v2 file. A user who needs to roll back must restore the `.map` file from version control or a backup. There is no downgrade command, and none is planned.

## Open Questions

- None blocking. Possible later work: label, region and path presets; detaching from the library; a vault-wide "update all maps from the library"; a preset check in **Find broken pins**.
