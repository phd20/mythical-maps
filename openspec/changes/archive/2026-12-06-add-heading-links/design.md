## Context

`link` is Obsidian linktext and may already carry a `#subpath`. `splitLinktext` strips it for resolution, `hover-link` and `openLinkText` receive the whole string, and the rename listener keeps the subpath when it rewrites the path. What is missing is choosing a heading, noticing that one has gone, and naming from it. `src/core/` cannot import `obsidian`, so anything read from the metadata cache is injected.

## Goals / Non-Goals

**Goals:**
- Pick a heading without typing linktext by hand.
- Make a stale heading visible, without confusing it with a missing note.
- Name pins after the place they point at.

**Non-Goals:**
- Detecting or repairing heading renames.
- Creating block references (writing `^id` into a note).
- Maps lists or style overrides per heading.
- Same-file links (`#Heading` with no note).

## Decisions

**D1. The stored form is Obsidian's own.** The picker writes `<shortest linktext>#<stripHeadingForLink(heading)>`. When another heading in the note has the same text, it writes the parent path (`Note#Parent#Child`) so the choice is unambiguous; headings that are identical along the whole path resolve to the first, as in Obsidian, and so does a repeated heading with no parent of its own. No format or version change.

**D2. Link status is separate from link resolution.** A new pure `linkStatus(link, mapPath, resolver, subpaths)` returns `ok`, `missing-note` or `missing-section`. `subpaths.has(notePath, subpath)` is injected and backed by `getFileCache` plus `resolveSubpath`; it returns `null` when the note has no cache yet, which counts as `ok` so pins do not flash warnings at startup. `resolveLink`, `rewriteForRename` and the vault map index keep their meaning (path only): folding the heading into them would make the rename listener treat a stale heading as a broken note. A hand-typed `#^block` that is missing gets the same state.

**D3. A missing section degrades to the note.** The pin gets a warning badge (its own icon and colour, not the broken badge). Hover previews and click opens the note without the subpath. The popup and context menu offer **Relink…**, which opens the picker already filled with `Note#`. The link is never changed automatically. The existing `metadataCache.on("changed")` refresh updates badges after a note is edited.

**D4. The picker follows `[[`.** `LinkSuggestModal` moves from `FuzzySuggestModal` to `SuggestModal` with `prepareFuzzySearch`:
- No `#`: fuzzy note list as today, with **Clear link** when a link is set.
- With `#`: the text before it selects a note (an exact linktext or path match, otherwise the best fuzzy match). The list is **Whole note**, then its headings in document order, indented by level and filtered by the text after `#`. Each row names the note, so a wrong match is visible.

Parsing the query and building choices are pure functions in `core/linkPicker.ts`. Alternatives: one flat list of every note and heading (noisy in a large vault); a second modal after every note choice (an extra step for the common whole-note link). Obsidian exposes no public way to read the highlighted suggestion, so `#` cannot complete the highlighted row; the match rule stands in for it.

**D5. Naming uses the heading's real text.** Stored linktext has special characters removed, so the picker passes the heading text along with the linktext, and `linkPatch` prefers it. Without it, the last segment of a heading subpath is used; a block reference or a whole-note link uses the note's name. The existing rule (only unnamed pins are named) does not change.

**D6. Find broken pins reports both problems.** `scanBrokenPins` takes the subpath checker and tags each pin; the modal shows "Note not found" or "Heading not found".

## Risks / Trade-offs

- [Renaming a heading leaves pins stale] → the badge and the scan make it visible; repair is manual. Obsidian's own heading rename is not expected to update `.map` files.
- [Obsidian's heading matching, nested paths included, differs from the mock] → the manual check covers it in a real vault.
- [Pins on headings of one note share its maps list and frontmatter overrides] → accepted for now; a pin's stored style still differs when overrides are off or unset.
- [The picker is no longer `FuzzySuggestModal`] → keep note ranking and keyboard behaviour covered by tests and the manual check.

## Migration Plan

None. Existing links keep working. A link whose hand-typed heading never matched will start showing the warning.
