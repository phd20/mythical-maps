import { beforeAll, describe, expect, it } from "vitest";
import { MockElement } from "./mocks/obsidian";
import { MapStore, type ApplyResult } from "../src/core/document";
import type { Feature, MapDocument } from "../src/core/schema";
import { PropertiesForm, SAVE_PRESET_LABEL, type PropertiesFormHost } from "../src/ui/propertiesForm";
import type { EditOp } from "../src/obsidian/mapView";

// The shared mock element is minimal; add the few DOM members the form touches.
beforeAll(() => {
  const proto = MockElement.prototype as unknown as Record<string, unknown>;
  proto.setText ??= function (this: MockElement, text: string) {
    this.text = text;
  };
  for (const name of ["remove", "focus"]) proto[name] ??= function () {};
});

type Input = MockElement & { value: string; checked: boolean };

const pin = (id: string, extra: Partial<Feature> = {}): Feature =>
  ({ id, type: "pin", rank: "a0", name: "Inn", pos: [1, 1], style: { iconColor: "#112233" }, ...extra }) as Feature;
const doc = (features: Feature[]): MapDocument =>
  ({ type: "mythical-map", version: 2, image: { path: "a.png", width: 10, height: 10 }, features }) as unknown as MapDocument;

function setup(
  features: Feature[],
  selected: string | null = "pinaaaaa",
  chooseLink?: PropertiesFormHost["chooseLink"],
  suggestIcons?: PropertiesFormHost["suggestIcons"],
  savePreset?: PropertiesFormHost["savePreset"],
  libraryPresets?: PropertiesFormHost["libraryPresets"],
  locked?: PropertiesFormHost["locked"],
) {
  const store = new MapStore(doc(features));
  const ops: EditOp[] = [];
  const parent = new MockElement() as unknown as HTMLElement;
  const form = new PropertiesForm(parent, {
    edit: (op): ApplyResult => {
      ops.push(op);
      return store.apply(op);
    },
    chooseLink,
    suggestIcons,
    savePreset,
    libraryPresets,
    locked,
  });
  store.subscribe((map) => form.update(map));
  form.update(store.map);
  form.setSelected(selected);
  const root = form.el as unknown as MockElement;
  const input = (key: string): Input => {
    const found = root.findAll((e) => e.attributes["data-field-input"] === key)[0];
    if (!found) throw new Error(`no input ${key}`);
    return found as Input;
  };
  const fire = (el: MockElement, type: string, evt: object = {}) => {
    for (const cb of el.listeners[type] ?? []) cb({ type, ...evt });
  };
  /** Type a value into a field and commit it, as a user does. */
  const enter = (key: string, value: string) => {
    const el = input(key);
    el.value = value;
    fire(el, "input");
    fire(el, "change");
  };
  const error = (key: string) =>
    root.findAll((e) => e.attributes["data-field"] === key)[0]?.findAll((e) => e.classes.has("mythical-map-props-error"))[0]?.text ?? "";
  const stored = (): Feature => store.map.features[0] as Feature;
  return { store, form, ops, root, input, enter, fire, error, stored };
}

describe("PropertiesForm link picker", () => {
  const choose = (t: ReturnType<typeof setup>) => {
    const button = t.root.findAll((e) => e.attributes["data-field-choose"] === "link")[0];
    if (!button) throw new Error("no choose button");
    t.fire(button, "click");
  };

  it("has no Choose button without a picker host", () => {
    const t = setup([pin("pinaaaaa")]);
    expect(t.root.findAll((e) => e.attributes["data-field-choose"] === "link")).toHaveLength(0);
  });

  it("sets the link from the picked linktext through one update op", () => {
    let seen: string | null = null;
    const t = setup([pin("pinaaaaa")], "pinaaaaa", (current, done) => {
      seen = current;
      done("Places/Westmarch");
    });
    choose(t);
    expect(seen).toBe("");
    expect(t.ops).toHaveLength(1);
    expect((t.stored() as { link?: string }).link).toBe("Places/Westmarch");
    expect(t.input("link").value).toBe("Places/Westmarch");
  });

  it("clears the link when the picker returns null, and passes the current link", () => {
    let seen: string | null = null;
    const t = setup([pin("pinaaaaa", { link: "Inn" } as Partial<Feature>)], "pinaaaaa", (current, done) => {
      seen = current;
      done(null);
    });
    choose(t);
    expect(seen).toBe("Inn");
    expect((t.stored() as { link?: string }).link).toBeUndefined();
  });
});

