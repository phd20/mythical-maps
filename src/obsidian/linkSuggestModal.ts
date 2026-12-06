/**
 * Picker for a pin's `link` (spec note-links "Set link with picker" and
 * "Choose a heading in the link picker"). It lists notes; typing `#` after a
 * note's name lists that note's headings, as `[[` does. Choosing gives the
 * shortest unambiguous linktext (plus the heading's subpath) and the heading's
 * text; "Clear link" (offered when a link is set) gives null. Typing a link by
 * hand stays possible in the properties form's text box. The note is never
 * modified.
 */
import { SuggestModal, prepareFuzzySearch, stripHeadingForLink, type App } from "obsidian";
import { linkChoices, parsePickerQuery, pickNote, sectionChoices, type LinkChoice, type SectionChoice } from "../core/linkPicker";

/** Title of the item that clears the link. */
export const CLEAR_LINK_TITLE = "Clear link";
/** Title of the row that links the note rather than one of its headings. */
export const WHOLE_NOTE_TITLE = "Whole note";

export type LinkItem =
  | { kind: "clear" }
  | { kind: "note"; note: LinkChoice }
  | { kind: "section"; note: LinkChoice; section: SectionChoice };

export class LinkSuggestModal extends SuggestModal<LinkItem> {
  constructor(
    app: App,
    private readonly mapPath: string,
    private readonly hasLink: boolean,
    private readonly onChoose: (linktext: string | null, heading?: string) => void,
    /** Text the input starts with, e.g. `Places/Westmarch.md#` to list its headings. */
    private readonly initialQuery = "",
  ) {
    super(app);
    this.setPlaceholder("Choose the note to link…");
    this.setInstructions([{ command: "#", purpose: "after a note's name to link a heading" }]);
    this.emptyStateText = "No matching note.";
  }

  override onOpen(): void {
    void super.onOpen();
    if (this.initialQuery === "") return;
    this.inputEl.value = this.initialQuery;
    this.inputEl.dispatchEvent(new Event("input"));
  }

  private noteChoices(): LinkChoice[] {
    return linkChoices(
      this.app.vault.getMarkdownFiles().map((f) => f.path),
      this.mapPath,
      (path, mapPath) => {
        const file = this.app.vault.getFileByPath(path);
        return file ? this.app.metadataCache.fileToLinktext(file, mapPath, true) : path.replace(/\.md$/i, "");
      },
    );
  }

  override getSuggestions(query: string): LinkItem[] {
    const { note, section } = parsePickerQuery(query);
    return section === null ? this.noteItems(note) : this.sectionItems(note, section);
  }

  private noteItems(query: string): LinkItem[] {
    const items: LinkItem[] = this.noteChoices().map((note) => ({ kind: "note", note }));
    if (this.hasLink) items.unshift({ kind: "clear" });
    if (query === "") return items;
    const match = prepareFuzzySearch(query);
    const scored: { item: LinkItem; score: number }[] = [];
    for (const item of items) {
      const result = match(item.kind === "note" ? item.note.path : CLEAR_LINK_TITLE);
      if (result) scored.push({ item, score: result.score });
    }
    return scored.sort((a, b) => b.score - a.score).map((s) => s.item);
  }

  private sectionItems(noteText: string, query: string): LinkItem[] {
    const match = prepareFuzzySearch(noteText);
    const note = pickNote(this.noteChoices(), noteText, (path) => match(path)?.score ?? null);
    if (!note) return [];
    const file = this.app.vault.getFileByPath(note.path);
    const headings = (file && this.app.metadataCache.getFileCache(file)?.headings) || [];
    const matchHeading = prepareFuzzySearch(query);
    return sectionChoices(headings, stripHeadingForLink)
      .filter((s) => query === "" || (s.heading !== null && matchHeading(s.heading) !== null))
      .map((section) => ({ kind: "section", note, section }));
  }

  override renderSuggestion(item: LinkItem, el: HTMLElement): void {
    if (item.kind === "clear") el.setText(CLEAR_LINK_TITLE);
    else if (item.kind === "note") el.setText(item.note.path);
    else {
      const { heading, level } = item.section;
      const indent = " ".repeat(Math.max(0, level - 1));
      el.createDiv({ text: heading === null ? WHOLE_NOTE_TITLE : `${indent}${heading}` });
      el.createEl("small", { text: item.note.path });
    }
  }

  override onChooseSuggestion(item: LinkItem): void {
    if (item.kind === "clear") this.onChoose(null);
    else if (item.kind === "note") this.onChoose(item.note.linktext);
    else this.onChoose(item.note.linktext + item.section.subpath, item.section.heading ?? undefined);
  }
}
