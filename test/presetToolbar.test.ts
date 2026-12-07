import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { App, Menu, MockElement, TFile, WorkspaceLeaf } from "./mocks/obsidian";
import { ADD_PIN_HERE, LOCKED_NOTICE, MapView } from "../src/obsidian/mapView";
import type { BaseMapHandle, BaseMapOptions } from "../src/ui/baseMap";
import { choiceFromValue, choiceValue, LIBRARY_GROUP_LABEL, NO_PRESET_LABEL } from "../src/ui/toolbar";
import { children } from "../src/core/features";
import type { LibraryPreset } from "../src/core/presetLibrary";
import type { Feature, PinPreset } from "../src/core/schema";

const MAP = readFileSync(fileURLToPath(new URL("../test-vault/Maps/all-types.map", import.meta.url)), "utf8");

const TOWN: PinPreset = { id: "k3f9a2xq", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
const LIB_DUNGEON: LibraryPreset = { id: "lib00001", name: "Dungeon", style: { iconGlyph: "skull" } };
const LIB_CAMP: LibraryPreset = { id: "lib00002", name: "Camp", style: { iconGlyph: "tent" } };

function open(library: LibraryPreset[] = [LIB_DUNGEON, LIB_CAMP]) {
  const view = new MapView(new WorkspaceLeaf(new App()) as never);
  const mounts: { options: BaseMapOptions }[] = [];
  view.mountMap = (_parent, options) => {
    mounts.push({ options });
    return { refresh() {}, destroy() {}, render() {}, fit() {}, currentViewport: () => null } as unknown as BaseMapHandle;
  };
  const notices: string[] = [];
  view.notify = (m) => notices.push(m);
  let lib = library;
  view.presetLibrary = () => lib;
  (view as unknown as { loadFile(f: TFile, d: string): void }).loadFile(new TFile("Maps/all-types.map"), MAP);
  const content = view.contentEl as unknown as MockElement;
  const select = () => content.findAll((e) => e.tag === "select")[0]!;
  const options = () => select().findAll((e) => e.tag === "option").map((o) => ({ value: o.value, text: o.text }));
  const choose = (value: string) => {
    select().value = value;
    select().fire("change");
  };
  const click = (shiftKey = false) => mounts.at(-1)!.options.pointer!.onClick?.([-10, 20], { shiftKey } as MouseEvent);
  const pins = () => view.mapStore!.map.features.filter((f): f is Extract<Feature, { type: "pin" }> => f.type === "pin");
  return { view, content, notices, select, options, choose, click, pins, setLibrary: (l: LibraryPreset[]) => (lib = l), mounts };
}

describe("choiceValue and choiceFromValue", () => {
  it("round-trips map and library choices, and reads anything else as none", () => {
    expect(choiceValue(null)).toBe("");
    expect(choiceValue({ source: "map", id: "k3f9a2xq" })).toBe("map:k3f9a2xq");
    expect(choiceFromValue("map:k3f9a2xq")).toEqual({ source: "map", id: "k3f9a2xq" });
    expect(choiceFromValue("library:lib00001")).toEqual({ source: "library", id: "lib00001" });
    for (const bad of ["", "x", "other:abc", "map:", ":x"]) expect(choiceFromValue(bad)).toBeNull();
  });
});

describe("preset dropdown in the toolbar (spec pin-presets \"Choose a preset when placing pins\")", () => {
  it("lists No preset, the map's presets in order, then a Library group of unused library presets", () => {
    const { view, options, select } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    expect(options()).toEqual([
      { value: "", text: NO_PRESET_LABEL },
      { value: "map:k3f9a2xq", text: "Town" },
      { value: "library:lib00001", text: "Dungeon" },
      { value: "library:lib00002", text: "Camp" },
    ]);
    const group = select().findAll((e) => e.tag === "optgroup")[0]!;
    expect(group.attributes.label).toBe(LIBRARY_GROUP_LABEL);
    expect(group.findAll((e) => e.tag === "option").map((o) => o.text)).toEqual(["Dungeon", "Camp"]);
  });

  it("has only No preset for a map and library with none", () => {
    const { options } = open([]);
    expect(options()).toEqual([{ value: "", text: NO_PRESET_LABEL }]);
  });

  it("is shown in Pin mode only", () => {
    const { view, select } = open();
    expect(select().hasClass("is-hidden")).toBe(true);
    view.setEditMode("pin");
    expect(select().hasClass("is-hidden")).toBe(false);
    view.setEditMode("label");
    expect(select().hasClass("is-hidden")).toBe(true);
  });

  it("defaults to no preset, and a pin placed then has no preset and no style", () => {
    const { view, click, pins, select } = open();
    view.setEditMode("pin");
    expect(select().value).toBe("");
    click();
    expect(pins().at(-1)).not.toHaveProperty("preset");
    expect(pins().at(-1)).not.toHaveProperty("style");
  });

  it("places three pins with a map preset: each references it and stores no style", () => {
    const { view, choose, click, pins } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    choose("map:k3f9a2xq");
    const before = pins().length;
    click();
    click();
    click();
    const placed = pins().slice(before);
    expect(placed).toHaveLength(3);
    expect(placed.every((p) => p.preset === "k3f9a2xq" && p.style === undefined)).toBe(true);
    expect(view.activePreset).toEqual({ source: "map", id: "k3f9a2xq" });
  });

  it("copies a library preset into the map at the first placement, in one undo step with the pin", () => {
    const { view, choose, click, pins, select } = open();
    view.setEditMode("pin");
    choose("library:lib00001");
    const store = view.mapStore!;
    const before = store.map;
    click();
    const presets = store.map.pinPresets ?? [];
    expect(presets).toHaveLength(1);
    expect(presets[0]).toMatchObject({ name: "Dungeon", from: "lib00001", style: { iconGlyph: "skull" } });
    expect(pins().at(-1)?.preset).toBe(presets[0]?.id);
    // The choice now stands for the map's copy; the library entry leaves the Library group.
    expect(view.activePreset).toEqual({ source: "map", id: presets[0]?.id });
    expect(select().value).toBe(`map:${presets[0]?.id}`);
    // A second placement adds no second copy.
    click();
    expect(store.map.pinPresets).toHaveLength(1);
    // Undo removes the second pin, then the first pin together with the copied preset.
    expect(view.undo()).toBe(true);
    expect(view.undo()).toBe(true);
    expect(store.map).toEqual(before);
  });

  it("writes nothing when the user only picks", () => {
    const { view, choose } = open();
    view.setEditMode("pin");
    const store = view.mapStore!;
    choose("library:lib00001");
    expect(store.dirty).toBe(false);
    expect(store.canUndo).toBe(false);
    expect(store.map.pinPresets).toBeUndefined();
  });

  it("uses the choice for Shift-click in any mode and for Add pin here", () => {
    const { view, choose, click, pins, mounts } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    choose("map:k3f9a2xq");
    view.setEditMode("select");
    click(true);
    expect(pins().at(-1)?.preset).toBe("k3f9a2xq");
    // The map context menu.
    const shown: Menu[] = [];
    const orig = Menu.prototype.showAtMouseEvent;
    Menu.prototype.showAtMouseEvent = function (this: Menu, e: unknown) {
      shown.push(this);
      return orig.call(this, e);
    };
    try {
      mounts.at(-1)!.options.pointer!.onContextMenu?.([-7, 8], {} as MouseEvent);
    } finally {
      Menu.prototype.showAtMouseEvent = orig;
    }
    expect(shown[0]?.items[0]?.title).toBe(ADD_PIN_HERE);
    shown[0]?.items[0]?.clickHandler?.({});
    expect(pins().at(-1)).toMatchObject({ pos: [-7, 8], preset: "k3f9a2xq" });
  });

  it("does not give a label a preset", () => {
    const { view, choose, click } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    choose("map:k3f9a2xq");
    view.setEditMode("label");
    click();
    const created = children(view.mapStore!.map, null).at(-1)!;
    expect(created.type).toBe("label");
    expect(created).not.toHaveProperty("preset");
  });

  it("falls back to none when the chosen preset is deleted, and when a library entry is removed", () => {
    const { view, choose, select, setLibrary } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    choose("map:k3f9a2xq");
    view.edit({ type: "deletePreset", id: "k3f9a2xq", mode: "unset" });
    expect(view.activePreset).toBeNull();
    expect(select().value).toBe("");
    choose("library:lib00002");
    setLibrary([LIB_DUNGEON]);
    view.refreshStyles();
    expect(view.activePreset).toBeNull();
    expect(select().value).toBe("");
  });

  it("follows a library change after refreshStyles", () => {
    const { view, options, setLibrary } = open([]);
    setLibrary([LIB_CAMP]);
    view.refreshStyles();
    expect(options().map((o) => o.text)).toEqual([NO_PRESET_LABEL, "Camp"]);
  });

  it("works while locked: the dropdown changes, placement is refused with the notice", () => {
    const { view, choose, click, notices, pins } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    view.setLocked(true);
    const before = pins().length;
    choose("map:k3f9a2xq");
    expect(view.activePreset).toEqual({ source: "map", id: "k3f9a2xq" });
    click();
    expect(pins()).toHaveLength(before);
    expect(notices.at(-1)).toBe(LOCKED_NOTICE);
  });

  it("keeps the choice per view across a re-render of the toolbar", () => {
    const { view, choose, select, mounts } = open();
    view.edit({ type: "upsertPreset", preset: TOWN });
    view.setEditMode("pin");
    choose("map:k3f9a2xq");
    const count = mounts.length;
    (view as unknown as { render(): void }).render();
    expect(mounts.length).toBeGreaterThan(count);
    expect(select().value).toBe("map:k3f9a2xq");
  });
});

describe("MapView.savePinAsPreset (spec pin-presets \"Save a pin's style as a preset\")", () => {
  function withPin() {
    const h = open();
    const saved: LibraryPreset[][] = [];
    h.view.saveLibrary = (lib) => saved.push(lib);
    const added = h.view.edit({ type: "insert", feature: { type: "pin", pos: [3, 4], style: { iconGlyph: "skull", iconColor: "#111111" } } } as never);
    if (!added.ok || !added.id) throw new Error("no pin");
    return { ...h, saved, id: added.id };
  }

  it("scope map: edits the map in one undo step and leaves the library alone", () => {
    const { view, id, saved } = withPin();
    const store = view.mapStore!;
    const before = store.map;
    expect(view.savePinAsPreset(id, "Dungeon", "map")).toEqual({ ok: true });
    expect(store.map.pinPresets).toHaveLength(1);
    expect(store.map.features.find((f) => f.id === id)).toMatchObject({ preset: store.map.pinPresets?.[0]?.id });
    expect(saved).toEqual([]);
    expect(view.undo()).toBe(true);
    expect(store.map).toEqual(before);
  });

  it("scope library: changes the library and writes no map edit", () => {
    const { view, id, saved } = withPin();
    const store = view.mapStore!;
    const before = store.map;
    expect(view.savePinAsPreset(id, "Dungeon", "library")).toEqual({ ok: true });
    expect(store.map).toBe(before);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.at(-1)).toMatchObject({ name: "Dungeon", style: { iconGlyph: "skull", iconColor: "#111111" } });
  });

  it("scope both: the map preset comes from the new library entry", () => {
    const { view, id, saved } = withPin();
    expect(view.savePinAsPreset(id, "Camp", "both")).toEqual({ ok: true });
    expect(view.mapStore!.map.pinPresets?.[0]?.from).toBe(saved[0]?.at(-1)?.id);
  });

  it("while locked: a map scope changes nothing and says why; the library scope still works", () => {
    const { view, id, saved, notices } = withPin();
    view.setLocked(true);
    const before = view.mapStore!.map;
    for (const scope of ["map", "both"] as const) {
      const result = view.savePinAsPreset(id, "Dungeon", scope);
      expect(result).toEqual({ ok: false, error: LOCKED_NOTICE });
    }
    expect(view.mapStore!.map).toBe(before);
    expect(saved).toEqual([]);
    expect(notices.at(-1)).toBe(LOCKED_NOTICE);
    expect(view.savePinAsPreset(id, "Dungeon", "library")).toEqual({ ok: true });
    expect(saved).toHaveLength(1);
  });

  it("refuses an empty name and an unknown pin", () => {
    const { view, id, saved } = withPin();
    expect(view.savePinAsPreset(id, " ", "map").ok).toBe(false);
    expect(view.savePinAsPreset("nope0000", "A", "library").ok).toBe(false);
    expect(saved).toEqual([]);
  });
});

