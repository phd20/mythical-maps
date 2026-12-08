import { describe, expect, it } from "vitest";
import { App, MockElement } from "./mocks/obsidian";
import { MapStore } from "../src/core/document";
import type { RemoveMode } from "../src/core/presets";
import { saveToLibrary, type LibraryPreset } from "../src/core/presetLibrary";
import type { MapDocument, PinPreset } from "../src/core/schema";
import {
  LOCKED_REASON,
  NAME_NEEDED,
  NO_PRESETS_TEXT,
  PresetManagerModal,
  STATUS_LABELS,
  usageLabel,
} from "../src/obsidian/presetManagerModal";

const TOWN: PinPreset = { id: "k3f9a2xq", name: "Town", from: "lib00001", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
const CAMP: PinPreset = { id: "p81mz0cd", name: "Camp" };
const pin = (id: string, preset?: string, style?: object) => ({ id, type: "pin", rank: "a0", pos: [0, 0], ...(preset ? { preset } : {}), ...(style ? { style } : {}) });

function doc(presets: PinPreset[] | undefined, features: unknown[] = []): MapDocument {
  return { type: "mythical-map", version: 2, image: { path: "a.png", width: 10, height: 10 }, ...(presets ? { pinPresets: presets } : {}), features } as MapDocument;
}

function open(map: MapDocument, initialLibrary: LibraryPreset[] = [], answer: RemoveMode | null = "bake") {
  const library = [...initialLibrary];
  const store = new MapStore(map);
  const compared: Array<[string, string]> = [];
  const confirmed: string[][] = [];
  const answers = { update: true, updateAll: true };
  const listeners = new Set<() => void>();
  store.subscribe(() => listeners.forEach((l) => l()));
  const asked: Array<[string, number]> = [];
  const modal = new PresetManagerModal(new App() as never, {
    map: () => store.map,
    library: () => library,
    locked: () => store.isLocked,
    edit: (op) => store.apply(op),
    chooseDeleteMode: async (preset, usage) => {
      asked.push([preset.name, usage]);
      return answer;
    },
    chooseUpdate: async (preset, original) => {
      compared.push([preset.name, original.name]);
      return answers.update;
    },
    confirmUpdateAll: async (presets) => {
      confirmed.push(presets.map((p) => p.name));
      return answers.updateAll;
    },
    saveToLibrary: (preset) => {
      const saved = saveToLibrary(library, preset);
      if (saved.created) {
        const result = store.apply({ type: "upsertPreset", preset: { ...preset, from: saved.from } });
        if (!result.ok) return result;
      }
      library.splice(0, library.length, ...saved.library);
      return { ok: true };
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  });
  modal.open();
  const root = modal.contentEl as unknown as MockElement;
  const row = (id: string) => root.findAll((e) => e.attributes["data-preset-id"] === id)[0]!;
  const field = (id: string, key: string) =>
    row(id).findAll((e) => e.attributes["data-preset-field"] === key)[0]!.findAll((e) => e.tag === "input" || e.tag === "select")[0] as MockElement & { value: string; disabled: boolean };
  const fire = (el: MockElement, type: string) => el.listeners[type]?.forEach((cb) => cb({ type }));
  const set = (id: string, key: string, value: string) => {
    const el = field(id, key);
    el.value = value;
    fire(el, "change");
  };
  const errorOf = (id: string) => row(id).findAll((e) => e.classes.has("mythical-map-preset-error"))[0]!.text;
  const del = (id: string) => row(id).findAll((e) => e.attributes["data-preset-action"] === "delete")[0]! as MockElement & { disabled: boolean };
  const stored = (id: string) => store.map.pinPresets?.find((p) => p.id === id);
  const action = (id: string, key: string) => row(id).findAll((e) => e.attributes["data-preset-action"] === key)[0] as (MockElement & { disabled: boolean }) | undefined;
  const click = (el: MockElement | undefined) => el?.listeners.click?.forEach((cb) => cb({ type: "click" }));
  const message = () => root.findAll((e) => e.classes.has("mythical-map-preset-message"))[0]!.text;
  const updateAllButton = () => root.findAll((e) => e.attributes["data-preset-action"] === "update-all")[0] as (MockElement & { disabled: boolean }) | undefined;
  return { modal, store, root, row, field, set, errorOf, del, stored, asked, fire, library, compared, confirmed, answers, action, click, message, updateAllButton };
}

describe("PresetManagerModal (spec pin-presets \"Manage map presets\")", () => {
  it("lists each preset with its style, usage count and library status", () => {
    const m = doc([TOWN, CAMP], [pin("p0000001", TOWN.id), pin("p0000002", TOWN.id), pin("p0000003")]);
    const { row, field } = open(m, [{ id: "lib00001", name: "Town", style: { iconGlyph: "tent" } }]);
    expect(field(TOWN.id, "name").value).toBe("Town");
    expect(field(TOWN.id, "iconGlyph").value).toBe("castle");
    expect(field(TOWN.id, "iconColor").value).toBe("#c0392b");
    expect(field(TOWN.id, "iconShape").value).toBe("");
    const attr = (id: string, name: string) => row(id).findAll((e) => name in e.attributes)[0]!;
    expect(attr(TOWN.id, "data-preset-usage").text).toBe(usageLabel(2));
    expect(attr(TOWN.id, "data-preset-status").attributes["data-preset-status"]).toBe("differs");
    expect(attr(TOWN.id, "data-preset-status").text).toBe(STATUS_LABELS.differs);
    expect(attr(CAMP.id, "data-preset-usage").text).toBe(usageLabel(0));
    expect(attr(CAMP.id, "data-preset-status").text).toBe("");
  });

  it("says so when the map has no presets", () => {
    const { root } = open(doc(undefined));
    expect(root.findAll((e) => e.text === NO_PRESETS_TEXT)).toHaveLength(1);
  });

  it("renames in one op: pins keep their reference", () => {
    const { set, store, stored } = open(doc([TOWN], [pin("p0000001", TOWN.id)]));
    set(TOWN.id, "name", "  Village ");
    expect(stored(TOWN.id)).toEqual({ ...TOWN, name: "Village" });
    expect(store.map.features[0]).toMatchObject({ preset: TOWN.id });
    expect(store.undo()).toBe(true);
    expect(stored(TOWN.id)?.name).toBe("Town");
  });

  it("refuses an empty name, restores the box and says a name is needed", () => {
    const { set, field, errorOf, stored } = open(doc([TOWN]));
    set(TOWN.id, "name", "  ");
    expect(stored(TOWN.id)?.name).toBe("Town");
    expect(errorOf(TOWN.id)).toBe(NAME_NEEDED);
    expect(field(TOWN.id, "name").value).toBe("Town");
  });

  it("edits glyph, colour, shape and size, and clears a field when it is blank or Default", () => {
    const { set, stored } = open(doc([TOWN]));
    set(TOWN.id, "iconGlyph", " skull ");
    set(TOWN.id, "iconColor", "#00ff00");
    set(TOWN.id, "iconShape", "flag");
    set(TOWN.id, "iconSize", "small");
    expect(stored(TOWN.id)?.style).toEqual({ iconGlyph: "skull", iconColor: "#00FF00", iconShape: "flag", iconSize: "small" });
    set(TOWN.id, "iconGlyph", "");
    set(TOWN.id, "iconShape", "");
    expect(stored(TOWN.id)?.style).toEqual({ iconColor: "#00FF00", iconSize: "small" });
  });

  it("makes one undo step for each edit", () => {
    const { set, store, stored } = open(doc([TOWN]));
    set(TOWN.id, "iconSize", "small");
    expect(store.undo()).toBe(true);
    expect(stored(TOWN.id)).toEqual(TOWN);
    expect(store.canUndo).toBe(false);
  });

  it("uses a colour picker, not a text box, for the colour", () => {
    const { field } = open(doc([TOWN]));
    expect(field(TOWN.id, "iconColor").classes.has("mythical-map-preset-swatch")).toBe(true);
    expect(field(TOWN.id, "iconColor").value).toBe("#c0392b");
  });

  it("commits a picked colour when the picker loses focus without a change event, once", () => {
    const { field, fire, stored, store } = open(doc([TOWN]));
    const picker = field(TOWN.id, "iconColor");
    picker.value = "#00ff00";
    fire(picker, "input");
    fire(picker, "blur");
    fire(picker, "blur");
    expect(stored(TOWN.id)?.style).toEqual({ iconGlyph: "castle", iconColor: "#00FF00" });
    expect(store.undo()).toBe(true);
    expect(store.canUndo).toBe(false);
  });

  it("does not store the default colour when the picker is only focused and left", () => {
    const { field, fire, stored } = open(doc([{ ...TOWN, style: { iconGlyph: "castle" } }]));
    fire(field(TOWN.id, "iconColor"), "blur");
    expect(stored(TOWN.id)?.style).toEqual({ iconGlyph: "castle" });
  });

  it("removes the colour with the Default button, which is off when no colour is set", () => {
    const { action, click, stored } = open(doc([TOWN, { id: "p81mz0cd", name: "Camp" }]));
    expect(action("p81mz0cd", "colourDefault")?.disabled).toBe(true);
    click(action(TOWN.id, "colourDefault"));
    expect(stored(TOWN.id)?.style).toEqual({ iconGlyph: "castle" });
  });

  it("deletes a used preset with the copy choice: pins keep the look, one undo restores", async () => {
    const { modal, store, asked } = open(doc([TOWN], [pin("p0000001", TOWN.id), pin("p0000002", TOWN.id, { iconSize: "small" })]), [], "bake");
    const before = store.map;
    await modal.remove(TOWN);
    expect(asked).toEqual([["Town", 2]]);
    expect(store.map.pinPresets).toBeUndefined();
    expect(store.map.features[0]).toMatchObject({ style: TOWN.style });
    expect(store.map.features[1]).toMatchObject({ style: { ...TOWN.style, iconSize: "small" } });
    expect(store.map.features[0]).not.toHaveProperty("preset");
    expect(store.undo()).toBe(true);
    expect(store.map).toEqual(before);
  });

  it("deletes a used preset with the leave-unstyled choice", async () => {
    const { modal, store } = open(doc([TOWN], [pin("p0000001", TOWN.id)]), [], "unset");
    await modal.remove(TOWN);
    expect(store.map.pinPresets).toBeUndefined();
    expect(store.map.features[0]).not.toHaveProperty("style");
    expect(store.map.features[0]).not.toHaveProperty("preset");
  });

  it("changes nothing when the delete is cancelled", async () => {
    const { modal, store } = open(doc([TOWN], [pin("p0000001", TOWN.id)]), [], null);
    const before = store.map;
    await modal.remove(TOWN);
    expect(store.map).toBe(before);
  });

  it("deletes an unused preset at once, with no question", async () => {
    const { modal, store, asked } = open(doc([TOWN, CAMP]));
    await modal.remove(CAMP);
    expect(asked).toEqual([]);
    expect(store.map.pinPresets).toEqual([TOWN]);
  });

  it("deletes from the Delete button", async () => {
    const { del, store } = open(doc([TOWN, CAMP]));
    del(CAMP.id).listeners.click?.forEach((cb) => cb({ type: "click" }));
    await Promise.resolve();
    expect(store.map.pinPresets).toEqual([TOWN]);
  });

  it("draws again after a change from outside, such as undo", () => {
    const { set, store, field } = open(doc([TOWN]));
    set(TOWN.id, "name", "Village");
    expect(field(TOWN.id, "name").value).toBe("Village");
    store.undo();
    expect(field(TOWN.id, "name").value).toBe("Town");
  });

  it("disables every control with a reason while locked, and refuses a delete", async () => {
    const { store, root, field, del, modal } = open(doc([TOWN]));
    store.lock();
    modal.render();
    expect(root.findAll((e) => e.text === LOCKED_REASON)).toHaveLength(1);
    for (const key of ["name", "iconGlyph", "iconColor", "iconShape", "iconSize"]) expect(field(TOWN.id, key).disabled).toBe(true);
    expect(del(TOWN.id).disabled).toBe(true);
    await modal.remove(TOWN);
    expect(store.map.pinPresets).toEqual([TOWN]);
  });

  it("shows an edit refused by the model next to the row", () => {
    const { store, set, errorOf, stored } = open(doc([TOWN]));
    store.lock();
    set(TOWN.id, "iconSize", "small");
    expect(errorOf(TOWN.id)).not.toBe("");
    expect(stored(TOWN.id)).toEqual(TOWN);
  });

  it("stops listening when closed", () => {
    const { modal, store, root } = open(doc([TOWN]));
    modal.close();
    expect(() => store.apply({ type: "upsertPreset", preset: { ...TOWN, name: "X" } })).not.toThrow();
    expect(root.findAll((e) => e.attributes["data-preset-id"] !== undefined)).toHaveLength(0);
  });
});

describe("PresetManagerModal and the library (spec pin-presets \"Update from library\", \"Save to library\")", () => {
  const LIB_TOWN: LibraryPreset = { id: "lib00001", name: "Town", style: { iconGlyph: "castle", iconColor: "#0000FF" } };
  const differing = () => open(doc([TOWN, CAMP], [pin("p0000001", TOWN.id)]), [LIB_TOWN]);

  it("shows a badge and Update for a preset that differs, and neither for one that matches", () => {
    const t = differing();
    expect(t.action(TOWN.id, "update")).toBeDefined();
    const same = open(doc([{ ...TOWN, style: LIB_TOWN.style }]), [LIB_TOWN]);
    expect(same.action(TOWN.id, "update")).toBeUndefined();
    expect(same.row(TOWN.id).findAll((e) => e.attributes["data-preset-status"] === "same")).toHaveLength(1);
    expect(same.updateAllButton()).toBeUndefined();
  });

  it("matches colours without regard to case", () => {
    const t = open(doc([{ ...TOWN, style: { iconGlyph: "castle", iconColor: "#0000ff" } }]), [LIB_TOWN]);
    expect(t.action(TOWN.id, "update")).toBeUndefined();
  });

  it("Update shows both styles, then takes the library style and keeps the name; one undo restores", async () => {
    const t = open(doc([{ ...TOWN, name: "Town (north)" }], [pin("p0000001", TOWN.id)]), [LIB_TOWN]);
    await t.modal.update(t.stored(TOWN.id)!);
    expect(t.compared).toEqual([["Town (north)", "Town"]]);
    expect(t.stored(TOWN.id)).toEqual({ id: TOWN.id, name: "Town (north)", from: "lib00001", style: LIB_TOWN.style });
    expect(t.store.undo()).toBe(true);
    expect(t.stored(TOWN.id)?.style).toEqual(TOWN.style);
  });

  it("Keep changes nothing, and the badge stays", async () => {
    const t = differing();
    t.answers.update = false;
    const before = t.store.map;
    await t.modal.update(TOWN);
    expect(t.store.map).toBe(before);
    expect(t.action(TOWN.id, "update")).toBeDefined();
  });

  it("offers no Update for a preset whose library entry is gone, shows Not in library, and keeps from", async () => {
    const t = open(doc([TOWN]), []);
    expect(t.action(TOWN.id, "update")).toBeUndefined();
    expect(t.row(TOWN.id).findAll((e) => e.text === STATUS_LABELS.missing)).toHaveLength(1);
    await t.modal.update(TOWN);
    expect(t.compared).toEqual([]);
    expect(t.message()).not.toBe("");
    expect(t.stored(TOWN.id)?.from).toBe("lib00001");
  });

  it("Update all asks once with the names and applies one undo step", async () => {
    const LIB_CAMP: LibraryPreset = { id: "lib00002", name: "Camp", style: { iconGlyph: "tent" } };
    const m = doc([TOWN, { ...CAMP, from: "lib00002", style: { iconGlyph: "x" } }, { id: "same0001", name: "Same", from: "lib00003", style: { iconGlyph: "g" } }]);
    const t = open(m, [LIB_TOWN, LIB_CAMP, { id: "lib00003", name: "Same", style: { iconGlyph: "g" } }]);
    expect(t.updateAllButton()?.text).toBe("Update all (2)");
    await t.modal.updateAll();
    expect(t.confirmed).toEqual([["Town", "Camp"]]);
    expect(t.stored(TOWN.id)?.style).toEqual(LIB_TOWN.style);
    expect(t.stored(CAMP.id)?.style).toEqual(LIB_CAMP.style);
    expect(t.store.undo()).toBe(true);
    expect(t.stored(TOWN.id)?.style).toEqual(TOWN.style);
    expect(t.stored(CAMP.id)?.style).toEqual({ iconGlyph: "x" });
  });

  it("Update all changes nothing when cancelled", async () => {
    const t = differing();
    t.answers.updateAll = false;
    const before = t.store.map;
    await t.modal.updateAll();
    expect(t.store.map).toBe(before);
  });

  it("refuses Update and Update all while locked, with the controls disabled", async () => {
    const t = differing();
    t.store.lock();
    t.modal.render();
    expect(t.action(TOWN.id, "update")?.disabled).toBe(true);
    expect(t.updateAllButton()?.disabled).toBe(true);
    const before = t.store.map;
    await t.modal.update(TOWN);
    expect(t.message()).not.toBe("");
    await t.modal.updateAll();
    expect(t.store.map).toBe(before);
  });

  it("Save to library replaces only the style of the entry that from names, and does not edit the map", () => {
    const t = differing();
    const before = t.store.map;
    t.click(t.action(TOWN.id, "save-to-library"));
    expect(t.library).toEqual([{ ...LIB_TOWN, style: TOWN.style }]);
    expect(t.store.map).toBe(before);
    expect(t.store.canUndo).toBe(false);
  });

  it("Save to library adds a new entry for a preset with no from, and sets from", () => {
    const t = differing();
    t.click(t.action(CAMP.id, "save-to-library"));
    expect(t.library).toHaveLength(2);
    expect(t.library[1]).toMatchObject({ name: "Camp" });
    expect(t.stored(CAMP.id)?.from).toBe(t.library[1]?.id);
  });

  it("Save to library is allowed while locked for an existing entry, and disabled with a reason for a new one", () => {
    const t = differing();
    t.store.lock();
    t.modal.render();
    expect(t.action(TOWN.id, "save-to-library")?.disabled).toBe(false);
    expect(t.action(CAMP.id, "save-to-library")?.disabled).toBe(true);
    expect(t.action(CAMP.id, "save-to-library")?.attributes.title).toBeTruthy();
    t.click(t.action(TOWN.id, "save-to-library"));
    expect(t.library[0]?.style).toEqual(TOWN.style);
  });
});
