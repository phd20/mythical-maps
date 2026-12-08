/**
 * Pin presets in a map (spec pin-presets "Map presets" and "Manage map
 * presets", design D2/D3/D5).
 *
 * Pure and immutable, like `features.ts`: no function changes its inputs, and
 * each change returns a new `MapDocument` that shares untouched parts with the
 * input. A preset's `style` may hold any subset of the pin style fields. A
 * pin's `preset` that names no preset is allowed and is never cleared here.
 */
import type { StepOp } from "./document";
import { getFeature } from "./features";
import { newId } from "./ids";
import { pinPresetSchema, type MapDocument, type PinFeature, type PinPreset, type PinStyle } from "./schema";
import type { PresetLookup } from "./style";

export type PresetResult = { ok: true; map: MapDocument } | { ok: false; error: string };
export type AddPresetResult = { ok: true; map: MapDocument; id: string } | { ok: false; error: string };

/** What happens to the pins that use a preset when it is removed. */
export type RemoveMode = "bake" | "unset";

/** A preset to add: `id` is optional (generated when missing or taken). */
export interface NewPreset {
  id?: string;
  name: string;
  from?: string;
  style?: PinStyle;
}

/** All presets of a map, in stored order (empty when it has none). */
export function listPresets(map: MapDocument): readonly PinPreset[] {
  return map.pinPresets ?? [];
}

/** The preset with `id`, or undefined. */
export function findPreset(map: MapDocument, id: string): PinPreset | undefined {
  return map.pinPresets?.find((p) => p.id === id);
}

/** A lookup for `resolveStyle`: the style of the preset with an id, or undefined for an unknown id. */
export function presetStyleLookup(map: MapDocument): PresetLookup {
  const byId = new Map((map.pinPresets ?? []).map((p) => [p.id, p.style ?? {}] as const));
  return (id) => byId.get(id);
}

/** How many pins reference the preset `id` (also counts a reference to an id that is not a preset). */
export function presetUsage(map: MapDocument, id: string): number {
  let count = 0;
  for (const f of map.features) if (f.type === "pin" && f.preset === id) count += 1;
  return count;
}

/** `style` without undefined values; undefined when nothing is left. */
export function normalizeStyle(style: PinStyle | undefined): PinStyle | undefined {
  if (!style) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) if (value !== undefined) out[key] = value;
  return Object.keys(out).length > 0 ? (out as PinStyle) : undefined;
}

/** A trimmed, validated preset (no undefined keys), or an error message naming the field. */
function checkPreset(preset: NewPreset & { id: string }): { ok: true; preset: PinPreset } | { ok: false; error: string } {
  const candidate: Record<string, unknown> = { id: preset.id, name: preset.name.trim() };
  if (preset.from !== undefined) candidate.from = preset.from;
  const style = normalizeStyle(preset.style);
  if (style) candidate.style = style;
  const parsed = pinPresetSchema.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue ? issue.path.map(String).join(".") : "";
    return { ok: false, error: `invalid preset${where ? ` (${where})` : ""}: ${issue?.message ?? "not valid"}` };
  }
  return { ok: true, preset: parsed.data };
}

const withPresets = (map: MapDocument, presets: PinPreset[]): MapDocument => {
  const { pinPresets: _old, ...rest } = map;
  return presets.length > 0 ? { ...rest, pinPresets: presets } : rest;
};

/** Append a preset with a new id (or `preset.id` when it is free). Fails on an empty name or an invalid style. */
export function addPreset(map: MapDocument, preset: NewPreset): AddPresetResult {
  const presets = [...(map.pinPresets ?? [])];
  const taken = new Set(presets.map((p) => p.id));
  const id = preset.id !== undefined && preset.id !== "" && !taken.has(preset.id) ? preset.id : newId(taken);
  const checked = checkPreset({ ...preset, id });
  if (!checked.ok) return checked;
  presets.push(checked.preset);
  return { ok: true, map: withPresets(map, presets), id };
}

/** Replace the preset with `preset.id` in place (its position is kept). Fails when it does not exist. */
export function replacePreset(map: MapDocument, preset: PinPreset): PresetResult {
  const presets = map.pinPresets ?? [];
  if (!presets.some((p) => p.id === preset.id)) return { ok: false, error: `preset "${preset.id}" does not exist` };
  const checked = checkPreset(preset);
  if (!checked.ok) return checked;
  return { ok: true, map: withPresets(map, presets.map((p) => (p.id === preset.id ? checked.preset : p))) };
}

