/**
 * Properties form model (bead 5.5, spec map-editing "Select and edit
 * properties"): which fields each feature type shows, how raw form input is
 * validated, and the `update` patch an accepted value turns into.
 *
 * Pure: no DOM. The UI (`ui/propertiesForm.ts`) renders `fieldsFor(type)`,
 * calls `validateField` / `validateRange` on input, and only sends
 * `buildPatch` through the view's `edit()` when validation passes, so an
 * invalid entry never reaches the stored map.
 */
import { DEFAULT_NAMES } from "./create";
import type { FeaturePatch } from "./features";
import type { LibraryPreset } from "./presetLibrary";
import { splitLinktext } from "./links";
import {
  BORDER_STYLES,
  FILL_STYLES,
  ICON_SHAPES,
  ICON_SIZES,
  LABEL_SIZES,
  LABEL_VISIBILITIES,
  STROKE_STYLES,
  TEXT_EFFECTS,
  type Feature,
  type FeatureType,
  type MapDocument,
} from "./schema";
import { DEFAULT_STYLES, isValidHexColor } from "./style";

export type FieldKind = "text" | "color" | "enum" | "number" | "boolean";

export interface FieldSpec {
  /** Key on the feature (`scope: "feature"`) or on `feature.style` (`scope: "style"`). */
  key: string;
  label: string;
  kind: FieldKind;
  scope: "feature" | "style";
  /** Allowed values for `enum` fields. */
  options?: readonly string[];
  /** Inclusive bounds for `number` fields. */
  min?: number;
  max?: number;
  /** `number` fields: the value must be greater than 0 (stroke width). */
  positive?: boolean;
}

/** A form value: text for most fields, a boolean for checkboxes. */
export type RawValue = string | boolean;

export type FieldResult = { ok: true; value: unknown } | { ok: false; error: string };

export type RangeValue = [number, number];
export type RangeResult = { ok: true; value: RangeValue | undefined } | { ok: false; error: string };

const feat = (key: string, label: string, kind: FieldKind, extra: Partial<FieldSpec> = {}): FieldSpec => ({
  key,
  label,
  kind,
  scope: "feature",
  ...extra,
});
const sty = (key: string, label: string, kind: FieldKind, extra: Partial<FieldSpec> = {}): FieldSpec => ({
  key,
  label,
  kind,
  scope: "style",
  ...extra,
});
const en = (options: readonly string[]) => ({ options });
const unit = { min: 0, max: 1 };

const TEXT_FIELDS: FieldSpec[] = [
  sty("labelSize", "Label size", "enum", en(LABEL_SIZES)),
  sty("textColor", "Text colour", "color"),
  sty("textEffect", "Text effect", "enum", en(TEXT_EFFECTS)),
  sty("textEffectColor", "Text effect colour", "color"),
];

const NAME = feat("name", "Name", "text");
const LABEL_VISIBILITY = feat("labelVisibility", "Label visibility", "enum", en(LABEL_VISIBILITIES));
const IS_HIDDEN = feat("isHidden", "Hidden", "boolean");

/** The editable fields for a feature type, in display order. `visibilityRange` is separate (`validateRange`). */
export function fieldsFor(type: FeatureType): FieldSpec[] {
  switch (type) {
    case "pin":
      return [
        NAME,
        feat("link", "Link", "text"),
        sty("iconGlyph", "Icon", "text"),
        sty("iconColor", "Icon colour", "color"),
        sty("iconShape", "Icon shape", "enum", en(ICON_SHAPES)),
        sty("iconSize", "Icon size", "enum", en(ICON_SIZES)),
        LABEL_VISIBILITY,
        IS_HIDDEN,
      ];
    case "label":
      return [NAME, ...TEXT_FIELDS, LABEL_VISIBILITY, IS_HIDDEN];
    case "region":
      return [
        NAME,
        sty("color", "Colour", "color"),
        sty("fillOpacity", "Fill opacity", "number", unit),
        sty("fillStyle", "Fill style", "enum", en(FILL_STYLES)),
        sty("borderStyle", "Border style", "enum", en(BORDER_STYLES)),
        ...TEXT_FIELDS,
        LABEL_VISIBILITY,
        IS_HIDDEN,
      ];
    case "path":
      return [
        NAME,
        sty("color", "Colour", "color"),
        sty("strokeWidth", "Stroke width", "number", { positive: true }),
        sty("strokeStyle", "Stroke style", "enum", en(STROKE_STYLES)),
        sty("strokeOpacity", "Stroke opacity", "number", unit),
        ...TEXT_FIELDS,
        LABEL_VISIBILITY,
        IS_HIDDEN,
      ];
    case "folder":
      return [NAME, IS_HIDDEN];
  }
}

