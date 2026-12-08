# Mythical Maps reference

Details of features, settings, the file format and known limits. New to the plugin? Start with the [README](../README.md).

## Features in detail

- **Create a map.** Run **New map from image** from the command palette with an image file active, or right-click an image in the file explorer. It creates `<image name>.map` next to the image (`<name> 1.map`, `<name> 2.map` and so on if the name is taken), sized to the image, and opens it. Supported images: png, jpg, jpeg, webp, gif, bmp, avif, svg.
- **Large images.** A still image over 8 megapixels is decoded once and kept ready while its map is open, so zooming doesn't stall after a pause. See [Map images](#map-images).
- **Navigate.** Mouse wheel and trackpad pinch zoom continuously around the pointer; drag pans; double-click and the zoom buttons zoom in animated steps. Zoom runs from the level that fits the whole image up to native zoom `z + 2`. The **Fit map to view** toolbar button refits.
- **Edit.** The toolbar has Select, Pin, Label, Region, Path and Measure modes. Pin and Label click a position. Region and Path draw vertices: a region needs at least 3 and a path at least 2, otherwise nothing is created. Shift-click, or the map context menu, adds a pin at that spot in any mode. New features go into the selected folder (or the root) as the last sibling. In Select mode, drag pins and labels, and drag, add or remove vertices of regions and paths. The feature panel (a tab in the right sidebar that follows the map you used last) shows the folder tree (drag to reorder or reparent, eye toggle to hide) and the selected feature's properties: name, link, style fields, label visibility, hidden flag and visibility range. The Icon field suggests icons as you type, and each colour field has a colour picker. The panel is added the first time you open a map; if you close it, the map tab's panel button or **Show map panel** brings it back. Delete or Backspace removes the selection; deleting a folder with descendants asks first.
- **Pin presets.** A preset is a named pin style (icon, colour, shape, size) stored in the `.map` file. A pin that references a preset takes its look from it, so changing the preset restyles every pin that uses it. In Pin mode the toolbar has a preset dropdown; each new pin (also from Shift-click and **Add pin here**) takes the chosen preset. The choice belongs to the open view and is not saved; it starts as **No preset**. The **Preset** field in a pin's properties sets or clears the reference, and a field the pin stores itself still wins over the preset. A pin that names a preset the map does not have shows **Missing preset (id)** in the field, draws with the plugin default, and keeps the reference. See [Pin presets](#pin-presets).
- **Measure.** The Measure mode lays a route of clicked points over the map and shows the last segment and the total in a panel that hangs from the toolbar. A map without a scale is not measured: choosing the mode starts setting one (an unlocked map) or says that a scale is needed (a locked one). Backspace removes the last point, Enter or a double-click ends the route, Escape clears it, and leaving the mode clears it. The route is view state only: it creates no feature, is not saved and is not in the undo history. In this mode a click on a pin or shape reaches the map, so a route can run from pin to pin. It works on a locked map.
- **Map scale.** The panel's **Set scale…** or **Change scale…** (or the **Set map scale** command) takes two clicks and then the real distance between those points and a unit; **Enter the map's width instead** takes the real width of the whole map. It is one undoable, saved edit and is refused while locked: the buttons are disabled then, and the command shows the locked notice. **Clear scale** removes it.
- **Lock.** The lock action in the view header (or **Toggle map lock**) refuses every create, edit, move, reshape, reorder and delete, enforced in the document model rather than only in the UI. Pan, zoom, hover and following links keep working. Lock state belongs to the open view: it is never saved in the file and each view starts unlocked.
- **Undo and redo.** Mod+Z and Mod+Shift+Z while the map view is active (not while a text field has focus), or the **Undo map edit** and **Redo map edit** commands. History is per open view, up to 200 steps, and is cleared when the file is reloaded from disk or another file is opened.
- **Saving.** A map is written only after you edit it. Edits are saved to the `.map` file through Obsidian's debounced save, in canonical form, and are flushed when the tab closes, the file is switched or Obsidian quits. A file that failed to parse or validate is never written to.
- **Live reload.** If the open file changes on disk (Claude, git, sync) and the view has no unsaved edits, the map re-renders in place and keeps its pan and zoom. With unsaved edits the local version is kept, a notice says the file changed, and the pending save wins (last write wins).