describe("PropertiesForm naming from the chosen note", () => {
  const choose = (t: ReturnType<typeof setup>) => t.fire(t.root.findAll((e) => e.attributes["data-field-choose"] === "link")[0]!, "click");
  const named = (t: ReturnType<typeof setup>) => t.stored() as { name?: string; link?: string };

  it("names an unnamed pin in the same edit, so one undo removes both", () => {
    const t = setup([pin("pinaaaaa", { name: undefined } as Partial<Feature>)], "pinaaaaa", (_c, done) => done("Places/Westmarch"));
    choose(t);
    expect(t.ops).toHaveLength(1);
    expect(named(t)).toMatchObject({ link: "Places/Westmarch", name: "Westmarch" });
    expect(t.input("name").value).toBe("Westmarch");
    t.store.undo();
    expect(named(t).link).toBeUndefined();
    expect(named(t).name).toBeUndefined();
  });

  it("keeps an existing name", () => {
    const t = setup([pin("pinaaaaa")], "pinaaaaa", (_c, done) => done("Places/Westmarch"));
    choose(t);
    expect(named(t)).toMatchObject({ link: "Places/Westmarch", name: "Inn" });
  });

  it("names an unnamed pin when its current note is chosen again, and does nothing once named", () => {
    const t = setup([pin("pinaaaaa", { name: undefined, link: "Westmarch" } as Partial<Feature>)], "pinaaaaa", (_c, done) => done("Westmarch"));
    choose(t);
    expect(named(t).name).toBe("Westmarch");
    choose(t);
    expect(t.ops).toHaveLength(1);
  });
});

describe("PropertiesForm colour picker", () => {
  const stored = (t: ReturnType<typeof setup>) => (t.stored() as { style?: { iconColor?: string } }).style?.iconColor;

  it("shows the stored colour, and the default when none is stored", () => {
    expect(setup([pin("pinaaaaa")]).input("iconColor.picker").value).toBe("#112233");
    expect(setup([pin("pinaaaaa", { style: undefined } as Partial<Feature>)]).input("iconColor.picker").value).toBe("#a7a7a7");
  });

  it("follows the picker in the text box and commits once on change", () => {
    const t = setup([pin("pinaaaaa")]);
    const swatch = t.input("iconColor.picker");
    swatch.value = "#aa0000";
    t.fire(swatch, "input");
    swatch.value = "#ff0000";
    t.fire(swatch, "input");
    expect(t.input("iconColor").value).toBe("#FF0000");
    expect(t.ops).toHaveLength(0);
    t.fire(swatch, "change");
    expect(t.ops).toHaveLength(1);
    expect(stored(t)).toBe("#FF0000");
  });

  it("commits a picked colour when the picker loses focus without a change event", () => {
    const t = setup([pin("pinaaaaa")]);
    const swatch = t.input("iconColor.picker");
    swatch.value = "#ff0000";
    t.fire(swatch, "input");
    t.fire(swatch, "blur");
    expect(t.ops).toHaveLength(1);
    expect(stored(t)).toBe("#FF0000");
    expect(t.input("iconColor").value).toBe("#FF0000");
  });

  it("makes one edit when change and then blur both arrive", () => {
    const t = setup([pin("pinaaaaa")]);
    const swatch = t.input("iconColor.picker");
    swatch.value = "#ff0000";
    t.fire(swatch, "input");
    t.fire(swatch, "change");
    t.fire(swatch, "blur");
    expect(t.ops).toHaveLength(1);
  });

  it("follows typed colours and falls back to the default when emptied", () => {
    const t = setup([pin("pinaaaaa")]);
    t.enter("iconColor", "#00FF00");
    expect(t.input("iconColor.picker").value).toBe("#00ff00");
    t.enter("iconColor", "nope");
    expect(t.input("iconColor.picker").value).toBe("#00ff00");
    t.enter("iconColor", "");
    expect(stored(t)).toBeUndefined();
    expect(t.input("iconColor.picker").value).toBe("#a7a7a7");
  });
});

