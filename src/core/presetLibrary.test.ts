import { describe, expect, it } from "vitest";
import { MapStore } from "./document";
import {
  addLibraryPreset,
  describeStyle,
  differingPresets,
  libraryPresetSchema,
  libraryStatus,
  NAME_REQUIRED,
  normalizeChoice,
  planSavePinPreset,
  placementChoices,
  sameStyle,
  saveToLibrary,
  seedPresets,
  updateAllFromLibrary,
  updateFromLibrary,
  useLibraryPreset,
  type LibraryPreset,
} from "./presetLibrary";
import { validateMap, type MapDocument, type PinPreset } from "./schema";

const LIB_TOWN: LibraryPreset = { id: "lib00001", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
const LIB_CAMP: LibraryPreset = { id: "lib00002", name: "Camp", style: { iconGlyph: "tent" } };
const LIBRARY = [LIB_TOWN, LIB_CAMP];

const MAP_TOWN: PinPreset = { id: "k3f9a2xq", name: "Town (north)", from: "lib00001", style: { iconGlyph: "castle", iconColor: "#C0392B" } };

function map(presets: PinPreset[] | undefined): MapDocument {
  return {
    type: "mythical-map",
    version: 2,
    image: { path: "m.png", width: 512, height: 512 },
    ...(presets ? { pinPresets: presets } : {}),
    features: [],
  };
}

describe("sameStyle", () => {
  it("compares the stored fields only", () => {
    expect(sameStyle({ iconGlyph: "a" }, { iconGlyph: "a" })).toBe(true);
    expect(sameStyle({ iconGlyph: "a" }, { iconGlyph: "b" })).toBe(false);
    expect(sameStyle({ iconGlyph: "a" }, { iconGlyph: "a", iconSize: "small" })).toBe(false);
    expect(sameStyle(undefined, {})).toBe(true);
    expect(sameStyle({ iconGlyph: undefined }, undefined)).toBe(true);
  });

  it("ignores key order and the case of a colour", () => {
    expect(sameStyle({ iconColor: "#c0392b", iconGlyph: "x" }, { iconGlyph: "x", iconColor: "#C0392B" })).toBe(true);
  });
});

describe("libraryStatus and differingPresets", () => {
  it("reports none, missing, same and differs", () => {
    expect(libraryStatus({ id: "a0000001", name: "A" }, LIBRARY)).toBe("none");
    expect(libraryStatus({ ...MAP_TOWN, from: "gone0000" }, LIBRARY)).toBe("missing");
    expect(libraryStatus(MAP_TOWN, LIBRARY)).toBe("same");
    expect(libraryStatus({ ...MAP_TOWN, style: { iconGlyph: "tower" } }, LIBRARY)).toBe("differs");
  });

  it("a name that differs is not a difference", () => {
    expect(libraryStatus({ ...MAP_TOWN, name: "Village" }, LIBRARY)).toBe("same");
  });

  it("lists only the differing presets in map order", () => {
    const a: PinPreset = { ...MAP_TOWN, id: "a0000001", style: { iconGlyph: "x" } };
    const b: PinPreset = { ...MAP_TOWN, id: "a0000002" };
    const c: PinPreset = { id: "a0000003", name: "C", from: "lib00002", style: { iconGlyph: "y" } };
    expect(differingPresets(map([a, b, c]), LIBRARY).map((p) => p.id)).toEqual(["a0000001", "a0000003"]);
    expect(differingPresets(map(undefined), LIBRARY)).toEqual([]);
  });
});

describe("useLibraryPreset", () => {
  it("adds a copy with a new map id and from set", () => {
    const m = map([MAP_TOWN]);
    const r = useLibraryPreset(m, LIBRARY, "lib00002");
    expect(r.ok && r.op).toMatchObject({ type: "upsertPreset", preset: { name: "Camp", from: "lib00002", style: { iconGlyph: "tent" } } });
    expect(r.ok && r.presetId).not.toBe("lib00002");
    expect(r.ok && r.presetId).not.toBe(MAP_TOWN.id);
    expect(r.ok && r.op?.type === "upsertPreset" && r.op.preset.id).toBe(r.ok && r.presetId);
  });

  it("reuses the map preset whose from matches instead of adding a duplicate", () => {
    const r = useLibraryPreset(map([MAP_TOWN]), LIBRARY, "lib00001");
    expect(r).toEqual({ ok: true, presetId: MAP_TOWN.id });
  });

  it("fails for an unknown library id", () => {
    expect(useLibraryPreset(map(undefined), LIBRARY, "gone0000")).toEqual({ ok: false, error: 'library preset "gone0000" does not exist' });
  });

  it("applies cleanly to a map and gives a valid file", () => {
    const store = new MapStore(map(undefined));
    const r = useLibraryPreset(store.map, LIBRARY, "lib00001");
    if (!r.ok || !r.op) throw new Error("expected an op");
    expect(store.apply(r.op).ok).toBe(true);
    expect(validateMap(store.map).ok).toBe(true);
    expect(store.map.pinPresets?.[0]?.from).toBe("lib00001");
  });

  it("copies an empty library style as a preset with no style", () => {
    const r = useLibraryPreset(map(undefined), [{ id: "lib00003", name: "Plain", style: {} }], "lib00003");
    expect(r.ok && r.op?.type === "upsertPreset" && r.op.preset).not.toHaveProperty("style");
  });
});

describe("updateFromLibrary", () => {
  const differs: PinPreset = { ...MAP_TOWN, name: "Village", style: { iconGlyph: "tower" } };

  it("copies only the style and keeps the name and from", () => {
    const r = updateFromLibrary(map([differs]), LIBRARY, differs.id);
    expect(r).toEqual({ ok: true, op: { type: "upsertPreset", preset: { id: differs.id, name: "Village", from: "lib00001", style: LIB_TOWN.style } } });
  });

  it("changes every pin that uses the preset (a reference, applied to the map)", () => {
    const m: MapDocument = { ...map([differs]), features: [{ id: "p0000001", type: "pin", rank: "a0", pos: [0, 0], preset: differs.id }] };
    const store = new MapStore(m);
    const r = updateFromLibrary(store.map, LIBRARY, differs.id);
    if (!r.ok) throw new Error(r.error);
    store.apply(r.op);
    expect(store.map.pinPresets?.[0]?.style).toEqual(LIB_TOWN.style);
    expect(store.map.features).toBe(m.features);
    expect(store.undo()).toBe(true);
    expect(store.map.pinPresets?.[0]?.style).toEqual({ iconGlyph: "tower" });
  });

  it("refuses none, missing, same and unknown", () => {
    const err = (m: MapDocument, id: string) => {
      const r = updateFromLibrary(m, LIBRARY, id);
      return r.ok ? "" : r.error;
    };
    expect(err(map([{ id: "a0000001", name: "A" }]), "a0000001")).toMatch(/no library original/);
    expect(err(map([{ ...differs, from: "gone0000" }]), differs.id)).toMatch(/no longer exists/);
    expect(err(map([MAP_TOWN]), MAP_TOWN.id)).toMatch(/already matches/);
    expect(err(map([]), "nope0000")).toMatch(/does not exist/);
  });
});

describe("updateAllFromLibrary", () => {
  it("returns one batch over every differing preset, applied in one undo step", () => {
    const a: PinPreset = { ...MAP_TOWN, id: "a0000001", style: { iconGlyph: "x" } };
    const b: PinPreset = { id: "a0000002", name: "Camp", from: "lib00002", style: { iconGlyph: "y" } };
    const same: PinPreset = { ...MAP_TOWN, id: "a0000003" };
    const store = new MapStore(map([a, b, same]));
    const r = updateAllFromLibrary(store.map, LIBRARY);
    if (!r.ok) throw new Error(r.error);
    expect(r.op.type === "batch" && r.op.ops).toHaveLength(2);
    store.apply(r.op);
    expect(differingPresets(store.map, LIBRARY)).toEqual([]);
    expect(store.undo()).toBe(true);
    expect(differingPresets(store.map, LIBRARY)).toHaveLength(2);
    expect(store.canUndo).toBe(false);
  });

  it("fails when nothing differs", () => {
    expect(updateAllFromLibrary(map([MAP_TOWN]), LIBRARY)).toEqual({ ok: false, error: "no preset differs from the library" });
  });
});

describe("saveToLibrary", () => {
  it("replaces only the style of the entry that from names", () => {
    const preset: PinPreset = { ...MAP_TOWN, name: "Village", style: { iconGlyph: "tower" } };
    const r = saveToLibrary(LIBRARY, preset);
    expect(r).toEqual({ library: [{ ...LIB_TOWN, style: { iconGlyph: "tower" } }, LIB_CAMP], from: "lib00001", created: false });
    expect(LIBRARY[0]).toBe(LIB_TOWN);
  });

  it("adds an entry with a new id when there is no from", () => {
    const r = saveToLibrary(LIBRARY, { id: "a0000001", name: "Dungeon", style: { iconGlyph: "skull" } });
    expect(r.created).toBe(true);
    expect(r.library).toHaveLength(3);
    expect(r.library[2]).toEqual({ id: r.from, name: "Dungeon", style: { iconGlyph: "skull" } });
    expect(LIBRARY.map((p) => p.id)).not.toContain(r.from);
    expect(libraryPresetSchema.safeParse(r.library[2]).success).toBe(true);
  });

  it("adds an entry when from names a deleted library entry, and never touches the others", () => {
    const r = saveToLibrary(LIBRARY, { ...MAP_TOWN, from: "gone0000" });
    expect(r.created).toBe(true);
    expect(r.library.slice(0, 2)).toEqual(LIBRARY);
  });

  it("saves a preset with no style as an empty style", () => {
    expect(saveToLibrary([], { id: "a0000001", name: "Plain" }).library[0]?.style).toEqual({});
  });
});

describe("addLibraryPreset and seedPresets", () => {
  it("adds with a new id and a trimmed name, and refuses bad input", () => {
    const r = addLibraryPreset(LIBRARY, { name: " Fort ", style: { iconGlyph: "fort", iconColor: undefined } });
    expect(r.ok && r.library[2]).toMatchObject({ name: "Fort", style: { iconGlyph: "fort" } });
    expect(addLibraryPreset(LIBRARY, { name: " " }).ok).toBe(false);
    expect(addLibraryPreset(LIBRARY, { name: "A", style: { iconColor: "red" } }).ok).toBe(false);
  });

  it("copies every library preset with new unique ids and from set", () => {
    const seeded = seedPresets(LIBRARY);
    expect(seeded.map((p) => p.name)).toEqual(["Town", "Camp"]);
    expect(seeded.map((p) => p.from)).toEqual(["lib00001", "lib00002"]);
    expect(new Set(seeded.map((p) => p.id)).size).toBe(2);
    expect(seeded.some((p) => p.id.startsWith("lib0000"))).toBe(false);
    expect(validateMap(map(seeded)).ok).toBe(true);
    expect(seedPresets([])).toEqual([]);
  });
});

describe("placementChoices and normalizeChoice", () => {
  it("lists the map's presets in order, then the library presets the map has no copy of", () => {
    const m = map([MAP_TOWN, { id: "a0000001", name: "Mine" }]);
    const choices = placementChoices(m, LIBRARY);
    expect(choices.map.map((p) => p.name)).toEqual(["Town (north)", "Mine"]);
    expect(choices.library).toEqual([LIB_CAMP]);
  });

  it("offers the whole library to a map with no presets, and nothing for an empty library", () => {
    expect(placementChoices(map(undefined), LIBRARY)).toEqual({ map: [], library: LIBRARY });
    expect(placementChoices(map(undefined), [])).toEqual({ map: [], library: [] });
  });

  it("keeps a valid choice", () => {
    const m = map([MAP_TOWN]);
    expect(normalizeChoice(m, LIBRARY, { source: "map", id: MAP_TOWN.id })).toEqual({ source: "map", id: MAP_TOWN.id });
    expect(normalizeChoice(m, LIBRARY, { source: "library", id: "lib00002" })).toEqual({ source: "library", id: "lib00002" });
    expect(normalizeChoice(m, LIBRARY, null)).toBeNull();
  });

  it("drops a choice whose preset was deleted from the map or the library", () => {
    expect(normalizeChoice(map([]), LIBRARY, { source: "map", id: "gone0000" })).toBeNull();
    expect(normalizeChoice(map([]), LIBRARY, { source: "library", id: "gone0000" })).toBeNull();
  });

  it("turns a library choice into the map's copy once the map has one", () => {
    expect(normalizeChoice(map([MAP_TOWN]), LIBRARY, { source: "library", id: "lib00001" })).toEqual({ source: "map", id: MAP_TOWN.id });
    // The copy survives the library entry being deleted.
    expect(normalizeChoice(map([MAP_TOWN]), [], { source: "library", id: "lib00001" })).toEqual({ source: "map", id: MAP_TOWN.id });
  });
});

describe("planSavePinPreset (spec pin-presets \"Save a pin's style as a preset\")", () => {
  const pinMap = (pin: Record<string, unknown>, presets?: PinPreset[]): MapDocument => ({
    ...map(presets),
    features: [{ id: "p0000001", type: "pin", rank: "a0", pos: [0, 0], ...pin } as never],
  });
  const styled = pinMap({ style: { iconGlyph: "skull", iconColor: "#111111" } });
  const run = (m: MapDocument, scope: "map" | "library" | "both", name = "Dungeon") => planSavePinPreset(m, LIBRARY, "p0000001", name, scope);

  it("map: one batch op, no library change; the pin keeps its look", () => {
    const plan = run(styled, "map");
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.library).toBeUndefined();
    const store = new MapStore(styled);
    expect(store.apply(plan.op!).ok).toBe(true);
    expect(store.map.pinPresets?.[0]).toMatchObject({ name: "Dungeon", style: { iconGlyph: "skull", iconColor: "#111111" } });
    expect(store.map.pinPresets?.[0]).not.toHaveProperty("from");
    expect(store.map.features[0]).not.toHaveProperty("style");
  });

  it("library: adds an entry with the pin's style and plans no map edit", () => {
    const plan = run(styled, "library");
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.op).toBeUndefined();
    expect(plan.library).toHaveLength(3);
    expect(plan.library?.at(-1)).toMatchObject({ name: "Dungeon", style: { iconGlyph: "skull", iconColor: "#111111" } });
    expect(LIBRARY).toHaveLength(2);
  });

  it("both: the map preset's from is the new library id", () => {
    const plan = run(styled, "both", "Camp");
    if (!plan.ok) throw new Error(plan.error);
    const entry = plan.library?.at(-1);
    expect(entry?.name).toBe("Camp");
    const store = new MapStore(styled);
    store.apply(plan.op!);
    expect(store.map.pinPresets?.[0]?.from).toBe(entry?.id);
    expect(store.map.pinPresets?.[0]?.name).toBe("Camp");
  });

  it("lays the pin's style over its preset's style for the library too", () => {
    const m = pinMap({ preset: "k3f9a2xq", style: { iconColor: "#222222" } }, [MAP_TOWN]);
    const plan = run(m, "library");
    expect(plan.ok && plan.library?.at(-1)?.style).toEqual({ iconGlyph: "castle", iconColor: "#222222" });
  });

  it("trims the name and refuses an empty one for every scope", () => {
    const plan = run(styled, "library", "  Keep  ");
    expect(plan.ok && plan.library?.at(-1)?.name).toBe("Keep");
    for (const scope of ["map", "library", "both"] as const) expect(run(styled, scope, "   ")).toEqual({ ok: false, error: NAME_REQUIRED });
  });

  it("refuses a pin with nothing to save for every scope", () => {
    for (const scope of ["map", "library", "both"] as const) {
      const plan = run(pinMap({}), scope);
      expect(plan.ok ? "" : plan.error).toMatch(/no style/);
    }
  });
});

describe("describeStyle", () => {
  it("lists the four fields in order, with Default for a field that is not stored", () => {
    expect(describeStyle({ iconGlyph: "castle", iconColor: "#C0392B" })).toEqual([
      { label: "Icon", value: "castle" },
      { label: "Colour", value: "#C0392B" },
      { label: "Shape", value: "Default" },
      { label: "Size", value: "Default" },
    ]);
    expect(describeStyle(undefined).every((line) => line.value === "Default")).toBe(true);
  });
});