/** Replace the preset with `preset.id`, or append it when the map has none with that id. */
export function upsertPreset(map: MapDocument, preset: PinPreset): PresetResult {
  if (findPreset(map, preset.id)) return replacePreset(map, preset);
  const added = addPreset(map, preset);
  return added.ok ? { ok: true, map: added.map } : added;
}

/** `pin` with its `preset` cleared, and (for "bake") the preset's style laid under its own. */
function releasePin(pin: PinFeature, presetStyle: PinStyle | undefined, mode: RemoveMode): PinFeature {
  const { preset: _preset, style: ownStyle, ...rest } = pin;
  if (mode === "unset") return ownStyle === undefined ? rest : { ...rest, style: ownStyle };
  const merged = normalizeStyle({ ...presetStyle, ...normalizeStyle(ownStyle) });
  return merged === undefined ? rest : { ...rest, style: merged };
}

/**
 * Remove a preset. `bake` copies its style under each using pin's own style
 * first (so the pins look the same), `unset` only clears the pins' `preset`.
 * The `pinPresets` key is dropped with the last preset.
 */
export function removePreset(map: MapDocument, id: string, mode: RemoveMode): PresetResult {
  const preset = findPreset(map, id);
  if (!preset) return { ok: false, error: `preset "${id}" does not exist` };
  const features = map.features.map((f) => (f.type === "pin" && f.preset === id ? releasePin(f, preset.style, mode) : f));
  const next = withPresets(map, (map.pinPresets ?? []).filter((p) => p.id !== id));
  return { ok: true, map: { ...next, features } };
}

/**
 * The style "Save as preset" stores for a pin: its own stored style laid over
 * the style of its current preset (no defaults, no overrides). An error for a
 * missing pin, a non-pin, and a pin with no stored style and no preset.
 */
export function pinStyleToSave(map: MapDocument, pinId: string): { ok: true; style: PinStyle } | { ok: false; error: string } {
  const pin = getFeature(map, pinId);
  if (!pin) return { ok: false, error: `feature "${pinId}" does not exist` };
  if (pin.type !== "pin") return { ok: false, error: "only a pin can be saved as a preset" };
  const own = normalizeStyle(pin.style);
  if (own === undefined && pin.preset === undefined) return { ok: false, error: "the pin has no style to save" };
  const current = pin.preset === undefined ? undefined : findPreset(map, pin.preset)?.style;
  return { ok: true, style: { ...current, ...own } };
}

export type SavePinResult = { ok: true; presetId: string; op: Extract<StepOp, { type: "upsertPreset" }> | { type: "batch"; ops: StepOp[] } } | { ok: false; error: string };

/**
 * "Save as preset" for a pin (spec pin-presets "Save a pin's style as a
 * preset"). The new preset holds the pin's own stored style laid over the style
 * of the preset the pin has now; plugin defaults and frontmatter overrides are
 * not included. One `batch` adds it and points the pin at it with its own
 * `style` cleared, so the pin looks the same. Refuses an empty name, a missing
 * pin, a non-pin, and a pin with no stored style and no preset. `from` (the
 * library id, for scope "both") is stored on the new preset.
 */
export function savePinAsPreset(map: MapDocument, pinId: string, name: string, from?: string): SavePinResult {
  const saved = pinStyleToSave(map, pinId);
  if (!saved.ok) return saved;
  const added = addPreset(map, { name, ...(from !== undefined ? { from } : {}), style: saved.style });
  if (!added.ok) return added;
  return {
    ok: true,
    presetId: added.id,
    op: {
      type: "batch",
      ops: [
        { type: "upsertPreset", preset: (added.map.pinPresets ?? []).find((p) => p.id === added.id) as PinPreset },
        { type: "update", id: pinId, patch: { preset: added.id, style: undefined } },
      ],
    },
  };
}

/** A change to a preset: a new name, and style fields to set (a string or enum value) or clear (`undefined`). */
export interface PresetEdit {
  name?: string;
  style?: { [K in keyof PinStyle]?: PinStyle[K] | undefined };
}

/**
 * The preset with `edit` applied, for an `upsertPreset` op. A style field set
 * to `undefined` is cleared; the key order and `from` stay. The result is not
 * checked here: `upsertPreset` validates it.
 */
export function editedPreset(preset: PinPreset, edit: PresetEdit): PinPreset {
  const style = edit.style === undefined ? preset.style : normalizeStyle({ ...preset.style, ...edit.style });
  const { style: _old, ...rest } = preset;
  return { ...rest, ...(edit.name !== undefined ? { name: edit.name.trim() } : {}), ...(style ? { style } : {}) };
}
