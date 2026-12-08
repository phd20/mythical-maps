# plugin-settings Specification

## Purpose
The settings tab, user-named frontmatter properties, optional style overrides and the order in which styles resolve.
## Requirements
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

### Requirement: Optional frontmatter style overrides
When overrides are enabled and a property name is configured, a linked pin SHALL use the linked note's value for that property in place of its stored style field. Overrides SHALL apply only to linked pins, only for configured and valid values, and SHALL never be written to the `.map` file. Pins SHALL be created and styled in the map without needing any frontmatter.

#### Scenario: Colour override
- **WHEN** overrides are enabled, the colour property is set to `faction-color`, and a pin's linked note has `faction-color: "#AA2233"`
- **THEN** the pin is drawn `#AA2233` while its stored `iconColor` in the file is unchanged

#### Scenario: Overrides disabled
- **WHEN** overrides are disabled
- **THEN** pins are drawn with their stored style regardless of note frontmatter

#### Scenario: Invalid override value
- **WHEN** the configured colour property holds `not-a-colour`
- **THEN** the pin uses its stored colour

#### Scenario: Note frontmatter changes
- **WHEN** an open map shows a pin with an active override and the linked note's property value is edited
- **THEN** the pin re-renders with the new value without the map being reopened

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