### Commands

| Command | Notes |
| --- | --- |
| New map from image | Available when the active file is an image; also on the file-menu of image files |
| Set current view as default | Saves the current centre and zoom as `viewport`; active map view only |
| Undo map edit / Redo map edit | Active map view with something to undo or redo |
| Set map scale | Active map view, unlocked. Switches to Measure mode and starts picking the two points; on a locked map it shows the locked notice |
| Toggle map lock | Active map view |
| Manage pin presets | Active map view. Opens the preset manager; the panel header has a palette button for the same |
| Find broken pins | Scans every `.map` file in the vault and lists pins whose note or heading is not found, grouped by map and saying which, with **Open map** (centres on and selects the pin) and **Relink…**. Shows "No broken pins" when clean |

### Links and the maps property

A pin's `link` is Obsidian linktext (no brackets, optionally `Note#Heading`), resolved the way a wikilink in the map file would be, so moving a note to another folder keeps the link working as long as the note name is unique. The feature panel has a fuzzy note picker that stores the shortest unambiguous linktext. Typing `#` after a note's name lists its headings (with **Whole note** first); a heading whose text is repeated in the note is stored with its parent headings (`Note#Market#Taverns`). The note is never modified. Choosing a note or heading for a pin that is unnamed (blank or "New pin") also names the pin after it. A block reference (`Note#^id`) can be typed by hand; the picker does not offer or create them.

- **Hover and click.** Hovering a linked pin triggers Obsidian's page preview (when the Page Preview core plugin is on). Clicking opens the note, honouring Obsidian's modifier keys for a new tab or split. In an edit mode, a click selects the pin instead.
- **Drill-down.** If a pin's linked note has a frontmatter list under the maps property (default `maps`) with links to `.map` files, the pin shows a "has map" indicator and its popup and context menu list **Open map: <name>** for each entry that resolves. Entries that don't resolve to a `.map` file are ignored silently. Example frontmatter: `maps: ["[[Westmarch.map]]", "[[Westmarch Sewers.map]]"]` (an alias after `|` is used as the displayed name).
- **Missing headings.** When the note resolves but the heading or block is not in it, the pin shows an orange warning badge. Hover and click go to the note itself, and **Relink…** opens the picker on that note's headings. Renaming a heading, in Obsidian or elsewhere, does not update pins. A hand-typed heading that never matched shows the same warning.
- **Per note, not per heading.** Pins linking to different headings of one note share its maps list and frontmatter style overrides.
- **Rename listener.** When a note, image or folder is renamed or moved inside Obsidian, every `.map` file that linked to it is rewritten atomically (`vault.process`): each affected pin `link` becomes the new shortest linktext and a matching `image.path` is updated. Nothing else in those files changes.
- **Broken links.** A link that does not resolve (for example the note was renamed outside Obsidian) is shown with a broken-link badge and a **Relink…** action in the pin's popup. The plugin never clears or deletes a link because it does not resolve. Use **Find broken pins** to review the whole vault.

Map links are not part of Obsidian's backlinks or graph.

### Style overrides

Off by default. When **Enable frontmatter style overrides** is on and a property name is configured, a linked pin takes its icon, colour or shape from the linked note's frontmatter instead of its stored style, for example a faction colour from `faction-color: "#AA2233"`. Only valid values count (`#RRGGBB` for colour, a known shape name, a non-empty icon name); anything invalid falls back to the pin's stored style. A one-element list is read as its single value. Overrides apply to linked pins only, never change the `.map` file, and update live when the note's frontmatter changes.

Each pin style field resolves in this order: valid frontmatter override, the pin's own stored style, the pin's preset, the plugin default. Other feature types skip the preset step: valid frontmatter override, stored style, plugin default.

### Pin presets

**Where they live.** A map's presets are in its `.map` file (`pinPresets`), so the map draws the same on any machine and in any vault. The library is a separate list of templates in the plugin settings (see [Settings](#settings)); a map never reads it to draw.