describe("MapView.savePresetToLibrary and the library hooks (spec pin-presets \"Save to library\")", () => {
  const LIB: LibraryPreset = { id: "lib00001", name: "Town", style: { iconGlyph: "tent" } };
  function withPreset(from?: string) {
    const h = open([LIB]);
    const saved: LibraryPreset[][] = [];
    h.view.saveLibrary = (lib) => saved.push(lib);
    h.view.edit({ type: "upsertPreset", preset: { ...TOWN, ...(from ? { from } : {}) } });
    return { ...h, saved };
  }

  it("pushes the style to the entry that from names, with no map edit, even while locked", () => {
    const { view, saved } = withPreset("lib00001");
    view.setLocked(true);
    const before = view.mapStore!.map;
    expect(view.savePresetToLibrary(TOWN.id)).toEqual({ ok: true });
    expect(view.mapStore!.map).toBe(before);
    expect(saved[0]).toEqual([{ ...LIB, style: TOWN.style }]);
  });

  it("adds a new entry and sets from for a preset with none", () => {
    const { view, saved } = withPreset();
    expect(view.savePresetToLibrary(TOWN.id)).toEqual({ ok: true });
    const entry = saved[0]?.at(-1);
    expect(entry).toMatchObject({ name: "Town", style: TOWN.style });
    expect(view.mapStore!.map.pinPresets?.[0]?.from).toBe(entry?.id);
  });

  it("leaves the library alone when the map edit is refused by the lock", () => {
    const { view, saved } = withPreset();
    view.setLocked(true);
    expect(view.savePresetToLibrary(TOWN.id)).toEqual({ ok: false, error: LOCKED_NOTICE });
    expect(saved).toEqual([]);
  });

  it("refuses an unknown preset", () => {
    const { view } = withPreset();
    expect(view.savePresetToLibrary("nope0000").ok).toBe(false);
  });

  it("tells listeners when the library changes, so the panel count follows", () => {
    const { view } = withPreset();
    let calls = 0;
    view.onViewChange(() => calls++);
    view.refreshStyles();
    expect(calls).toBe(1);
    expect(view.libraryPresets()).toEqual([LIB]);
  });
});