describe("PropertiesForm icon suggestions", () => {
  it("saves the picked icon as one edit, and closes the suggestions when the selection goes", () => {
    let pick: (name: string) => void = () => {};
    let closed = 0;
    const t = setup([pin("pinaaaaa")], "pinaaaaa", undefined, (_input, done) => {
      pick = done;
      return () => closed++;
    });
    pick("castle");
    expect(t.ops).toHaveLength(1);
    expect((t.stored() as { style?: { iconGlyph?: string } }).style?.iconGlyph).toBe("castle");
    expect(t.input("iconGlyph").value).toBe("castle");
    t.form.setSelected(null);
    expect(closed).toBe(1);
  });
});

describe("PropertiesForm", () => {
  it("is empty without a selection and shows the selected feature's fields", () => {
    const t = setup([pin("pinaaaaa")], null);
    expect(t.root.classes.has("is-empty")).toBe(true);
    t.form.setSelected("pinaaaaa");
    expect(t.root.classes.has("is-empty")).toBe(false);
    expect(t.input("name").value).toBe("Inn");
    expect(t.input("iconColor").value).toBe("#112233");
    expect(t.input("link")).toBeDefined();
    expect(t.input("isHidden")).toBeDefined();
    expect(t.input("visibilityRange.min")).toBeDefined();
    t.form.setSelected(null);
    expect(t.root.classes.has("is-empty")).toBe(true);
  });

  it("shows per-type fields (a region has fill opacity, no link)", () => {
    const region = { id: "regaaaaa", type: "region", rank: "a0", polygon: [[0, 0], [0, 1], [1, 1]] } as Feature;
    const t = setup([region], "regaaaaa");
    expect(t.input("fillOpacity")).toBeDefined();
    expect(() => t.input("link")).toThrow();
  });

  it("renames a pin live: one update op, stored in the model", () => {
    const t = setup([pin("pinaaaaa")]);
    t.enter("name", "  Tavern ");
    expect(t.ops).toEqual([{ type: "update", id: "pinaaaaa", patch: { name: "Tavern" } }]);
    expect(t.stored().name).toBe("Tavern");
    expect(t.input("name").value).toBe("Tavern");
  });

  it("clears a name when emptied", () => {
    const t = setup([pin("pinaaaaa")]);
    t.enter("name", "");
    expect("name" in t.stored()).toBe(false);
  });

  it("rejects an invalid colour: inline error, no edit, stored value unchanged", () => {
    const t = setup([pin("pinaaaaa")]);
    const el = t.input("iconColor");
    el.value = "blue";
    t.fire(el, "input");
    expect(t.error("iconColor")).toMatch(/#RRGGBB/);
    expect(el.classes.has("is-invalid")).toBe(true);
    t.fire(el, "change");
    expect(t.ops).toEqual([]);
    expect(t.stored().style).toEqual({ iconColor: "#112233" });
    // The error survives an unrelated model update, then clears when a valid colour is entered.
    t.form.update(t.store.map);
    expect(el.value).toBe("blue");
    t.enter("iconColor", "#ff0000");
    expect(t.error("iconColor")).toBe("");
    expect(el.classes.has("is-invalid")).toBe(false);
    expect(t.stored().style).toEqual({ iconColor: "#ff0000" });
  });

  it("Escape drops an invalid entry and shows the stored value", () => {
    const t = setup([pin("pinaaaaa")]);
    const el = t.input("iconColor");
    el.value = "nope";
    t.fire(el, "input");
    t.fire(el, "keydown", { key: "Escape" });
    expect(el.value).toBe("#112233");
    expect(t.error("iconColor")).toBe("");
  });

  it("sets style enums and clears them with the default option", () => {
    const t = setup([pin("pinaaaaa")]);
    t.enter("iconShape", "flag");
    expect(t.stored().style).toEqual({ iconColor: "#112233", iconShape: "flag" });
    t.enter("iconShape", "");
    expect(t.stored().style).toEqual({ iconColor: "#112233" });
  });

  it("toggles isHidden with the checkbox, removing the key when unchecked", () => {
    const t = setup([pin("pinaaaaa")]);
    const box = t.input("isHidden");
    box.checked = true;
    t.fire(box, "change");
    expect(t.stored().isHidden).toBe(true);
    box.checked = false;
    t.fire(box, "change");
    expect("isHidden" in t.stored()).toBe(false);
  });

  it("applies a valid visibilityRange and rejects inverted or out-of-range ones", () => {
    const t = setup([pin("pinaaaaa")]);
    const min = t.input("visibilityRange.min");
    const max = t.input("visibilityRange.max");
    min.value = "0.2";
    max.value = "0.8";
    t.fire(min, "change");
    expect(t.stored().visibilityRange).toEqual([0.2, 0.8]);

    min.value = "0.9"; // inverted
    t.fire(min, "input");
    t.fire(min, "change");
    expect(t.error("visibilityRange")).toMatch(/Minimum/);
    expect(t.stored().visibilityRange).toEqual([0.2, 0.8]);

    max.value = "1.5"; // out of range
    t.fire(max, "input");
    expect(t.error("visibilityRange")).toMatch(/between 0 and 1/);
    t.fire(max, "change");
    expect(t.stored().visibilityRange).toEqual([0.2, 0.8]);

    min.value = "";
    max.value = "";
    t.fire(max, "input");
    t.fire(max, "change");
    expect("visibilityRange" in t.stored()).toBe(false);
    expect(t.error("visibilityRange")).toBe("");
  });

  it("keeps the stored value and shows the reason when the edit is refused (locked map)", () => {
    const t = setup([pin("pinaaaaa")]);
    t.store.lock();
    t.enter("name", "Tavern");
    expect(t.stored().name).toBe("Inn");
    expect(t.error("name")).not.toBe("");
    expect(t.input("name").value).toBe("Inn");
  });

  it("follows model changes made elsewhere (undo) and the selection", () => {
    const t = setup([pin("pinaaaaa"), pin("pinbbbbb", { name: "Smithy", rank: "a1" })]);
    t.enter("name", "Tavern");
    t.store.undo();
    expect(t.input("name").value).toBe("Inn");
    t.form.setSelected("pinbbbbb");
    expect(t.input("name").value).toBe("Smithy");
  });
});

describe("PropertiesForm preset field (spec pin-presets \"Set a pin's preset in the form\")", () => {
  const TOWN = { id: "k3f9a2xq", name: "Town", style: { iconGlyph: "castle", iconColor: "#2E7D32" } };
  const CAMP = { id: "p81mz0cd", name: "Camp" };
  const setupWithPresets = (extra: Partial<Feature> = {}, presets: unknown[] = [TOWN, CAMP]) => {
    const t = setup([pin("pinaaaaa", { style: undefined, ...extra })]);
    // Add the presets through the store, as the plugin does; the form follows the model.
    for (const preset of presets) t.store.apply({ type: "upsertPreset", preset: preset as never });
    return t;
  };
  const optionsOf = (t: ReturnType<typeof setup>) =>
    t.input("preset").findAll((e) => e.tag === "option").map((o) => ({ value: (o as Input).value, text: o.text }));

  it("shows a Preset dropdown for a pin only, between Link and Icon", () => {
    const t = setupWithPresets();
    const keys = t.root.findAll((e) => e.attributes["data-field"] !== undefined).map((e) => e.attributes["data-field"]);
    expect(keys.slice(0, 4)).toEqual(["name", "link", "preset", "iconGlyph"]);
    const region = setup([{ id: "regaaaaa", type: "region", rank: "a0", polygon: [[0, 0], [0, 1], [1, 1]] } as Feature], "regaaaaa");
    expect(() => region.input("preset")).toThrow();
  });

  it("lists None and the map's presets, with the current one selected", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    expect(optionsOf(t)).toEqual([
      { value: "", text: "None" },
      { value: "k3f9a2xq", text: "Town" },
      { value: "p81mz0cd", text: "Camp" },
    ]);
    expect(t.input("preset").value).toBe("k3f9a2xq");
  });

  it("applies a preset with one update op that sets only preset, and clears it with None", () => {
    const t = setupWithPresets({ style: { iconColor: "#112233" } } as Partial<Feature>);
    t.ops.length = 0;
    t.input("preset").value = "p81mz0cd";
    t.fire(t.input("preset"), "change");
    expect(t.ops).toEqual([{ type: "update", id: "pinaaaaa", patch: { preset: "p81mz0cd" } }]);
    expect(t.stored()).toMatchObject({ preset: "p81mz0cd", style: { iconColor: "#112233" } });
    t.input("preset").value = "";
    t.fire(t.input("preset"), "change");
    expect(t.stored()).not.toHaveProperty("preset");
    expect(t.stored()).toMatchObject({ style: { iconColor: "#112233" } });
    expect(t.ops).toHaveLength(2);
  });

  it("makes no edit when the choice is unchanged", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    t.ops.length = 0;
    t.fire(t.input("preset"), "change");
    expect(t.ops).toEqual([]);
  });

  it("shows the preset's values as placeholders and in the swatch when the fields are blank", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    expect((t.input("iconColor") as unknown as { placeholder: string }).placeholder).toBe("#2E7D32");
    expect((t.input("iconGlyph") as unknown as { placeholder: string }).placeholder).toBe("castle");
    expect(t.input("iconColor.picker").value).toBe("#2e7d32");
    expect(t.input("iconColor").value).toBe("");
    // The pin's own colour wins in the field; the glyph placeholder still comes from the preset.
    t.enter("iconColor", "#112233");
    expect(t.input("iconColor").value).toBe("#112233");
    expect((t.input("iconGlyph") as unknown as { placeholder: string }).placeholder).toBe("castle");
  });

  it("updates the placeholders when the preset changes, and falls back to the default for None", () => {
    const t = setupWithPresets();
    const glyph = () => (t.input("iconGlyph") as unknown as { placeholder: string }).placeholder;
    expect(glyph()).toBe("map-pin");
    t.input("preset").value = "k3f9a2xq";
    t.fire(t.input("preset"), "change");
    expect(glyph()).toBe("castle");
    t.input("preset").value = "";
    t.fire(t.input("preset"), "change");
    expect(glyph()).toBe("map-pin");
  });

  it("names the inherited value in the Default option of an enum field", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    const first = t.input("iconShape").findAll((e) => e.tag === "option")[0];
    expect(first?.text).toBe("Default (pin)");
  });

  it("shows a missing preset and keeps it until the user changes it", () => {
    const t = setupWithPresets({ preset: "gone0000" } as Partial<Feature>);
    expect(optionsOf(t).at(-1)).toEqual({ value: "gone0000", text: "Missing preset (gone0000)" });
    expect(t.input("preset").value).toBe("gone0000");
    expect(t.stored()).toMatchObject({ preset: "gone0000" });
    // Another edit does not clear it.
    t.enter("name", "Tavern");
    expect(t.stored()).toMatchObject({ preset: "gone0000", name: "Tavern" });
    // Choosing a real preset replaces it, and the missing option goes.
    t.input("preset").value = "k3f9a2xq";
    t.fire(t.input("preset"), "change");
    expect(t.stored()).toMatchObject({ preset: "k3f9a2xq" });
    expect(optionsOf(t).map((o) => o.value)).toEqual(["", "k3f9a2xq", "p81mz0cd"]);
  });

  it("follows model changes made elsewhere: a deleted preset becomes missing, undo restores it", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    t.store.apply({ type: "upsertPreset", preset: { ...TOWN, name: "Village" } });
    expect(optionsOf(t)[1]?.text).toBe("Village");
    t.store.apply({ type: "deletePreset", id: "k3f9a2xq", mode: "unset" });
    expect(t.input("preset").value).toBe("");
    t.store.undo();
    expect(t.input("preset").value).toBe("k3f9a2xq");
  });

  it("keeps the stored preset and shows the reason when the edit is refused (locked map)", () => {
    const t = setupWithPresets({ preset: "k3f9a2xq" } as Partial<Feature>);
    t.store.lock();
    t.input("preset").value = "p81mz0cd";
    t.fire(t.input("preset"), "change");
    expect(t.stored()).toMatchObject({ preset: "k3f9a2xq" });
    expect(t.error("preset")).not.toBe("");
    expect(t.input("preset").value).toBe("k3f9a2xq");
  });
});

