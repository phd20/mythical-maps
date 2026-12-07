import { describe, expect, it } from "vitest";
import {
  addPreset,
  editedPreset,
  findPreset,
  listPresets,
  normalizeStyle,
  presetStyleLookup,
  presetUsage,
  removePreset,
  replacePreset,
  savePinAsPreset,
  upsertPreset,
} from "./presets";
import { MapStore } from "./document";
import { validateMap, type Feature, type MapDocument, type PinPreset } from "./schema";

const TOWN: PinPreset = { id: "k3f9a2xq", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
const CAMP: PinPreset = { id: "p81mz0cd", name: "Camp", from: "lib00001" };

const pin = (id: string, extra: Record<string, unknown> = {}): Feature =>
  ({ id, type: "pin", rank: "a0", pos: [0, 0], ...extra }) as Feature;

function map(presets: PinPreset[] | undefined, features: Feature[] = []): MapDocument {
  return {
    type: "mythical-map",
    version: 2,
    image: { path: "m.png", width: 512, height: 512 },
    ...(presets ? { pinPresets: presets } : {}),
    features,
  };
}

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};

describe("reading presets", () => {
  it("lists, finds and looks up styles", () => {
    const m = map([TOWN, CAMP]);
    expect(listPresets(m)).toEqual([TOWN, CAMP]);
    expect(findPreset(m, "p81mz0cd")).toEqual(CAMP);
    expect(findPreset(m, "nope0000")).toBeUndefined();
    const lookup = presetStyleLookup(m);
    expect(lookup("k3f9a2xq")).toEqual(TOWN.style);
    expect(lookup("p81mz0cd")).toEqual({});
    expect(lookup("nope0000")).toBeUndefined();
  });

  it("handles a map without presets", () => {
    const m = map(undefined);
    expect(listPresets(m)).toEqual([]);
    expect(presetStyleLookup(m)("k3f9a2xq")).toBeUndefined();
  });

  it("counts the pins that use a preset, including by a dangling id", () => {
    const m = map([TOWN], [pin("p0000001", { preset: "k3f9a2xq" }), pin("p0000002", { preset: "k3f9a2xq" }), pin("p0000003"), pin("p0000004", { preset: "gone0000" })]);
    expect(presetUsage(m, "k3f9a2xq")).toBe(2);
    expect(presetUsage(m, "gone0000")).toBe(1);
    expect(presetUsage(m, "other000")).toBe(0);
  });
});

describe("normalizeStyle", () => {
  it("drops undefined values and returns undefined for an empty style", () => {
    expect(normalizeStyle({ iconGlyph: "x", iconColor: undefined })).toEqual({ iconGlyph: "x" });
    expect(normalizeStyle({ iconGlyph: undefined })).toBeUndefined();
    expect(normalizeStyle(undefined)).toBeUndefined();
  });
});

describe("addPreset", () => {
  it("appends with a new id that is valid and unique", () => {
    const m = map([TOWN]);
    const r = ok(addPreset(m, { name: "  Dungeon ", style: { iconGlyph: "skull" } }));
    expect(r.id).toMatch(/^[a-z][0-9a-z]{7}$/);
    expect(r.id).not.toBe(TOWN.id);
    expect(r.map.pinPresets?.map((p) => p.name)).toEqual(["Town", "Dungeon"]);
    expect(validateMap(r.map).ok).toBe(true);
    expect(m.pinPresets).toEqual([TOWN]);
  });

  it("creates the list on a map that has none", () => {
    const r = ok(addPreset(map(undefined), { name: "Town" }));
    expect(r.map.pinPresets).toHaveLength(1);
    expect(r.map.pinPresets?.[0]).not.toHaveProperty("style");
    expect(r.map.pinPresets?.[0]).not.toHaveProperty("from");
  });

  it("keeps a free given id and replaces a taken one", () => {
    expect(ok(addPreset(map([TOWN]), { id: "free0001", name: "A" })).id).toBe("free0001");
    expect(ok(addPreset(map([TOWN]), { id: TOWN.id, name: "B" })).id).not.toBe(TOWN.id);
  });

  it("sets from and drops undefined style values", () => {
    const r = ok(addPreset(map(undefined), { name: "Town", from: "lib00001", style: { iconGlyph: "castle", iconColor: undefined } }));
    expect(r.map.pinPresets?.[0]).toEqual({ id: r.id, name: "Town", from: "lib00001", style: { iconGlyph: "castle" } });
  });

  it("refuses an empty name and an invalid style", () => {
    expect(addPreset(map(undefined), { name: "   " }).ok).toBe(false);
    const bad = addPreset(map(undefined), { name: "A", style: { iconColor: "red" } });
    expect(bad.ok ? "" : bad.error).toMatch(/style\.iconColor/);
  });
});