/** A stored field value as form text; "" when unset. Field values are text or numbers. */
export function fieldText(value: unknown): string {
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : "";
}

/** The field's stored value as form text (booleans as booleans); "" when unset. */
export function fieldValue(feature: Feature, spec: FieldSpec): RawValue {
  const source: Record<string, unknown> | undefined = spec.scope === "style" ? feature.style : feature;
  const value = source?.[spec.key];
  if (spec.kind === "boolean") return value === true;
  return fieldText(value);
}

/**
 * Validate raw form input for a field. A blank value on a non-boolean field
 * clears it (`value: undefined`, meaning "use the default"). Failures carry a
 * message for the inline error; the caller must not edit the map then.
 */
export function validateField(spec: FieldSpec, raw: RawValue): FieldResult {
  if (spec.kind === "boolean") return { ok: true, value: raw === true ? true : undefined };
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return { ok: true, value: undefined };
  switch (spec.kind) {
    case "text":
      return { ok: true, value: text };
    case "color":
      return isValidHexColor(text) ? { ok: true, value: text } : { ok: false, error: "Enter a colour as #RRGGBB, e.g. #3B82F6" };
    case "enum":
      return spec.options?.includes(text) ? { ok: true, value: text } : { ok: false, error: `Choose one of: ${spec.options?.join(", ") ?? ""}` };
    case "number": {
      const n = parseNumber(text);
      if (n === undefined) return { ok: false, error: "Enter a number" };
      if (spec.positive === true && n <= 0) return { ok: false, error: "Must be greater than 0" };
      if (spec.min !== undefined && spec.max !== undefined && (n < spec.min || n > spec.max)) {
        return { ok: false, error: `Must be between ${spec.min} and ${spec.max}` };
      }
      return { ok: true, value: n };
    }
  }
}

