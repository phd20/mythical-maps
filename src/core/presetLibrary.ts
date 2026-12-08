/**
 * The preset library and its link to a map's presets (spec pin-presets
 * "Preset library", "Update from library", "Save to library" and "Add the
 * library to new maps", design D6/D7).
 *
 * The library is a list of templates kept in the plugin settings. A map never
 * reads it to draw: a library preset is COPIED into the map when it is used
 * (the copy has a new id and `from` set to the library id). Comparing a map
 * preset with its library original is a plain value comparison; there is no
 * revision counter. Nothing here clears a preset's `from`.
 *
 * Pure and immutable; every function returns new values.
 */
import { z } from "zod";
import type { Op, StepOp } from "./document";
import { newId } from "./ids";
import { normalizeStyle, pinStyleToSave, savePinAsPreset } from "./presets";
import { FEATURE_ID_PATTERN, pinStyleSchema, type MapDocument, type PinPreset, type PinStyle } from "./schema";

/** A library preset: a template, with a style that may hold any subset of the pin style fields. */
export const libraryPresetSchema = z.strictObject({
  id: z.string().regex(FEATURE_ID_PATTERN, "id must match ^[a-z][0-9a-z]{7}$ (or a 24-char cuid2)"),
  name: z.string().min(1, "name must not be empty"),
  style: pinStyleSchema,
});
export type LibraryPreset = z.infer<typeof libraryPresetSchema>;

/** The preset a new pin takes: one of the map's presets, or a library preset (copied into the map at placement). */
export type PresetChoice = { source: "map"; id: string } | { source: "library"; id: string };

/** What the toolbar offers (spec pin-presets "Choose a preset when placing pins"). */
export interface PresetChoices {
  /** The map's presets, in order. */
  map: PinPreset[];
  /** Library presets the map has not used yet (no map preset comes from them), in library order. */
  library: LibraryPreset[];
}

/** The choices for a map: all its presets, then the library presets it has no copy of. */
export function placementChoices(map: MapDocument, library: readonly LibraryPreset[]): PresetChoices {
  const presets = map.pinPresets ?? [];
  const copied = new Set(presets.flatMap((p) => (p.from === undefined ? [] : [p.from])));
  return { map: [...presets], library: library.filter((entry) => !copied.has(entry.id)) };
}

/**
 * The choice still valid for this map and library, or null. A map choice must
 * name a map preset. A library choice stays when the library has it and the map
 * has no copy yet; once the map has a copy, the choice becomes that map preset.
 */
export function normalizeChoice(map: MapDocument, library: readonly LibraryPreset[], choice: PresetChoice | null): PresetChoice | null {
  if (choice === null) return null;
  const presets = map.pinPresets ?? [];
  if (choice.source === "map") return presets.some((p) => p.id === choice.id) ? choice : null;
  const copy = presets.find((p) => p.from === choice.id);
  if (copy) return { source: "map", id: copy.id };
  return findLibraryPreset(library, choice.id) ? choice : null;
}

/** `none`: no `from`; `missing`: `from` names no library entry; `same`/`differs`: the styles are equal / not equal. */
export type LibraryStatus = "none" | "missing" | "same" | "differs";

/** One step op (usable inside a `batch`), or an error message. */
export type LibraryStepResult = { ok: true; op: StepOp } | { ok: false; error: string };

/** An edit op for `MapDocument.apply()` (any op except `replace`), or an error message. */
export type LibraryOpResult = { ok: true; op: Exclude<Op, { type: "replace" }> } | { ok: false; error: string };

const STYLE_KEYS = ["iconGlyph", "iconColor", "iconShape", "iconSize"] as const;

const norm = (key: (typeof STYLE_KEYS)[number], value: string | undefined): string | undefined =>
  key === "iconColor" ? value?.toUpperCase() : value;

