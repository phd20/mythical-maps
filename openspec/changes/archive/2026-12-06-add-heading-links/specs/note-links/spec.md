## ADDED Requirements

### Requirement: Choose a heading in the link picker
In the link picker, a `#` after a note's name SHALL list that note's headings in document order, preceded by a choice for the whole note, filtered by the text after the `#`. Choosing a heading SHALL store Obsidian linktext that resolves to that heading, including parent headings when the heading's text is repeated in the note. The picker SHALL NOT modify the note.

#### Scenario: Pick a heading
- **WHEN** the user types `westmarch#do` and chooses the heading "Docks" of `Places/Westmarch.md`
- **THEN** the pin's `link` is `Westmarch#Docks` and is saved

#### Scenario: Repeated heading text
- **WHEN** a note has "Taverns" under both "Docks" and "Market" and the user chooses the one under "Market"
- **THEN** the stored link opens the "Market" one

#### Scenario: Whole note
- **WHEN** the user types `westmarch#` and chooses the whole-note entry
- **THEN** the pin's `link` is `Westmarch`

#### Scenario: Note without headings
- **WHEN** the user types `#` after the name of a note that has no headings
- **THEN** only the whole-note entry is offered

### Requirement: Missing headings are visible
When a pin's note resolves but its `#heading` or `#^block` is not in that note, the pin SHALL be drawn with a missing-heading badge distinct from the broken-link badge. Hovering and clicking SHALL preview and open the note itself, and the popup and context menu SHALL offer "Relink…". The system SHALL NOT change or clear the link by itself. A note not yet indexed SHALL NOT be reported as missing the heading.

#### Scenario: Heading renamed
- **WHEN** the heading "Docks" is renamed while a pin links to `Westmarch#Docks`
- **THEN** the pin shows the missing-heading badge, keeps its link, and clicking it opens `Westmarch`

#### Scenario: Heading restored
- **WHEN** the heading "Docks" is added back
- **THEN** the badge disappears without the map file being written

#### Scenario: Relink a missing heading
- **WHEN** the user chooses "Relink…" on that pin
- **THEN** the picker opens showing the headings of `Westmarch`

#### Scenario: Note renamed with a heading link
- **WHEN** `Westmarch.md` is renamed to `Eastmarch.md` in Obsidian
- **THEN** a link `Westmarch#Docks` becomes `Eastmarch#Docks`

## MODIFIED Requirements

### Requirement: Find broken pins command
The system SHALL provide a "Find broken pins" command that scans every `.map` file in the vault and lists, grouped by map, the pins whose note does not resolve and the pins whose heading or block is missing, saying which problem each has, with "Open map" (centred on the pin) and "Relink…" actions. It SHALL report "No broken pins" when there are none.

#### Scenario: Vault-wide scan
- **WHEN** two maps each contain one pin linking to a missing note and the user runs "Find broken pins"
- **THEN** a list shows both pins under their maps, each with "Open map" and "Relink…"

#### Scenario: Missing heading listed
- **WHEN** a pin links to `Westmarch#Docks`, `Westmarch` has no "Docks" heading, and the user runs "Find broken pins"
- **THEN** the pin is listed as having a missing heading

### Requirement: Name an unnamed pin from its note
When the user chooses a note or heading for a pin that has no name, the system SHALL set the pin's name to the heading's text, or to the note's name when no heading was chosen, as one edit with the link. A pin has no name when the name is blank or is still the one new pins are given ("New pin"). It SHALL NOT replace any other name.

#### Scenario: Unnamed pin
- **WHEN** the user chooses "Places/Westmarch" for a pin with no name
- **THEN** the pin is linked and named "Westmarch", and one undo removes both

#### Scenario: New pin
- **WHEN** the user creates a pin and chooses "Places/Westmarch" for it without renaming it
- **THEN** the pin is named "Westmarch"

#### Scenario: Heading chosen
- **WHEN** the user chooses the heading "Docks" of "Places/Westmarch" for a pin with no name
- **THEN** the pin is named "Docks"

#### Scenario: Named pin
- **WHEN** the user chooses a note for a pin already named "The old keep"
- **THEN** only the link changes
