import { linkPatch, noteNameFromLinktext } from "./properties";
import { describe, expect, it } from "vitest";
import { update } from "./features";
import {
  buildPatch,
  buildRangePatch,
  fieldsFor,
  fieldValue,
  inheritedStyleValue,
  presetOptions,
  presetPatch,
  presetValue,
  rangeValue,
  SAVE_PRESET_NOTHING,
  savePresetBlocker,
  validateField,
  validateRange,
} from "./properties";
import { FEATURE_TYPES, validateMap, type Feature, type MapDocument } from "./schema";

const spec = (type: Feature["type"], key: string) => {
  const s = fieldsFor(type).find((f) => f.key === key);
  if (!s) throw new Error(`no field ${key}`);
  return s;
};

const pin = { id: "pinaaaaa", type: "pin", rank: "a0", pos: [1, 2], name: "Inn", style: { iconColor: "#112233" } } as Feature;
const doc = (features: unknown[]): MapDocument =>
  ({ type: "mythical-map", version: 2, image: { path: "a.png", width: 10, height: 10 }, features }) as MapDocument;

describe("fieldsFor", () => {
  it("lists per-type fields", () => {
    const keys = (t: Feature["type"]) => fieldsFor(t).map((f) => f.key);
    expect(keys("pin")).toEqual(["name", "link", "iconGlyph", "iconColor", "iconShape", "iconSize", "labelVisibility", "isHidden"]);
    expect(keys("folder")).toEqual(["name", "isHidden"]);
    expect(keys("region")).toContain("fillOpacity");
    expect(keys("path")).toContain("strokeWidth");
    expect(keys("label")).toContain("textColor");
  });

  it("only names style keys the schema accepts for that type", () => {
    for (const type of FEATURE_TYPES) {
      const base: Record<string, unknown> = { id: "abcdefgh", type, rank: "a0" };
      if (type === "pin" || type === "label") base.pos = [0, 0];
      if (type === "region") base.polygon = [[0, 0], [0, 1], [1, 1]];
      if (type === "path") base.polyline = [[0, 0], [1, 1]];
      const sample: Record<string, unknown> = { fillOpacity: 0.5, strokeOpacity: 0.5, strokeWidth: 2, iconGlyph: "x" };
      for (const s of fieldsFor(type).filter((f) => f.scope === "style")) {
        const value = s.kind === "enum" ? s.options?.[0] : (sample[s.key] ?? "#000000");
        const result = validateMap(doc([{ ...base, style: { [s.key]: value } }]));
        expect(result.ok, `${type}.${s.key}`).toBe(true);
      }
    }
  });
});

describe("validateField", () => {
  it("accepts #RRGGBB and rejects anything else for colours", () => {
    const s = spec("pin", "iconColor");
    expect(validateField(s, " #A1b2C3 ")).toEqual({ ok: true, value: "#A1b2C3" });
    for (const bad of ["red", "#fff", "#12345", "112233", "#GGGGGG"]) expect(validateField(s, bad).ok, bad).toBe(false);
  });

  it("clears blank text, colour and enum fields", () => {
    expect(validateField(spec("pin", "name"), "   ")).toEqual({ ok: true, value: undefined });
    expect(validateField(spec("pin", "iconColor"), "")).toEqual({ ok: true, value: undefined });
    expect(validateField(spec("pin", "iconShape"), "")).toEqual({ ok: true, value: undefined });
  });

  it("trims names and validates enums", () => {
    expect(validateField(spec("pin", "name"), "  Tavern ")).toEqual({ ok: true, value: "Tavern" });
    expect(validateField(spec("pin", "iconShape"), "flag")).toEqual({ ok: true, value: "flag" });
    expect(validateField(spec("pin", "iconShape"), "blob").ok).toBe(false);
  });

  it("checks number ranges", () => {
    const opacity = spec("region", "fillOpacity");
    expect(validateField(opacity, "0.5")).toEqual({ ok: true, value: 0.5 });
    expect(validateField(opacity, "0")).toEqual({ ok: true, value: 0 });
    expect(validateField(opacity, "1.5").ok).toBe(false);
    expect(validateField(opacity, "-0.1").ok).toBe(false);
    expect(validateField(opacity, "abc").ok).toBe(false);
    expect(validateField(opacity, "NaN").ok).toBe(false);
    const width = spec("path", "strokeWidth");
    expect(validateField(width, "4")).toEqual({ ok: true, value: 4 });
    expect(validateField(width, "0").ok).toBe(false);
    expect(validateField(width, "-2").ok).toBe(false);
  });

  it("maps checkboxes to true or a cleared key", () => {
    const hidden = spec("pin", "isHidden");
    expect(validateField(hidden, true)).toEqual({ ok: true, value: true });
    expect(validateField(hidden, false)).toEqual({ ok: true, value: undefined });
  });
});