describe("PropertiesForm Save as preset button (spec pin-presets \"Save a pin's style as a preset\")", () => {
  const button = (t: ReturnType<typeof setup>) =>
    t.root.findAll((e) => e.tag === "button" && e.text === SAVE_PRESET_LABEL)[0] as (MockElement & { disabled: boolean }) | undefined;

  it("has no button without a host that can save", () => {
    expect(button(setup([pin("pinaaaaa")]))).toBeUndefined();
  });

  it("asks the host to save the selected pin when clicked", () => {
    const asked: string[] = [];
    const t = setup([pin("pinaaaaa")], "pinaaaaa", undefined, undefined, (id) => asked.push(id));
    expect(button(t)?.disabled).toBe(false);
    t.fire(button(t)!, "click");
    expect(asked).toEqual(["pinaaaaa"]);
  });

  it("is disabled with a reason for a pin with no style and no preset, and does nothing when clicked", () => {
    const asked: string[] = [];
    const t = setup([pin("pinaaaaa", { style: undefined })], "pinaaaaa", undefined, undefined, (id) => asked.push(id));
    expect(button(t)?.disabled).toBe(true);
    expect(button(t)?.attributes.title).toMatch(/no style or preset/);
    t.fire(button(t)!, "click");
    expect(asked).toEqual([]);
  });

  it("is enabled for a pin that only has a preset, and follows model changes", () => {
    const t = setup([pin("pinaaaaa", { style: undefined })], "pinaaaaa", undefined, undefined, () => {});
    expect(button(t)?.disabled).toBe(true);
    t.enter("iconColor", "#445566");
    expect(button(t)?.disabled).toBe(false);
    expect(button(t)?.attributes.title).toBeUndefined();
  });
});