/** True when the stored fields of two pin styles are equal (an absent style is an empty one; colours ignore case). */
export function sameStyle(a: PinStyle | undefined, b: PinStyle | undefined): boolean {
  return STYLE_KEYS.every((key) => norm(key, a?.[key]) === norm(key, b?.[key]));
}

/** The library entry with `id`, or undefined. */
export function findLibraryPreset(library: readonly LibraryPreset[], id: string): LibraryPreset | undefined {
  return library.find((p) => p.id === id);
}

/** How a map preset relates to its library original. */
export function libraryStatus(preset: PinPreset, library: readonly LibraryPreset[]): LibraryStatus {
  if (preset.from === undefined) return "none";
  const original = findLibraryPreset(library, preset.from);
  if (!original) return "missing";
  return sameStyle(preset.style, original.style) ? "same" : "differs";
}

/** The map presets whose library original has a different style, in map order. */
export function differingPresets(map: MapDocument, library: readonly LibraryPreset[]): PinPreset[] {
  return (map.pinPresets ?? []).filter((p) => libraryStatus(p, library) === "differs");
}

export type UseResult =
  | { ok: true; presetId: string; op?: StepOp }
  | { ok: false; error: string };

/**
 * The map preset to use for the library preset `libraryId`. When the map has a
 * preset whose `from` is `libraryId`, that one is reused and there is no op.
 * Otherwise `op` adds a copy (new map id, the library's name and style, `from`).
 */
export function useLibraryPreset(map: MapDocument, library: readonly LibraryPreset[], libraryId: string): UseResult {
  const existing = (map.pinPresets ?? []).find((p) => p.from === libraryId);
  if (existing) return { ok: true, presetId: existing.id };
  const original = findLibraryPreset(library, libraryId);
  if (!original) return { ok: false, error: `library preset "${libraryId}" does not exist` };
  const presetId = newId((map.pinPresets ?? []).map((p) => p.id));
  const style = normalizeStyle(original.style);
  const preset: PinPreset = { id: presetId, name: original.name, from: original.id, ...(style ? { style } : {}) };
  return { ok: true, presetId, op: { type: "upsertPreset", preset } };
}

/** The op that sets a map preset's style from its library original. Keeps its name and `from`. */
export function updateFromLibrary(map: MapDocument, library: readonly LibraryPreset[], presetId: string): LibraryStepResult {
  const preset = (map.pinPresets ?? []).find((p) => p.id === presetId);
  if (!preset) return { ok: false, error: `preset "${presetId}" does not exist` };
  const status = libraryStatus(preset, library);
  if (status === "none") return { ok: false, error: "preset has no library original" };
  if (status === "missing") return { ok: false, error: "the library original no longer exists" };
  if (status === "same") return { ok: false, error: "preset already matches the library" };
  const original = findLibraryPreset(library, preset.from as string) as LibraryPreset;
  const { style: _old, ...rest } = preset;
  const style = normalizeStyle(original.style);
  return { ok: true, op: { type: "upsertPreset", preset: style ? { ...rest, style } : rest } };
}

/** One `batch` op that updates every differing preset, or an error when none differs. */
export function updateAllFromLibrary(map: MapDocument, library: readonly LibraryPreset[]): LibraryOpResult {
  const steps: StepOp[] = [];
  for (const preset of differingPresets(map, library)) {
    const step = updateFromLibrary(map, library, preset.id);
    if (step.ok) steps.push(step.op);
  }
  return steps.length > 0 ? { ok: true, op: { type: "batch", ops: steps } } : { ok: false, error: "no preset differs from the library" };
}

export interface SaveToLibraryResult {
  /** The new library (the input is not changed). */
  library: LibraryPreset[];
  /** The library entry the map preset now comes from. */
  from: string;
  /** True when a new entry was added (the map preset's `from` must be set to `from`). */
  created: boolean;
}

/**
 * Save a map preset to the library. When its `from` names an entry, only that
 * entry's style is replaced (its name stays). Otherwise a new entry is added
 * with a new id and the preset's name and style.
 */