describe("replacePreset and upsertPreset", () => {
  it("replaces in place and keeps the order", () => {
    const m = map([TOWN, CAMP]);
    const r = ok(replacePreset(m, { ...TOWN, name: "Village", style: { iconColor: "#111111" } }));
    expect(r.map.pinPresets?.map((p) => p.name)).toEqual(["Village", "Camp"]);
    expect(r.map.pinPresets?.[0]?.style).toEqual({ iconColor: "#111111" });
  });

  it("does not change pins when a preset is renamed", () => {
    const m = map([TOWN], [pin("p0000001", { preset: TOWN.id })]);
    expect(ok(replacePreset(m, { ...TOWN, name: "Village" })).map.features).toBe(m.features);
  });

  it("fails for an unknown id or an empty name", () => {
    expect(replacePreset(map([TOWN]), { ...CAMP }).ok).toBe(false);
    expect(replacePreset(map([TOWN]), { ...TOWN, name: "" }).ok).toBe(false);
  });

  it("upsert adds an unknown id and replaces a known one", () => {
    const added = ok(upsertPreset(map([TOWN]), CAMP));
    expect(added.map.pinPresets).toEqual([TOWN, CAMP]);
    const replaced = ok(upsertPreset(added.map, { ...CAMP, name: "Camp 2" }));
    expect(replaced.map.pinPresets?.map((p) => p.name)).toEqual(["Town", "Camp 2"]);
  });
});

describe("removePreset", () => {
  const m = map(
    [TOWN, CAMP],
    [
      pin("p0000001", { preset: TOWN.id }),
      pin("p0000002", { preset: TOWN.id, style: { iconColor: "#123456", iconSize: "small" } }),
      pin("p0000003", { preset: CAMP.id }),
      pin("p0000004"),
    ],
  );
  const pinOf = (r: MapDocument, id: string) => r.features.find((f) => f.id === id) as Record<string, unknown>;

  it("bake copies the preset style under each pin's own style, so the pins look the same", () => {
    const r = ok(removePreset(m, TOWN.id, "bake")).map;
    expect(r.pinPresets).toEqual([CAMP]);
    expect(pinOf(r, "p0000001")).not.toHaveProperty("preset");
    expect(pinOf(r, "p0000001").style).toEqual({ iconGlyph: "castle", iconColor: "#C0392B" });
    expect(pinOf(r, "p0000002").style).toEqual({ iconGlyph: "castle", iconColor: "#123456", iconSize: "small" });
    expect(pinOf(r, "p0000003").preset).toBe(CAMP.id);
    expect(validateMap(r).ok).toBe(true);
  });

  it("bake of a preset with no style leaves a pin with no style", () => {
    const r = ok(removePreset(m, CAMP.id, "bake")).map;
    expect(pinOf(r, "p0000003")).not.toHaveProperty("style");
    expect(pinOf(r, "p0000003")).not.toHaveProperty("preset");
  });

  it("unset only clears the reference", () => {
    const r = ok(removePreset(m, TOWN.id, "unset")).map;
    expect(pinOf(r, "p0000001")).not.toHaveProperty("preset");
    expect(pinOf(r, "p0000001")).not.toHaveProperty("style");
    expect(pinOf(r, "p0000002").style).toEqual({ iconColor: "#123456", iconSize: "small" });
  });

  it("drops the pinPresets key with the last preset", () => {
    const r = ok(removePreset(map([TOWN]), TOWN.id, "unset")).map;
    expect(r).not.toHaveProperty("pinPresets");
  });

  it("leaves untouched features shared and does not change the input", () => {
    const before = JSON.stringify(m);
    const r = ok(removePreset(m, TOWN.id, "bake")).map;
    expect(r.features[3]).toBe(m.features[3]);
    expect(JSON.stringify(m)).toBe(before);
  });

  it("fails for an unknown id", () => {
    expect(removePreset(m, "nope0000", "bake")).toEqual({ ok: false, error: 'preset "nope0000" does not exist' });
  });
});

