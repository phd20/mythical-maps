/**
 * Choices for the pin link picker (bead 6.1, spec note-links "Set link with
 * picker"). Pure: Obsidian's `fileToLinktext` is injected, so a picked note
 * becomes its shortest unambiguous linktext as seen from the map file.
 */

export interface LinkChoice {
  /** Vault path of the note. */
  path: string;
  /** Linktext stored in the pin's `link`. */
  linktext: string;
}

export type LinktextFor = (notePath: string, mapPath: string) => string;

const isNote = (path: string): boolean => path.toLowerCase().endsWith(".md");

/** One choice per markdown note, sorted by path. */
export function linkChoices(paths: readonly string[], mapPath: string, linktextFor: LinktextFor): LinkChoice[] {
  return paths
    .filter(isNote)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((path) => ({ path, linktext: linktextFor(path, mapPath) }));
}

// --- Heading choices (spec note-links "Choose a heading in the link picker") ---

/** A heading as Obsidian's metadata cache lists it, in document order. */
export interface Heading {
  heading: string;
  level: number;
}

/** One row of a note's heading list; the whole-note row has `heading: null`. */
export interface SectionChoice {
  /** Appended to the note's linktext; `""` for the whole note. */
  subpath: string;
  heading: string | null;
  level: number;
}

export interface PickerQuery {
  /** Text naming the note. */
  note: string;
  /** Text after the first `#`, or null when no `#` was typed. */
  section: string | null;
}

export function parsePickerQuery(query: string): PickerQuery {
  const hash = query.indexOf("#");
  if (hash === -1) return { note: query, section: null };
  return { note: query.slice(0, hash), section: query.slice(hash + 1) };
}

/**
 * The note a `#` query refers to: an exact linktext or path match (case
 * ignored), else the best fuzzy score, else none. `score` returns null for no
 * match; higher is better.
 */
export function pickNote(choices: readonly LinkChoice[], text: string, score: (path: string) => number | null): LinkChoice | null {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return null;
  const exact =
    choices.find((c) => c.linktext.toLowerCase() === wanted) ??
    choices.find((c) => c.path.toLowerCase() === wanted || c.path.toLowerCase() === `${wanted}.md`);
  if (exact) return exact;
  let best: LinkChoice | null = null;
  let bestScore = -Infinity;
  for (const choice of choices) {
    const s = score(choice.path);
    if (s !== null && s > bestScore) {
      best = choice;
      bestScore = s;
    }
  }
  return best;
}

/**
 * The whole-note row followed by one row per heading. A heading whose link
 * text is repeated in the note gets its parent headings in the subpath
 * (`#Parent#Child`). `strip` is Obsidian's `stripHeadingForLink`.
 */
export function sectionChoices(headings: readonly Heading[], strip: (heading: string) => string): SectionChoice[] {
  const stripped = headings.map((h) => strip(h.heading).trim());
  const count = new Map<string, number>();
  for (const text of stripped) count.set(text.toLowerCase(), (count.get(text.toLowerCase()) ?? 0) + 1);

  const out: SectionChoice[] = [{ subpath: "", heading: null, level: 0 }];
  const ancestors: { text: string; level: number }[] = [];
  headings.forEach(({ heading, level }, i) => {
    const text = stripped[i] ?? "";
    while ((ancestors[ancestors.length - 1]?.level ?? 0) >= level) ancestors.pop();
    if (text !== "") {
      const repeated = (count.get(text.toLowerCase()) ?? 0) > 1;
      const chain = repeated ? [...ancestors.map((a) => a.text), text] : [text];
      out.push({ subpath: chain.map((part) => `#${part}`).join(""), heading, level });
      ancestors.push({ text, level });
    }
  });
  return out;
}