describe("validateRange", () => {
  it("accepts a valid range and clears when both are blank", () => {
    expect(validateRange("0.2", "0.8")).toEqual({ ok: true, value: [0.2, 0.8] });
    expect(validateRange("0", "1")).toEqual({ ok: true, value: [0, 1] });
    expect(validateRange("0.5", "0.5")).toEqual({ ok: true, value: [0.5, 0.5] });
    expect(validateRange("", " ")).toEqual({ ok: true, value: undefined });
  });

  it("rejects out-of-range, inverted, partial and non-numeric input", () => {
    expect(validateRange("0.8", "0.2").ok).toBe(false);
    expect(validateRange("-0.1", "0.5").ok).toBe(false);
    expect(validateRange("0.1", "1.5").ok).toBe(false);
    expect(validateRange("0.1", "").ok).toBe(false);
    expect(validateRange("a", "b").ok).toBe(false);
  });
});

describe("fieldValue / rangeValue", () => {
  it("reads stored values as form text", () => {
    expect(fieldValue(pin, spec("pin", "name"))).toBe("Inn");
    expect(fieldValue(pin, spec("pin", "iconColor"))).toBe("#112233");
    expect(fieldValue(pin, spec("pin", "iconShape"))).toBe("");
    expect(fieldValue(pin, spec("pin", "isHidden"))).toBe(false);
    expect(rangeValue(pin)).toEqual(["", ""]);
    expect(rangeValue({ ...pin, visibilityRange: [0.1, 0.9] } as Feature)).toEqual(["0.1", "0.9"]);
  });
});

describe("buildPatch", () => {
  it("patches feature and style fields through update", () => {
    const renamed = update(doc([pin]), pin.id, buildPatch(pin, spec("pin", "name"), "Tavern"));
    expect(renamed.ok && renamed.map.features[0]?.name).toBe("Tavern");
    const shaped = update(doc([pin]), pin.id, buildPatch(pin, spec("pin", "iconShape"), "flag"));
    expect(shaped.ok && shaped.map.features[0]?.style).toEqual({ iconColor: "#112233", iconShape: "flag" });
  });

  it("removes keys when cleared, and style when it empties", () => {
    const noName = update(doc([pin]), pin.id, buildPatch(pin, spec("pin", "name"), undefined));
    expect(noName.ok && "name" in (noName.map.features[0] ?? {})).toBe(false);
    const noColor = update(doc([pin]), pin.id, buildPatch(pin, spec("pin", "iconColor"), undefined));
    expect(noColor.ok && "style" in (noColor.map.features[0] ?? {})).toBe(false);
  });

  it("sets and clears visibilityRange", () => {
    const set = update(doc([pin]), pin.id, buildRangePatch([0.1, 0.9]));
    expect(set.ok && set.map.features[0]?.visibilityRange).toEqual([0.1, 0.9]);
    const withRange = { ...pin, visibilityRange: [0.1, 0.9] } as Feature;
    const cleared = update(doc([withRange]), pin.id, buildRangePatch(undefined));
    expect(cleared.ok && "visibilityRange" in (cleared.map.features[0] ?? {})).toBe(false);
  });
});

describe("linkPatch", () => {
  const pin = (name?: string) => ({ id: "ppin0001", type: "pin", rank: "a0", pos: [0, 0], ...(name === undefined ? {} : { name }) }) as Parameters<typeof linkPatch>[0];

  it("takes the note's name without folders, heading or extension", () => {
    expect(noteNameFromLinktext("Places/Westmarch.md#Docks")).toBe("Westmarch");
    expect(linkPatch(pin(), "Places/Westmarch")).toEqual({ link: "Places/Westmarch", name: "Westmarch" });
    expect(linkPatch(pin("  "), "Inn")).toEqual({ link: "Inn", name: "Inn" });
    expect(linkPatch(pin("New pin"), "Inn")).toEqual({ link: "Inn", name: "Inn" });
  });

  it("names an unnamed pin from the chosen heading", () => {
    expect(linkPatch(pin(), "Westmarch#Docks east", "Docks: east")).toEqual({ link: "Westmarch#Docks east", name: "Docks: east" });
    expect(linkPatch(pin("New pin"), "Westmarch#Market#Taverns")).toEqual({ link: "Westmarch#Market#Taverns", name: "Taverns" });
    expect(linkPatch(pin(), "Places/Westmarch#^abc123")).toEqual({ link: "Places/Westmarch#^abc123", name: "Westmarch" });
    expect(linkPatch(pin("Keep"), "Westmarch#Docks", "Docks")).toEqual({ link: "Westmarch#Docks" });
  });

  it("never replaces a name, and clearing changes only the link", () => {
    expect(linkPatch(pin("Keep"), "Inn")).toEqual({ link: "Inn" });
    expect(linkPatch(pin(), null)).toEqual({ link: undefined });
    expect(linkPatch(pin(), "#Heading")).toEqual({ link: "#Heading" });
  });
});

