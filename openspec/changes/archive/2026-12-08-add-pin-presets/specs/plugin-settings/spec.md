## MODIFIED Requirements

### Requirement: Settings tab
The system SHALL provide a settings tab with: the maps property name (default `maps`); an "Enable frontmatter style overrides" toggle (default off); optional property names for icon, colour and shape overrides (default empty); the default pin style (glyph, colour, shape, size); the pin preset library (add, rename, edit style, delete); and a "Add the library to new maps" toggle (default off). Settings SHALL persist in the plugin's `data.json` and SHALL contain no map data. Loading settings SHALL drop or repair any library entry that is not valid and SHALL never fail.

#### Scenario: Defaults
- **WHEN** the plugin is installed fresh
- **THEN** the maps property is `maps`, overrides are disabled, every override property name is empty, the default pin is a medium `pin` coloured `#A7A7A7`, the library is empty, and the new-map toggle is off

#### Scenario: Custom maps property
- **WHEN** the user sets the maps property to `region-maps`
- **THEN** drill-down reads `region-maps` from linked notes and ignores `maps`

#### Scenario: Invalid library entry
- **WHEN** `data.json` holds a library entry whose colour is not `#RRGGBB` or whose name is empty
- **THEN** the plugin loads, and that entry is repaired to a valid value or dropped, and the other entries are kept

### Requirement: Style resolution order
The system SHALL resolve each style field as: valid frontmatter override (when enabled and configured), then the feature's stored style, then, for a pin, the style of the preset the pin references in its map, then the plugin's default for that feature type. A pin whose `preset` names no preset in its map SHALL resolve as if it had none.

#### Scenario: Partial style
- **WHEN** a pin stores only `iconGlyph` and has no override and no preset
- **THEN** its colour, shape and size come from the plugin defaults

#### Scenario: Preset fills the gaps
- **WHEN** a pin stores only `iconColor` and references a preset with `iconGlyph` `castle` and `iconColor` `#C0392B`
- **THEN** the pin's glyph is `castle` and its colour is the pin's own colour

#### Scenario: Override beats preset
- **WHEN** overrides are enabled and a linked note supplies a valid icon, and the pin references a preset with another glyph
- **THEN** the note's icon is used

#### Scenario: Missing preset
- **WHEN** a pin's `preset` names no preset in the map
- **THEN** the pin resolves from its own style and the plugin defaults, and its `preset` is not changed
