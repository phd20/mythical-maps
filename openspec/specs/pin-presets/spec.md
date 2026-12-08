# pin-presets Specification

## Purpose
TBD - created by archiving change add-pin-presets. Update Purpose after archive.
## Requirements
### Requirement: Map presets
A map SHALL be able to hold named pin presets in its `.map` file. A pin SHALL reference at most one preset, by id, and a preset SHALL style every pin that references it. Fields the pin stores in its own `style` SHALL win over the preset, field by field. Adding, changing and deleting presets and changing a pin's preset SHALL be edits: they go through the document, are refused while the map is locked, are saved, and are undone as one step each.

#### Scenario: Preset styles its pins
- **WHEN** ten pins reference a preset with glyph `castle` and colour `#C0392B`
- **THEN** all ten pins draw with that glyph and colour

#### Scenario: Edit a preset
- **WHEN** the user changes the colour of that preset
- **THEN** all ten pins redraw with the new colour and the file is saved once

#### Scenario: Pin exception
- **WHEN** one of those pins stores its own `iconColor`
- **THEN** that pin keeps its own colour and takes the glyph from the preset

#### Scenario: Locked
- **WHEN** the map is locked and the user tries to add, edit or delete a preset, or to set a pin's preset
- **THEN** the change is refused, the file is unchanged, and the controls show the reason

### Requirement: Choose a preset when placing pins
In Pin mode the toolbar SHALL show a preset dropdown. It SHALL list this map's presets, in order, then a labelled group of library presets that this map has not used yet, and a "No preset" choice. A pin created in Pin mode, by Shift-click, or from the map context menu SHALL reference the chosen preset. Choosing in the dropdown SHALL NOT change the map. The choice SHALL belong to the view, SHALL NOT be saved, and SHALL default to "No preset". Choosing a library preset SHALL add it to the map at the first placement, in the same undo step as the new pin.

#### Scenario: Place with a map preset
- **WHEN** the user chooses the map preset "Town" and clicks the map three times in Pin mode
- **THEN** three pins are created, each with `preset` set to Town's id and no stored `style`

#### Scenario: Place with a library preset
- **WHEN** the library has "Dungeon", the map does not, and the user chooses "Dungeon" and clicks the map
- **THEN** the map gains a preset "Dungeon" with `from` set to the library id, the pin references it, and one undo removes both the pin and the preset

#### Scenario: Library preset already in the map
- **WHEN** the map already has a preset whose `from` is the chosen library preset
- **THEN** no preset is added and the pin references the existing map preset

#### Scenario: Picking changes nothing
- **WHEN** the user chooses a library preset and then closes the view without placing a pin
- **THEN** the file is unchanged

#### Scenario: No preset
- **WHEN** "No preset" is chosen and the user places a pin
- **THEN** the pin has no `preset` and no `style`, as before

### Requirement: Set a pin's preset in the form
The properties form for a pin SHALL have a Preset dropdown with "None" and the map's presets. Choosing one SHALL set or clear the pin's `preset` and SHALL NOT change the pin's own `style`. The style fields' placeholders SHALL show the value the pin gets from its preset, else the plugin default. A pin whose `preset` names no preset SHALL show that id as a missing preset and keep it until the user changes it.

#### Scenario: Apply a preset
- **WHEN** the user selects the pin and chooses the preset "Camp" in the form
- **THEN** the pin takes Camp's look on the map and the file is saved

#### Scenario: Placeholder shows the inherited value
- **WHEN** a pin references a preset with colour `#2E7D32` and stores no colour
- **THEN** the colour field is empty with the placeholder and swatch showing `#2E7D32`

#### Scenario: Missing preset
- **WHEN** a pin's `preset` names no preset in the map
- **THEN** the dropdown shows "Missing preset" with the id, the pin draws with its own style and the defaults, and nothing is cleared

### Requirement: Save a pin's style as a preset
The form SHALL offer "Save as preset" for a pin that has a stored style or a preset. The dialog SHALL ask for a name and a scope: this map, the library, or both. The new preset SHALL hold the pin's own stored style laid over the pin's current preset style. It SHALL NOT include plugin defaults or frontmatter overrides. For the map scope, the pin SHALL then reference the new preset and its own `style` SHALL be cleared, in one undo step. For the library scope, the entry SHALL be added to the library without changing the map. For both, the map preset SHALL have `from` set to the new library entry.

#### Scenario: Save to this map
- **WHEN** a pin stores glyph `skull` and colour `#111111`, and the user saves it as "Dungeon" for this map
- **THEN** the map has a preset "Dungeon" with that glyph and colour, the pin references it and stores no style, and the pin looks the same

#### Scenario: Save to both
- **WHEN** the user saves as "Camp" for both
- **THEN** the library gains "Camp", and the map preset "Camp" has `from` set to its library id

#### Scenario: Nothing to save
- **WHEN** a pin has no stored style and no preset
- **THEN** "Save as preset" is disabled with a reason

#### Scenario: Name required
- **WHEN** the user leaves the name empty
- **THEN** the dialog does not save and says a name is needed