export function saveToLibrary(library: readonly LibraryPreset[], preset: PinPreset): SaveToLibraryResult {
  const style = normalizeStyle(preset.style) ?? {};
  const original = preset.from === undefined ? undefined : findLibraryPreset(library, preset.from);
  if (original) {
    return { library: library.map((p) => (p.id === original.id ? { ...p, style } : p)), from: original.id, created: false };
  }
  const id = newId(library.map((p) => p.id));
  return { library: [...library, { id, name: preset.name, style }], from: id, created: true };
}

/** Add a new entry (new id, trimmed name). Returns an error for an empty name or an invalid style. */
export function addLibraryPreset(
  library: readonly LibraryPreset[],
  entry: { name: string; style?: PinStyle },
): { ok: true; library: LibraryPreset[]; id: string } | { ok: false; error: string } {
  const id = newId(library.map((p) => p.id));
  const parsed = libraryPresetSchema.safeParse({ id, name: entry.name.trim(), style: normalizeStyle(entry.style) ?? {} });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `invalid preset (${issue?.path.map(String).join(".") ?? ""}): ${issue?.message ?? "not valid"}` };
  }
  return { ok: true, library: [...library, parsed.data], id };
}

/** Copies of every library preset for a new map: new ids, the library's names and styles, `from` set. */
export function seedPresets(library: readonly LibraryPreset[]): PinPreset[] {
  const taken: string[] = [];
  return library.map((original) => {
    const id = newId(taken);
    taken.push(id);
    const style = normalizeStyle(original.style);
    return { id, name: original.name, from: original.id, ...(style ? { style } : {}) };
  });
}

/** Where "Save as preset" puts the new preset. */
export type SaveScope = "map" | "library" | "both";

export const NAME_REQUIRED = "Enter a name for the preset.";

/** What to do for a save: an edit op for the map (none for scope "library") and the new library (none for scope "map"). */
export type SavePlan = { ok: true; op?: Exclude<Op, { type: "replace" }>; library?: LibraryPreset[] } | { ok: false; error: string };

/**
 * Plan "Save as preset" for a pin (spec pin-presets "Save a pin's style as a
 * preset"). Nothing is changed: the caller applies `op` to the map, and stores
 * `library` in the settings only after the map edit succeeds. Scope "both"
 * adds the library entry first and sets `from` on the map preset.
 */
export function planSavePinPreset(map: MapDocument, library: readonly LibraryPreset[], pinId: string, name: string, scope: SaveScope): SavePlan {
  const trimmed = name.trim();
  if (trimmed === "") return { ok: false, error: NAME_REQUIRED };
  if (scope === "map") {
    const saved = savePinAsPreset(map, pinId, trimmed);
    return saved.ok ? { ok: true, op: saved.op } : saved;
  }
  const style = pinStyleToSave(map, pinId);
  if (!style.ok) return style;
  const added = addLibraryPreset(library, { name: trimmed, style: style.style });
  if (!added.ok) return added;
  if (scope === "library") return { ok: true, library: added.library };
  const saved = savePinAsPreset(map, pinId, trimmed, added.id);
  return saved.ok ? { ok: true, op: saved.op, library: added.library } : saved;
}

/** One line of a style for a side-by-side display: a label and the stored value, or "Default" when the field is not stored. */
export interface StyleLine {
  label: string;
  value: string;
}

export const UNSET_STYLE_TEXT = "Default";

/** The four style fields as label and value lines, in a fixed order. */
export function describeStyle(style: PinStyle | undefined): StyleLine[] {
  return [
    { label: "Icon", value: style?.iconGlyph ?? UNSET_STYLE_TEXT },
    { label: "Colour", value: style?.iconColor ?? UNSET_STYLE_TEXT },
    { label: "Shape", value: style?.iconShape ?? UNSET_STYLE_TEXT },
    { label: "Size", value: style?.iconSize ?? UNSET_STYLE_TEXT },
  ];
}
