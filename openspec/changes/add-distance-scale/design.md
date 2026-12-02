## Context

The frame is LegendKeeper-compatible: a position is `[lat, lng]` in `CRS.Simple`, and `posToPixel` converts it to an image pixel using the native zoom (`frame.ts`). Because the frame is linear, distances are Euclidean in image pixels. The image's pixel size is fixed in the file, so a per-pixel scale does not depend on the zoom the map happens to be viewed at or on the native zoom level. The schema uses `z.strictObject`, and every edit goes through `MapDocument.apply()`, which enforces the lock and keeps undo.

## Goals / Non-Goals

**Goals:**
- Store one real-world scale per map, in the file, in a form that is exact and zoom independent.
- Measure a multi-segment route with a live readout, without writing anything.
- Make setting the scale quick: by calibrating against a known distance on the image.

**Non-Goals:**
- Saved or named measurements, or measurement features in the feature tree.
- Travel time, speed, or terrain-dependent costs.
- Non-linear scales, or different scales in different parts of one map.
- Reading a scale from LegendKeeper (no integration).

## Decisions

**D1. Store `scale: { unit, perPixel }`.** `perPixel` is how many `unit`s one image pixel covers (a positive finite number); `unit` is a non-empty label (`"mi"`, `"ft"`, `"km"`, free text allowed). Alternatives: store two points and a distance (keeps the calibration, but is redundant once used and is awkward to edit), or store distance per map width (breaks if the image is replaced by one with a different size). `perPixel` is the one number every method reduces to. The file never records how it was set.

**D2. No version bump; the field is optional.** Bumping to version 2 would make every saved map unreadable by older plugins. As an optional field, only maps that use it are affected: an older plugin refuses such a file with its validation error and does not modify it. Maps without `scale` stay byte-identical when saved. Serialization puts `scale` after `image` and before `viewport`.

**D3. Pure `core/measure.ts`.** `routeLength(points, perPixel?)` converts each position with `posToPixel` and sums segment lengths. `scaleFromCalibration(a, b, distance, unit)` gives `perPixel`; `scaleFromWidth(width, distance, unit)` is the second way. `formatDistance(value, unit)` picks sensible precision (`12.4 mi`, `830 ft`), and pixels when there is no scale. Core stays free of `leaflet` and `obsidian`, with tests for every export.

**D4. Measure is a toolbar mode that never touches the model.** The route lives in the view as a small Leaflet layer in an own pane above the features. A click adds a point; Backspace removes the last; Enter, double-click or leaving the mode ends it; Escape clears it. The readout (last segment and total) shows in the view. Alternative: save routes as `path` features; rejected because the request is read-only and the tree would fill with throwaway lines. The route is not in undo history because it is not in the model.

**D5. Set scale is a two-step calibration in the same layer.** The user picks "Set scale" (readout button and a command), clicks two points, then a small dialog asks for the real distance and unit (unit has presets and free text). A second field on the dialog sets it from the map's full width instead. The result is one `setScale` operation on the document, so it is undoable, saved, and refused while locked. Clearing the scale is the same operation with no value.

**D6. Lock.** Measuring is not an edit and works while locked. Setting or clearing the scale is an edit and is refused while locked, with the existing lock message.

## Risks / Trade-offs

- [Older plugins reject maps with a scale] → documented in the README and `docs/reference.md`; the release notes say so.
- [Calibration is only as exact as the clicks] → the two points snap to nothing; zoom in for accuracy, and show the number entered next to the measured pixels so it can be redone.
- [Pixel sizes of different images vary] → perPixel is tied to the image in the file; replacing the image path with a different-sized image keeps the number but changes the meaning. Out of scope: the plugin has no image replacement flow.
- [Map units differ in real life (flat map, no projection)] → accepted: the scale is linear, and says nothing about curvature.

## Migration Plan

None. The version is unchanged and existing files parse and serialize identically. To roll back, remove the `scale` key.

## Open Questions

- Should the toolbar show an always-visible scale bar on the map? Left for a follow-up; the readout is enough for v1 of this feature.