### Requirement: Manage map presets
The system SHALL provide a preset manager for the current map, opened from the panel and by a command. For each preset it SHALL show the name, the style fields, the number of pins that use it, and its library status, and it SHALL let the user rename, edit and delete it. Deleting a preset that pins use SHALL ask whether to copy its style onto those pins first or to leave them unstyled; deleting an unused preset SHALL ask for no choice. The manager SHALL show its controls disabled, with a reason, while the map is locked.

#### Scenario: Rename
- **WHEN** the user renames "Town" to "Village"
- **THEN** the name changes, every pin still references the preset, and no pin changes its look

#### Scenario: Delete and copy the style
- **WHEN** the user deletes a preset used by four pins and chooses to copy its style
- **THEN** the preset is removed, the four pins store the preset's style and have no `preset`, they look the same, and one undo restores the preset and the pins

#### Scenario: Delete and leave unstyled
- **WHEN** the user deletes a preset used by four pins and chooses to leave them unstyled
- **THEN** the four pins have no `preset` and take the plugin default for fields they do not store

#### Scenario: Delete an unused preset
- **WHEN** the user deletes a preset no pin uses
- **THEN** it is removed with no choice asked

### Requirement: Preset library
The plugin settings SHALL hold a library of pin presets, each with an id, a name and a pin style. The settings tab SHALL let the user add, rename, edit and delete them. The library SHALL NOT be read to draw a map. Deleting a library preset SHALL NOT change any map.

#### Scenario: Add to the library
- **WHEN** the user adds the preset "Camp" with glyph `tent` in the settings tab
- **THEN** the library holds "Camp" and it appears in the toolbar dropdown of every open map that does not have it

#### Scenario: Library is not needed to draw
- **WHEN** a map with presets copied from a library is opened on a machine with an empty library
- **THEN** every pin draws with its preset's style

#### Scenario: Delete from the library
- **WHEN** the user deletes a library preset that maps already copied
- **THEN** those maps are unchanged and show that preset's library status as missing

### Requirement: Update from library
A map preset that has `from` SHALL have a library status: same, differs, or missing. Differs SHALL mean the library entry named by `from` has a style whose stored fields are not equal to the map preset's. The manager SHALL show a badge for a differing preset and SHALL offer Update, which replaces only the map preset's style with the library style and keeps its name and `from`, and Keep, which changes nothing. Before an Update, a dialog SHALL show both styles side by side. The manager SHALL offer Update all for every differing preset, after one confirmation that lists their names. The panel SHALL show the count of differing presets without a popup or notice. A preset whose `from` names no library entry SHALL offer no Update and SHALL keep its `from`. Update and Update all SHALL be one undo step each and SHALL be refused while the map is locked.

#### Scenario: Library changed
- **WHEN** the library's "Town" colour changes and the map's "Town" has `from` set to it
- **THEN** the manager shows "Town" with a badge, and the panel shows a count of 1

#### Scenario: Update
- **WHEN** the user updates "Town" from the library
- **THEN** the map preset takes the library style, keeps its own name, every pin that uses it redraws, and one undo restores the old style

#### Scenario: Keep
- **WHEN** the user keeps the local version
- **THEN** nothing changes and the badge stays

#### Scenario: Both sides changed
- **WHEN** the map preset and the library entry were both edited
- **THEN** the dialog shows both styles and the user chooses; the plugin does not merge them

#### Scenario: Equal styles
- **WHEN** the map preset and its library entry have equal stored fields
- **THEN** no badge is shown and no Update is offered

#### Scenario: Library entry gone
- **WHEN** the library entry named by `from` was deleted
- **THEN** the manager shows "Not in library", offers no Update, and the preset's `from` is unchanged

#### Scenario: Update all
- **WHEN** three presets differ and the user chooses Update all and confirms
- **THEN** all three take their library styles in one undo step

### Requirement: Save to library
The manager SHALL offer "Save to library" for each map preset. For a preset whose `from` names a library entry, it SHALL replace only that entry's style with the preset's style. Otherwise it SHALL add a library entry with a new id and the preset's name and style, and set the preset's `from` to it. It SHALL NOT change any other map and SHALL NOT be an edit of the map when it only changes the library.

#### Scenario: Push a refined preset
- **WHEN** the user saves the map's "Town" to the library and `from` names a library entry
- **THEN** that entry takes the map preset's style and keeps its name

#### Scenario: Push a new preset
- **WHEN** the map preset has no `from`
- **THEN** the library gains an entry with the preset's name and style, and the map preset's `from` names it

### Requirement: Add the library to new maps
When the setting "Add the library to new maps" is on, "New map from image" SHALL copy every library preset into the new map, each with a new id and `from` set to its library id. When the setting is off, or the library is empty, the new map SHALL have no `pinPresets`.

#### Scenario: Setting on
- **WHEN** the setting is on, the library has three presets, and the user creates a map from an image
- **THEN** the new map has three presets, each with `from` set

#### Scenario: Setting off
- **WHEN** the setting is off
- **THEN** the new map has no `pinPresets`

