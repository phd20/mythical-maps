## Why

Many GMs keep several places as headings in one note (a city note with Docks, Market and Keep). A pin's `link` can already hold `Note#Heading`, and hover and click follow it, but it has to be typed by hand: the picker offers only whole notes, a heading that no longer exists looks healthy, and a new pin is named after the note instead of the place.

## What Changes

- The link picker offers headings: typing `#` after a note's name lists that note's headings, as `[[` does.
- A pin whose note exists but whose `#subpath` does not is shown with its own **missing-heading** warning, different from the broken-note badge. Hover and click still reach the note, and **Relink…** is offered.
- **Find broken pins** also lists pins with a missing heading, and says which problem each pin has.
- An unnamed pin linked to a heading takes the heading's name instead of the note's.
- Not included: repairing links when a heading is renamed, creating block references, and per-heading maps or style overrides (both stay note-wide).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `note-links`: heading choices in the picker, the missing-heading state, its place in Find broken pins, and naming from the heading.

## Impact

- `src/core/links.ts` (link status), `linkPicker.ts` (query and heading choices), `properties.ts` (naming), `brokenPins.ts` (scan and relink), with tests.
- `src/obsidian/linkSuggestModal.ts` (rewritten on `SuggestModal`), `linkActions.ts`, `mapView.ts`, `panelView.ts`, `findBrokenPins.ts`.
- `src/ui/featureRenderer.ts` and `styles.css` (new badge), `test/mocks/obsidian.ts`, README and `docs/reference.md`.
- No change to the `.map` format or version, no new dependencies, and the rename listener is unchanged.