describe("pin preset field (spec pin-presets \"Set a pin's preset in the form\")", () => {
  const TOWN = { id: "k3f9a2xq", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
  const withPresets = (...features: unknown[]): MapDocument => ({ ...doc(features), pinPresets: [TOWN, { id: "p81mz0cd", name: "Camp" }] }) as MapDocument;
  const pinWith = (extra: Record<string, unknown> = {}) => ({ ...pin, ...extra }) as Feature;

  it("offers None and the map's presets in order", () => {
    expect(presetOptions(withPresets(pin), pinWith())).toEqual([
      { value: "", label: "None" },
      { value: "k3f9a2xq", label: "Town" },
      { value: "p81mz0cd", label: "Camp" },
    ]);
    expect(presetOptions(null, pinWith())).toEqual([{ value: "", label: "None" }]);
  });

  it("lists library presets the map has no copy of, after the map's presets", () => {
    const lib = [
      { id: "lib00001", name: "Monster", style: {} },
      { id: "lib00002", name: "Shop", style: {} },
    ];
    const map = { ...withPresets(pin), pinPresets: [{ id: "k3f9a2xq", name: "Town", from: "lib00002" }] } as MapDocument;
    expect(presetOptions(map, pinWith(), lib)).toEqual([
      { value: "", label: "None" },
      { value: "k3f9a2xq", label: "Town" },
      { value: "library:lib00001", label: "Monster (library)" },
    ]);
  });

  it("keeps a reference to a missing preset as an option, so it stays selected", () => {
    const options = presetOptions(withPresets(pin), pinWith({ preset: "gone0000" }));
    expect(options.at(-1)).toEqual({ value: "gone0000", label: "Missing preset (gone0000)" });
    expect(options).toHaveLength(4);
    expect(presetValue(pinWith({ preset: "gone0000" }))).toBe("gone0000");
  });

  it("adds no missing option for a preset the map has, or for a pin with none", () => {
    expect(presetOptions(withPresets(pin), pinWith({ preset: "k3f9a2xq" }))).toHaveLength(3);
    expect(presetValue(pinWith())).toBe("");
  });

  it("patches only the reference: set, and clear with undefined; style is not in the patch", () => {
    expect(presetPatch("k3f9a2xq")).toEqual({ preset: "k3f9a2xq" });
    expect(presetPatch("")).toEqual({ preset: undefined });
    expect(Object.keys(presetPatch("k3f9a2xq"))).toEqual(["preset"]);
    const set = update(withPresets(pin), "pinaaaaa", presetPatch("k3f9a2xq"));
    expect(set.ok && set.map.features[0]).toMatchObject({ preset: "k3f9a2xq", style: { iconColor: "#112233" } });
    if (!set.ok) throw new Error(set.error);
    const cleared = update(set.map, "pinaaaaa", presetPatch(""));
    expect(cleared.ok && cleared.map.features[0]).not.toHaveProperty("preset");
  });

  it("shows what a blank field falls back to: the preset's value, else the default", () => {
    const m = withPresets(pin);
    const inPreset = pinWith({ preset: "k3f9a2xq", style: undefined });
    expect(inheritedStyleValue(m, inPreset, "iconColor")).toBe("#C0392B");
    expect(inheritedStyleValue(m, inPreset, "iconGlyph")).toBe("castle");
    expect(inheritedStyleValue(m, inPreset, "iconShape")).toBe("pin");
    expect(inheritedStyleValue(m, pinWith({ preset: "p81mz0cd" }), "iconColor")).toBe("#A7A7A7");
    expect(inheritedStyleValue(m, pinWith({ preset: "gone0000" }), "iconColor")).toBe("#A7A7A7");
    expect(inheritedStyleValue(m, pinWith(), "iconGlyph")).toBe("map-pin");
    expect(inheritedStyleValue(null, inPreset, "iconColor")).toBe("#A7A7A7");
    expect(inheritedStyleValue(m, pinWith(), "nothing")).toBe("");
  });
});

describe("savePresetBlocker", () => {
  it("is null for a pin with a stored style or a preset", () => {
    expect(savePresetBlocker({ ...pin, style: { iconGlyph: "skull" } } as Feature)).toBeNull();
    expect(savePresetBlocker({ ...pin, style: undefined, preset: "k3f9a2xq" } as Feature)).toBeNull();
  });

  it("gives a reason for a pin with neither, with an empty style, and for a non-pin", () => {
    expect(savePresetBlocker({ ...pin, style: undefined } as Feature)).toBe(SAVE_PRESET_NOTHING);
    expect(savePresetBlocker({ ...pin, style: {} } as Feature)).toBe(SAVE_PRESET_NOTHING);
    expect(savePresetBlocker({ id: "reg00001", type: "region", rank: "a0", polygon: [] } as unknown as Feature)).toMatch(/Only a pin/);
  });
});
