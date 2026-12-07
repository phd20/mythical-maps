## MODIFIED Requirements

### Requirement: Map file is the single source of truth
The system SHALL store all data for one map in one `.map` file containing JSON with `"type": "mythical-map"`, an integer `version`, an `image` object (`path`, `width`, `height`), an optional `viewport` (`center` as `[lat, lng]`, `zoom`), an optional `pinPresets` list, and a `features` array. The system SHALL NOT read map data from or write map data to markdown notes.

#### Scenario: Valid file loads
- **WHEN** a `.map` file containing a valid document of the current version is parsed
- **THEN** the parser returns a typed map model with every feature intact

#### Scenario: No markdown writes
- **WHEN** any map edit is saved
- **THEN** only the `.map` file is modified and no markdown file changes

### Requirement: Feature model
Each feature SHALL have a unique `id`, a `type` of `pin`, `label`, `region`, `path` or `folder`, an optional `name`, an optional `parentId` naming a `folder` feature, and a `rank`. A `pin` and a `label` SHALL have `pos`. A `region` SHALL have `polygon` or `polygons`. A `path` SHALL have `polyline`. Any feature MAY have `isHidden`, `visibilityRange` (`[min, max]` within 0–1, min ≤ max), and `style` fields named as in LegendKeeper's Feature schema. A `pin` MAY have `link` (Obsidian linktext) and `preset` (the `id` of an entry in `pinPresets`). A `preset` that names no entry SHALL NOT make the file invalid.

#### Scenario: Pin without position is rejected
- **WHEN** a file contains a `pin` with no `pos`
- **THEN** validation fails with an error naming the feature id and the `pos` field

#### Scenario: Parent must be a folder
- **WHEN** a feature's `parentId` names a feature that is not a `folder` or does not exist
- **THEN** validation fails with an error naming the feature id and `parentId`

#### Scenario: Duplicate ids are rejected
- **WHEN** two features share an `id`
- **THEN** validation fails with an error naming the duplicated id

#### Scenario: Unknown preset reference loads
- **WHEN** a pin has `preset` set to an id that is not in `pinPresets`
- **THEN** the file loads, the pin keeps its `preset`, and a save writes it back unchanged

### Requirement: Versioning and migration
The system SHALL pass every parsed document through `migrate()` to the current version before validation. The current version SHALL be 2. Migrating a version-1 document SHALL change only its `version`. The system SHALL reject versions newer than it supports, with an "upgrade the plugin" message.

#### Scenario: Future version
- **WHEN** a file has `version` greater than the current version
- **THEN** parsing fails with an upgrade message and the file is not modified

#### Scenario: Version 1 file opens
- **WHEN** a valid version-1 file is parsed
- **THEN** it loads as a version-2 model with every feature unchanged, and the file on disk is not modified until the user edits and saves

#### Scenario: Saved as version 2
- **WHEN** a map that was loaded from a version-1 file is edited and saved
- **THEN** the file is written with `"version": 2` and no other change except the edit

### Requirement: Map scale
A map MAY have a `scale` object with a non-empty string `unit` and a positive, finite number `perPixel`, meaning one image pixel covers `perPixel` of `unit`. It SHALL be omitted when no scale is set. The system SHALL serialize `scale` after `image` and before `viewport`, and a map without a scale SHALL serialize exactly as before.

#### Scenario: Valid scale
- **WHEN** a file has `"scale": { "unit": "mi", "perPixel": 0.05 }`
- **THEN** it loads, and the value is kept on save in canonical position

#### Scenario: Invalid scale
- **WHEN** `perPixel` is zero, negative, not a number, or `unit` is empty
- **THEN** validation fails with an error naming `scale.perPixel` or `scale.unit`

#### Scenario: No scale
- **WHEN** a map has no `scale` and is loaded and saved with no edits
- **THEN** the file contents are unchanged if they were already in canonical form

## ADDED Requirements

### Requirement: Pin presets in the file
A map MAY have `pinPresets`, an ordered, non-empty list of presets. Each preset SHALL have a unique `id` (the same pattern as feature ids) and a non-empty `name`, and MAY have `from` (a string) and `style` (a pin style with any subset of `iconGlyph`, `iconColor`, `iconShape`, `iconSize`). The key SHALL be omitted when the map has no presets. The system SHALL serialize `pinPresets` after `viewport` and before `features`, each preset's keys in the order `id`, `name`, `from`, `style`, and the list in its stored order.

#### Scenario: Valid presets
- **WHEN** a file has `pinPresets` with `{ "id": "k3f9a2xq", "name": "Town", "style": { "iconGlyph": "castle", "iconColor": "#C0392B" } }`
- **THEN** it loads, and the value is kept on save in canonical position and key order

#### Scenario: Duplicate preset ids are rejected
- **WHEN** two presets share an `id`
- **THEN** validation fails with an error naming the duplicated id and `pinPresets`

#### Scenario: Invalid preset style
- **WHEN** a preset's `style.iconColor` is not `#RRGGBB`, or its `name` is empty
- **THEN** validation fails with an error naming the preset's field

#### Scenario: Map without presets
- **WHEN** a map has no presets and is loaded and saved with no edits
- **THEN** no `pinPresets` key is written and the contents are unchanged if they were already in canonical form