describe("PropertiesForm library presets in the Preset field", () => {
  const LIB = [
    { id: "lib00001", name: "Monster", style: { iconGlyph: "skull", iconColor: "#C0392B" } },
    { id: "lib00002", name: "Shop", style: { iconColor: "#2E7D32" } },
  ];
  const optionValues = (t: ReturnType<typeof setup>) => t.input("preset").findAll((e) => e.tag === "option").map((o) => (o as Input).value);
  const withLibrary = () => setup([pin("pinaaaaa", { style: undefined } as Partial<Feature>)], "pinaaaaa", undefined, undefined, undefined, () => LIB);

  it("lists library presets even when the map has no presets", () => {
    expect(optionValues(withLibrary())).toEqual(["", "library:lib00001", "library:lib00002"]);
  });

  it("copies the chosen library preset into the map and sets it on the pin as one edit", () => {
    const t = withLibrary();
    t.input("preset").value = "library:lib00001";
    t.fire(t.input("preset"), "change");
    expect(t.ops).toHaveLength(1);
    expect(t.ops[0]).toMatchObject({ type: "batch" });
    const copy = (t.store.map.pinPresets ?? [])[0];
    expect(copy).toMatchObject({ name: "Monster", from: "lib00001", style: { iconGlyph: "skull", iconColor: "#C0392B" } });
    expect(t.stored()).toMatchObject({ preset: copy?.id });
    expect(optionValues(t)).toEqual(["", copy?.id, "library:lib00002"]);
    expect(t.input("preset").value).toBe(copy?.id);
  });

  it("reuses a map copy instead of adding a second one", () => {
    const t = withLibrary();
    t.store.apply({ type: "upsertPreset", preset: { id: "map00001", name: "Monster", from: "lib00001" } as never });
    expect(optionValues(t)).toEqual(["", "map00001", "library:lib00002"]);
  });

  it("refuses on a locked map and shows the error", () => {
    const t = withLibrary();
    t.store.lock();
    t.input("preset").value = "library:lib00002";
    t.fire(t.input("preset"), "change");
    expect(t.store.map.pinPresets ?? []).toHaveLength(0);
    expect(t.error("preset")).not.toBe("");
  });
});

describe("PropertiesForm Preset list on a locked map", () => {
  it("is disabled with the reason while the host says the map is locked, and works again after", () => {
    let locked = true;
    const t = setup([pin("pinaaaaa")], "pinaaaaa", undefined, undefined, undefined, undefined, () => locked);
    const select = t.input("preset") as Input & { disabled: boolean };
    expect(select.disabled).toBe(true);
    expect(select.attributes.title).toContain("locked");
    locked = false;
    t.form.update(t.store.map);
    expect(select.disabled).toBe(false);
    expect(select.attributes.title).toBeUndefined();
  });
});