describe("savePinAsPreset (spec pin-presets \"Save a pin's style as a preset\")", () => {
  const styled = (extra: Record<string, unknown>) => map([TOWN], [pin("p0000001", extra), pin("p0000002", { name: "Plain" }), { id: "f0000001", type: "folder", rank: "a1" } as Feature]);
  const apply = (m: MapDocument, name: string, from?: string) => {
    const r = savePinAsPreset(m, "p0000001", name, from);
    if (!r.ok) throw new Error(r.error);
    const store = new MapStore(m);
    expect(store.apply(r.op).ok).toBe(true);
    return { store, presetId: r.presetId };
  };

  it("saves a pin's own style as a preset and points the pin at it, in one undo step", () => {
    const m = styled({ style: { iconGlyph: "skull", iconColor: "#111111" } });
    const { store, presetId } = apply(m, "Dungeon");
    expect(store.map.pinPresets?.at(-1)).toEqual({ id: presetId, name: "Dungeon", style: { iconGlyph: "skull", iconColor: "#111111" } });
    const p = store.map.features.find((f) => f.id === "p0000001") as Record<string, unknown>;
    expect(p.preset).toBe(presetId);
    expect(p).not.toHaveProperty("style");
    expect(validateMap(store.map).ok).toBe(true);
    expect(store.undo()).toBe(true);
    expect(store.map).toEqual(m);
  });

  it("lays the pin's own style over its current preset's style and leaves defaults out", () => {
    const m = styled({ preset: TOWN.id, style: { iconColor: "#123456", iconSize: "small" } });
    const { store } = apply(m, "Small town");
    expect(store.map.pinPresets?.at(-1)?.style).toEqual({ iconGlyph: "castle", iconColor: "#123456", iconSize: "small" });
  });

  it("saves a pin that only has a preset", () => {
    const m = styled({ preset: TOWN.id });
    const { store } = apply(m, "Copy of town");
    expect(store.map.pinPresets?.at(-1)?.style).toEqual(TOWN.style);
  });

  it("sets from for the scope \"both\"", () => {
    const { store } = apply(styled({ style: { iconGlyph: "x" } }), "Camp", "lib00009");
    expect(store.map.pinPresets?.at(-1)?.from).toBe("lib00009");
  });

  it("refuses a pin with no style and no preset, an empty name, a non-pin and an unknown id", () => {
    const err = (m: MapDocument, id: string, name: string) => {
      const r = savePinAsPreset(m, id, name);
      return r.ok ? "" : r.error;
    };
    expect(err(styled({}), "p0000001", "A")).toMatch(/no style/);
    expect(err(styled({ style: { iconGlyph: "x" } }), "p0000001", "  ")).toMatch(/name/);
    expect(err(styled({}), "f0000001", "A")).toMatch(/only a pin/);
    expect(err(styled({}), "nope0000", "A")).toMatch(/does not exist/);
  });
});

describe("editedPreset", () => {
  it("renames with a trimmed name and keeps id, from and style", () => {
    expect(editedPreset(CAMP, { name: "  Camp 2 " })).toEqual({ ...CAMP, name: "Camp 2" });
    expect(editedPreset(TOWN, { name: "Village" })).toEqual({ ...TOWN, name: "Village" });
  });

  it("sets and clears style fields; clearing the last one drops the style", () => {
    expect(editedPreset(TOWN, { style: { iconColor: "#111111" } }).style).toEqual({ iconGlyph: "castle", iconColor: "#111111" });
    expect(editedPreset(TOWN, { style: { iconColor: undefined } }).style).toEqual({ iconGlyph: "castle" });
    const cleared = editedPreset(TOWN, { style: { iconColor: undefined, iconGlyph: undefined } });
    expect(cleared).not.toHaveProperty("style");
  });

  it("adds a style to a preset that has none, and does not change the input", () => {
    const before = JSON.stringify(CAMP);
    expect(editedPreset(CAMP, { style: { iconShape: "flag" } }).style).toEqual({ iconShape: "flag" });
    expect(JSON.stringify(CAMP)).toBe(before);
  });

  it("round-trips through upsertPreset", () => {
    const m = map([TOWN]);
    const r = ok(upsertPreset(m, editedPreset(TOWN, { name: "Village", style: { iconSize: "small" } })));
    expect(r.map.pinPresets?.[0]).toEqual({ id: TOWN.id, name: "Village", style: { iconGlyph: "castle", iconColor: "#C0392B", iconSize: "small" } });
  });
});