**Copy on use.** Choosing a library preset in the toolbar does not write anything. At the first pin you place with it, the plugin copies the preset into the map (a new id, the library's name and style, and `from` set to the library id) and adds the pin in one undo step. Later pins reuse that copy. The library entry then leaves the **Library** group of the dropdown, because the map has its own copy.

**Save as preset.** In a pin's properties, **Save as preset** asks for a name and where to save it: this map, the library, or both. The preset holds the pin's own stored style laid over its current preset's style. Plugin defaults and frontmatter overrides are not included. For the map, the pin then references the new preset and drops its own style in the same undo step, so it looks the same. The button is disabled for a pin that has no style and no preset. While the map is locked, the dialog offers only the library.

**The preset manager.** **Manage pin presets** (or the palette button in the panel header) lists each preset with name, icon, colour, shape and size controls, how many pins use it, and its library status. Every change is one undo step. Deleting a preset that pins use asks whether to copy its style onto those pins first (they look the same) or to leave them unstyled (they take the plugin default). Deleting an unused preset asks nothing. While the map is locked the controls are disabled and a reason shows.

**Update from library.** A map preset that has `from` is compared with its library entry by value. Its status is **Matches library**, **Differs from library** or **Not in library**. For a preset that differs, **Update** shows both styles side by side and then replaces only the map preset's style: its name and `from` stay, and the plugin never merges the two. **Keep** changes nothing. **Update all** asks once, with the names, and updates every differing preset in one undo step. Updates are refused while the map is locked. The panel header shows the number of differing presets as a small badge, with no popup. A preset whose library entry is gone has no Update and keeps its `from`.

**Save to library.** **Save to library** in the manager pushes a preset's style to the entry its `from` names (the entry keeps its name). Only the settings change, so it works on a locked map. A preset with no `from` adds a new library entry with its name and style and sets `from` on the preset, which is a map edit and so needs an unlocked map.

**New maps.** With **Add the library to new maps** on, **New map from image** copies every library preset into the new map, each with `from` set. With it off, or an empty library, the new map has no `pinPresets`.

## Settings

Settings are stored in the plugin's `data.json` and contain no map data. Invalid stored values fall back to the default.

| Setting | Default | Notes |
| --- | --- | --- |
| Maps property | `maps` | Frontmatter property listing a note's `.map` files (drill-down). Cannot be empty |
| Enable frontmatter style overrides | off | Master switch for the three properties below |
| Icon property | empty (disabled) | Frontmatter property read as a Lucide icon name |
| Colour property | empty (disabled) | Frontmatter property read as `#RRGGBB` |
| Shape property | empty (disabled) | Frontmatter property read as a pin shape |
| Default pin glyph | `map-pin` | Lucide icon name used when a pin stores none |
| Default pin colour | `#A7A7A7` | `#RRGGBB` |
| Default pin shape | `pin` | One of `pin`, `diamond`, `flag`, `marker`, `shield`, `circle`, `banner`, `arch`, `none` |
| Default pin size | `medium` | `medium` or `small` |
| Pin preset library | empty | Templates for pin presets: a name and any of icon, colour, shape and size, with a field left on **Default** when it is not set. Add, rename, edit and delete them in the tab. Deleting one never changes a map. The ids are made by the plugin |
| Add the library to new maps | off | When on, **New map from image** copies every library preset into the new map |

Defaults for other feature types are fixed (no settings): labels are `md`, `#FFFFFF` with a `#000000` outline; regions `#3B82F6`, fill opacity 0.3, solid fill and border; paths `#3B82F6`, width 3, solid, opacity 1.

## The `.map` file format

A `.map` file is pretty-printed JSON (2-space indent, trailing newline). The plugin always writes it in one canonical form: fixed key order, features sorted by `parentId`, then `rank`, then `id`, and coordinate pairs on one line. Loading a canonical file and saving it with no edits changes nothing, which keeps git diffs clean and makes the file safe for Claude or scripts to edit. Unknown keys are rejected, and a file that fails validation is shown with every issue and its JSON path and is never overwritten.

Top-level fields:

| Field | Meaning |
| --- | --- |
| `type` | Must be `"mythical-map"`. A file without it is reported as "not a Mythical map" and left untouched |
| `version` | Integer, currently `2`. Older versions go through `migrate()` (version 1 to 2 changes nothing but the number: a version 1 file has no presets); a newer version is refused with an "upgrade the plugin" message. **Plugin versions before pin presets refuse a version 2 file**, and the first save of an older file by this plugin writes version 2 |
| `image` | `{ "path", "width", "height" }`: vault-relative image path and its pixel size |
| `scale` | Optional `{ "unit", "perPixel" }`: one image pixel covers `perPixel` of `unit` (for example `{ "unit": "mi", "perPixel": 0.05 }`). Both the unit (non-empty) and `perPixel` (greater than 0) are checked. Plugin versions up to 0.1.2 reject a file that has one |
| `pinPresets` | Optional list, after `viewport`, omitted when empty. Each preset is `{ "id", "name", "from", "style" }`: `id` as for a feature, a non-empty `name`, `from` (optional) the id of the library preset it was copied from, and `style` (optional) any of the four pin style fields. Ids must be unique; a duplicate is an error |
| `viewport` | Optional `{ "center": [lat, lng], "zoom" }` opening view. Without it the map opens fitted |
| `features` | Flat array of features; hierarchy is expressed through `parentId` |

Every feature has `id` (8 characters matching `^[a-z][0-9a-z]{7}$`; 24-character cuid2 ids are also accepted), `type`, `rank` (a fractional-index string that orders siblings), and optionally `name`, `parentId` (must name a `folder`), `isHidden`, `visibilityRange` (`[min, max]` within 0 to 1, mapped linearly onto the map's min to max zoom) and `labelVisibility` (`always`, `hover` or `never`). Field names follow LegendKeeper's Feature schema, except `link` (Obsidian linktext) in place of `uri`.

| Type | Geometry and extra fields | `style` fields |
| --- | --- | --- |
| `pin` | `pos: [lat, lng]`, optional `link`, optional `preset` (the id of an entry in `pinPresets`, after `link`) | `iconGlyph` (Lucide name), `iconColor`, `iconShape`, `iconSize` |
| `label` | `pos` | `labelSize`, `textColor`, `textEffect`, `textEffectColor` |
| `region` | `polygon` (3 or more vertices) or `polygons` | `color`, `fillOpacity`, `fillStyle`, `borderStyle`, plus the text fields |
| `path` | `polyline` (2 or more vertices) | `color`, `strokeWidth`, `strokeStyle`, `strokeOpacity`, plus the text fields |
| `folder` | none; groups children and can be hidden | none |

A `preset` that names no entry in `pinPresets` is valid: the pin draws with the plugin default and the plugin keeps the reference. Only a pin can have a `preset`. Colours are `#RRGGBB`. A hidden folder hides every descendant. An unknown `iconGlyph` renders as a dot.

Example (from `test-vault/Maps/all-types.map`, trimmed):

```json
{
  "type": "mythical-map",
  "version": 2,
  "image": { "path": "Maps/fixture-4k.png", "width": 4096, "height": 3072 },
  "viewport": { "center": [-96, 128], "zoom": 2 },
  "pinPresets": [
    { "id": "mtown001", "name": "Town", "style": { "iconGlyph": "castle", "iconColor": "#C0392B" } }
  ],
  "features": [
    { "id": "ftowns01", "type": "folder", "name": "Towns", "rank": "a0", "isHidden": false },
    { "id": "pwestm01", "type": "pin", "name": "Westmarch", "rank": "a1",
      "pos": [-96, 128], "link": "Westmarch",
      "style": { "iconGlyph": "castle", "iconColor": "#3366CC", "iconShape": "pin", "iconSize": "medium" } },
    { "id": "rdarkf01", "type": "region", "name": "Dark Forest", "rank": "a3",
      "polygon": [[-32, 160], [-32, 224], [-96, 224], [-96, 160]],
      "style": { "color": "#2E7D32", "fillOpacity": 0.35, "borderStyle": "solid" } },
    { "id": "prusty01", "type": "pin", "name": "Rusty Flagon", "parentId": "ftowns01", "rank": "a0",
      "pos": [-64, 96], "link": "Rusty Flagon", "preset": "mtown001" }
  ]
}
```

(The hand-written fixtures use compact one-line features; the plugin rewrites them in canonical form the first time it saves an edit.)

## Coordinate frame

The frame is identical to LegendKeeper's, using Leaflet's `CRS.Simple`. For an image of `w` by `h` pixels:

- native zoom `z = max(0, ceil(log2(max(w, h) / 256)))`
- image pixel `(x, y)`, measured from the top-left, maps to `pos = [-y / 2^z, x / 2^z]` (`[lat, lng]`: latitude is negative downwards, so Y points up)
- the image covers bounds `[[-h / 2^z, 0], [0, w / 2^z]]`

For example, an 8192 by 6144 image has `z = 5`, and its bottom-right pixel `(8192, 6144)` is `pos = [-192, 256]`. A 4096 by 3072 image has `z = 4` and the same bounds. Zoom runs from the fit-to-view level up to `z + 2`, and zoom is continuous (`zoomSnap: 0`), so `viewport.zoom` can be fractional. The conversion functions (`pixelToPos`, `posToPixel`) are exact inverses; see `src/core/frame.ts`.

The map has a single base image (no tiling). A later tile pyramid would fit the same frame with no data change.

## Map images

An ordinary image element can stall the next zoom after a pause, because Obsidian's browser engine discards the decoded image and has to decode it again. To avoid that, the plugin decodes a large image once and draws it into canvases that stay in memory while the map is open.

| An image is kept ready when | Otherwise |
| --- | --- |
| it is a png, jpg, jpeg, webp, bmp or avif file | svg and gif are shown as ordinary images |
| it is not animated | animated PNG and WebP are shown as ordinary images; animated AVIF is not detected and would show one frame |
| it is over 8 megapixels | smaller images are shown as ordinary images |
| it is at most 100 megapixels, with neither side over 16384 pixels | larger images are shown as ordinary images and may stall |

If preparing an image fails, it is shown as an ordinary image.

- **While it is prepared**, features are shown and usable on an empty background; the image follows. On a 6144 × 8192 WebP on one Mac this took a little over half a second.
- **Zoomed out**, the plugin shows one of several half-size copies, so detail looks as smooth as in an ordinary image.
- **Memory** is about 5.3 bytes per image pixel including the copies: roughly 270 MB for 6144 × 8192, and up to about 530 MB at the 100 megapixel limit. These are calculated from the pixel counts; total process memory also depends on Obsidian. Each open map holds its own, including maps in background tabs that have been shown. Closing the map frees it.
- There is no setting to turn this off.

## Known limits

- **No tiling.** The whole image is held in memory (see [Map images](#map-images)). Images up to about 8k pixels are the target; larger ones have been tested little or not at all. Screens without Retina resolution have not been checked for zoomed-out image quality.
- **Mobile is untested.** The manifest allows mobile (`isDesktopOnly: false`) but nothing is verified there; touch drawing and editing are best effort.
- **Pop-out windows.** Pan, zoom and dragging work through a Leaflet shim. Geoman's optional keyboard shortcuts (Esc, Enter) do not work in pop-outs: finish a shape by clicking its first or last vertex, and switch mode to cancel.
- **Icons are Lucide, not FontAwesome.** `iconGlyph` stores a Lucide icon name from Obsidian's bundled set; an unknown name falls back to a dot. LegendKeeper's FontAwesome names will not match.
- **One base image per map.** No overlays, fog of war, grids or free drawing.
- **No embeds.** `![[X.map]]` in a note is not supported.
- **Not in backlinks or the graph.** Pin links are stored in the `.map` file, not in a note.
- **Renames outside Obsidian** (Claude, git, a file manager) are not rewritten; affected pins show the broken-link badge and keep their link until you relink them. The "Find broken pins" list shows each pin's link text, not the pin's name.
- **Concurrent edits.** If the same map is open in two panes or edited externally while the view has unsaved changes, the last write wins.
- **Undo history** is per open view, capped at 200 steps, and cleared by an external reload.
- **Extension.** The `.map` extension can clash with JavaScript source-map files in vaults that contain code. Such files open as "not a Mythical map" and are never modified. See the [design notes](../openspec/changes/archive/2026-11-26-add-map-core-v1/design.md), Open Question 1.
