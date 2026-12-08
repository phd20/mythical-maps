# Pin presets: library for the manual check

`Maps/presets.map` copies three library presets by id. The ids must match, so load the library
with the script (do not type it in the settings tab):

```bash
npm run fixtures:library
```

Then reload the plugin, or restart Obsidian. The script changes only `presetLibrary` in
`.obsidian/plugins/mythical-maps/data.json` and leaves your other settings alone. That file is
not tracked by git.

## Library values

| Library id | Name | Icon | Colour | Shape | Size | Against `presets.map` |
| --- | --- | --- | --- | --- | --- | --- |
| `libtown1` | Town | `castle` | `#1F77B4` | (default) | (default) | The map's Town has colour `#C0392B`: it **differs** |
| `libdung1` | Dungeon | `skull` | `#4A4A4A` | `shield` | (default) | Equal to the map's Dungeon: **same** |
| `libinn01` | Inn | `beer` | `#B8860B` | (default) | `small` | Not in the map: shows under Library in the toolbar dropdown |
| `libgone1` | (none) | | | | | The map's Camp names it: **Not in library** |

## Maps

- `Maps/presets.map`: 5 Town pins (Greywater stores its own colour `#FF00FF`), 4 Dungeon pins, 3 Camp pins, and "Dangling preset", which names `mgone001`. The map has no such preset, so the pin draws with the plugin default and the form shows "Missing preset (mgone001)".
- `Maps/v1-for-migration.map`: version 1 with no presets. Work on a copy.

Restore the fixtures afterwards with `git checkout test-vault/Maps`.