/** Number text as a finite number, else undefined. */
function parseNumber(text: string): number | undefined {
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Validate the two `visibilityRange` inputs together: both blank clears the
 * range; otherwise both must be numbers in 0-1 with min ≤ max.
 */
export function validateRange(minRaw: string, maxRaw: string): RangeResult {
  const minText = minRaw.trim();
  const maxText = maxRaw.trim();
  if (minText === "" && maxText === "") return { ok: true, value: undefined };
  if (minText === "" || maxText === "") return { ok: false, error: "Enter both a minimum and a maximum, or clear both" };
  const min = parseNumber(minText);
  const max = parseNumber(maxText);
  if (min === undefined || max === undefined) return { ok: false, error: "Enter numbers between 0 and 1" };
  if (min < 0 || min > 1 || max < 0 || max > 1) return { ok: false, error: "Values must be between 0 and 1" };
  if (min > max) return { ok: false, error: "Minimum must not be greater than maximum" };
  return { ok: true, value: [min, max] };
}

/** The `visibilityRange` as two form strings ("" when unset). */
export function rangeValue(feature: Feature): [string, string] {
  const range = feature.visibilityRange;
  return range ? [String(range[0]), String(range[1])] : ["", ""];
}

/** The `update` patch that sets `spec` to a validated `value` (`undefined` clears it). */
export function buildPatch(feature: Feature, spec: FieldSpec, value: unknown): FeaturePatch {
  if (spec.scope === "feature") return { [spec.key]: value };
  // Style keys merge one level deep; drop `style` entirely when its last key is cleared.
  const remaining = Object.entries(feature.style ?? {}).filter(([k, v]) => k !== spec.key && v !== undefined);
  if (value === undefined && remaining.length === 0) return { style: undefined };
  return { style: { [spec.key]: value } };
}

/** The note's name from a linktext: no folders, no `#subpath`, no `.md`. */
export function noteNameFromLinktext(linktext: string): string {
  const { path } = splitLinktext(linktext);
  return (path.split("/").pop() ?? "").replace(/\.md$/i, "").trim();
}

/** The name a link suggests: its last heading, else the note's name (also for a block reference). */
export function nameFromLinktext(linktext: string): string {
  const { path, subpath } = splitLinktext(linktext);
  if (path === "") return "";
  const last = subpath.startsWith("#^") || subpath.startsWith("#[") ? "" : (subpath.split("#").pop() ?? "").trim();
  return last !== "" ? last : noteNameFromLinktext(linktext);
}

/**
 * The `update` patch for a note or heading chosen from a picker (`null` clears
 * the link). A pin with no name (blank, or still the one it was created with)
 * also takes the heading's or note's name, so both change in one edit; a
 * chosen name is never replaced. `heading` is the heading's real text, which
 * linktext may have had characters stripped from.
 */
export function linkPatch(feature: Feature, linktext: string | null, heading?: string): FeaturePatch {
  if (linktext === null) return { link: undefined };
  const name = heading?.trim() || nameFromLinktext(linktext);
  const current = (feature.name ?? "").trim();
  const unnamed = current === "" || current === DEFAULT_NAMES.pin;
  return unnamed && name !== "" ? { link: linktext, name } : { link: linktext };
}

/** The `update` patch for a validated `visibilityRange`. */
export function buildRangePatch(range: RangeValue | undefined): FeaturePatch {
  return { visibilityRange: range };
}

// --- pin preset field (spec pin-presets "Set a pin's preset in the form") ---

/** The form key of the pin's preset dropdown. */
export const PRESET_KEY = "preset";
export const NO_PRESET_OPTION = "None";
/** Option values of a library preset start with this; the rest is the library id. */
export const LIBRARY_OPTION_PREFIX = "library:";
export const LIBRARY_OPTION_SUFFIX = "library";

export interface PresetOption {
  /** The preset id, or "" for none. */
  value: string;
  label: string;
}

/**
 * The choices of a pin's Preset dropdown: None, then the map's presets in
 * order, then (only when the pin references an id the map does not have) that
 * id as a missing preset, so it stays selected and is never cleared silently.
 */
export function presetOptions(map: MapDocument | null, feature: Feature, library: readonly LibraryPreset[] = []): PresetOption[] {
  const options: PresetOption[] = [{ value: "", label: NO_PRESET_OPTION }];
  const presets = map?.pinPresets ?? [];
  for (const preset of presets) options.push({ value: preset.id, label: preset.name });
  // Library presets the map has no copy of yet; choosing one copies it into the map.
  const copied = new Set(presets.flatMap((p) => (p.from === undefined ? [] : [p.from])));
  for (const entry of library) {
    if (!copied.has(entry.id)) options.push({ value: `${LIBRARY_OPTION_PREFIX}${entry.id}`, label: `${entry.name} (${LIBRARY_OPTION_SUFFIX})` });
  }
  const current = feature.type === "pin" ? feature.preset : undefined;
  if (current !== undefined && !presets.some((p) => p.id === current)) {
    options.push({ value: current, label: `Missing preset (${current})` });
  }
  return options;
}

/** The pin's current preset id as dropdown text ("" for none). */
export function presetValue(feature: Feature): string {
  return feature.type === "pin" ? (feature.preset ?? "") : "";
}

/** The `update` patch for choosing `value` in the dropdown ("" clears the reference). Never touches `style`. */
export function presetPatch(value: string): FeaturePatch {
  return { [PRESET_KEY]: value === "" ? undefined : value };
}

/**
 * What a blank style field falls back to: for a pin, the value from its preset
 * when the map has that preset and it sets the field, else the plugin default
 * (`DEFAULT_STYLES`); "" when there is none. The form shows it as a placeholder.
 */
export function inheritedStyleValue(map: MapDocument | null, feature: Feature, key: string): string {
  if (feature.type === "pin" && feature.preset !== undefined) {
    const style = (map?.pinPresets ?? []).find((p) => p.id === feature.preset)?.style as Record<string, unknown> | undefined;
    if (style?.[key] !== undefined) return fieldText(style[key]);
  }
  const value = (DEFAULT_STYLES[feature.type] as Record<string, unknown>)[key];
  return fieldText(value);
}

export const PRESET_LOCKED_REASON = "The map is locked. Unlock it to change a pin's preset.";

export const SAVE_PRESET_NOTHING = "This pin has no style or preset to save.";

/** Why "Save as preset" is not available for a feature, or null when it is. */
export function savePresetBlocker(feature: Feature): string | null {
  if (feature.type !== "pin") return "Only a pin can be saved as a preset.";
  const hasStyle = feature.style !== undefined && Object.values(feature.style).some((v) => v !== undefined);
  return hasStyle || feature.preset !== undefined ? null : SAVE_PRESET_NOTHING;
}
