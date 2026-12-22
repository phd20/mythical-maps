import { describe, expect, it } from "vitest";
// The mock module is what vitest aliases `obsidian` to; import it directly for its test helpers.
import { App, MockElement, type MockComponent, type Plugin as MockPlugin, Setting as MockSetting, type Setting } from "./mocks/obsidian";
import MythicalMapsPlugin from "../src/main";
import manifest from "../manifest.json";
import { DEFAULT_SETTINGS, mergeSettings, toOverrideConfig } from "../src/obsidian/settings";
import { MythicalMapsSettingTab } from "../src/obsidian/settingsTab";
import { DEFAULT_STYLES } from "../src/core/style";
import { ICON_SHAPES, ICON_SIZES } from "../src/core/schema";

const newPlugin = () => new MythicalMapsPlugin(new App() as never, manifest);
const tabsOf = (plugin: MythicalMapsPlugin) => (plugin as unknown as MockPlugin).settingTabs;

describe("mergeSettings", () => {
  it("returns the spec defaults on a fresh install (null)", () => {
    const s = mergeSettings(null);
    expect(s).toEqual({
      mapsProperty: "maps",
      overrides: { enabled: false, iconProperty: "", colorProperty: "", shapeProperty: "" },
      defaultPinStyle: { iconGlyph: "map-pin", iconColor: "#A7A7A7", iconShape: "pin", iconSize: "medium" },
      presetLibrary: [],
      seedNewMaps: false,
      panelAdded: false,
      settingsVersion: 1,
    });
    expect(s.defaultPinStyle).toEqual(DEFAULT_STYLES.pin);
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it("treats non-object input as empty", () => {
    for (const input of [undefined, 42, "x", [], true]) expect(mergeSettings(input)).toEqual(DEFAULT_SETTINGS);
  });

  it("returns fresh objects that do not alias the defaults", () => {
    const s = mergeSettings(null);
    s.overrides.enabled = true;
    s.defaultPinStyle.iconColor = "#000000";
    expect(DEFAULT_SETTINGS.overrides.enabled).toBe(false);
    expect(DEFAULT_SETTINGS.defaultPinStyle.iconColor).toBe("#A7A7A7");
    expect(DEFAULT_STYLES.pin.iconColor).toBe("#A7A7A7");
  });

  it("deep-merges partial data over the defaults", () => {
    const s = mergeSettings({
      mapsProperty: "region-maps",
      overrides: { enabled: true, colorProperty: "faction-color" },
      defaultPinStyle: { iconShape: "shield" },
    });
    expect(s.mapsProperty).toBe("region-maps");
    expect(s.overrides).toEqual({ enabled: true, iconProperty: "", colorProperty: "faction-color", shapeProperty: "" });
    expect(s.defaultPinStyle).toEqual({ ...DEFAULT_STYLES.pin, iconShape: "shield" });
  });

  it("keeps every valid stored field", () => {
    const full = {
      mapsProperty: "atlas",
      overrides: { enabled: true, iconProperty: "i", colorProperty: "c", shapeProperty: "s" },
      defaultPinStyle: { iconGlyph: "castle", iconColor: "#aa2233", iconShape: "flag", iconSize: "small" },
      presetLibrary: [{ id: "lib00001", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B" } }],
      seedNewMaps: true,
      panelAdded: true,
      settingsVersion: 1,
    };
    expect(mergeSettings(full)).toEqual(full);
  });

  describe("preset library (spec plugin-settings \"Settings tab\")", () => {
    const entry = (extra: Record<string, unknown> = {}) => ({ id: "lib00001", name: "Town", style: { iconGlyph: "castle" }, ...extra });

    it("keeps valid entries in order and does not alias the input", () => {
      const input = [entry(), entry({ id: "lib00002", name: "Camp", style: {} })];
      const s = mergeSettings({ presetLibrary: input });
      expect(s.presetLibrary).toEqual(input);
      expect(s.presetLibrary[0]).not.toBe(input[0]);
    });

    it("drops invalid style fields but keeps the entry and its other fields", () => {
      const s = mergeSettings({ presetLibrary: [entry({ style: { iconGlyph: "castle", iconColor: "red", iconShape: "blob", iconSize: 3 } })] });
      expect(s.presetLibrary).toEqual([entry({ style: { iconGlyph: "castle" } })]);
    });

    it("drops an entry with an empty or missing name, or that is not an object", () => {
      const s = mergeSettings({ presetLibrary: [entry({ name: "  " }), entry({ name: undefined }), null, 5, "x", entry({ id: "lib00009", name: "Keep" })] });
      expect(s.presetLibrary.map((p) => p.name)).toEqual(["Keep"]);
    });

    it("gives an entry with a bad or repeated id a new valid one, and keeps both", () => {
      const s = mergeSettings({ presetLibrary: [entry(), entry({ name: "Second" }), entry({ id: "BAD", name: "Third" })] });
      expect(s.presetLibrary.map((p) => p.name)).toEqual(["Town", "Second", "Third"]);
      const ids = s.presetLibrary.map((p) => p.id);
      expect(new Set(ids).size).toBe(3);
      expect(ids[0]).toBe("lib00001");
      expect(ids.every((id) => /^[a-z][0-9a-z]{7}$/.test(id))).toBe(true);
    });

    it("treats a wrong-typed library as empty", () => {
      for (const bad of [null, "x", 7, {}, true]) expect(mergeSettings({ presetLibrary: bad }).presetLibrary).toEqual([]);
    });

    it("reads seedNewMaps only when it is true", () => {
      expect(mergeSettings({ seedNewMaps: true }).seedNewMaps).toBe(true);
      for (const bad of ["true", 1, null, undefined]) expect(mergeSettings({ seedNewMaps: bad }).seedNewMaps).toBe(false);
    });

    it("does not alias the default library between calls", () => {
      mergeSettings(null).presetLibrary.push(entry());
      expect(DEFAULT_SETTINGS.presetLibrary).toEqual([]);
    });
  });

  it("falls back per field on wrong types and invalid values", () => {
    const s = mergeSettings({
      mapsProperty: 7,
      overrides: { enabled: "yes", iconProperty: 3, colorProperty: null, shapeProperty: ["x"] },
      defaultPinStyle: { iconGlyph: 1, iconColor: "not-a-colour", iconShape: "hexagon", iconSize: "huge" },
      settingsVersion: 99,
    });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it("falls back when nested groups are the wrong type", () => {
    expect(mergeSettings({ overrides: "on", defaultPinStyle: [1, 2] })).toEqual(DEFAULT_SETTINGS);
  });

  it("rejects an empty maps property or glyph, and short hex colours", () => {
    const s = mergeSettings({ mapsProperty: "  ", defaultPinStyle: { iconGlyph: "", iconColor: "#abc" } });
    expect(s.mapsProperty).toBe("maps");
    expect(s.defaultPinStyle.iconGlyph).toBe("map-pin");
    expect(s.defaultPinStyle.iconColor).toBe("#A7A7A7");
  });

  it("drops unknown keys at every level", () => {
    const s = mergeSettings({
      bogus: 1,
      features: [{ id: "x" }],
      overrides: { enabled: true, extra: "x" },
      defaultPinStyle: { iconColor: "#112233", glow: true },
    }) as unknown as Record<string, Record<string, unknown>>;
    expect(Object.keys(s).sort()).toEqual(["defaultPinStyle", "mapsProperty", "overrides", "panelAdded", "presetLibrary", "seedNewMaps", "settingsVersion"]);
    expect(Object.keys(s.overrides!).sort()).toEqual(["colorProperty", "enabled", "iconProperty", "shapeProperty"]);
    expect(Object.keys(s.defaultPinStyle!).sort()).toEqual(["iconColor", "iconGlyph", "iconShape", "iconSize"]);
  });
});

describe("toOverrideConfig", () => {
  it("maps empty names to undefined", () => {
    expect(toOverrideConfig(DEFAULT_SETTINGS)).toEqual({
      enabled: false,
      iconProperty: undefined,
      colorProperty: undefined,
      shapeProperty: undefined,
    });
  });

  it("passes configured names through, trimming whitespace-only to undefined", () => {
    const s = mergeSettings({ overrides: { enabled: true, iconProperty: "map-icon", colorProperty: "faction-color", shapeProperty: "   " } });
    expect(toOverrideConfig(s)).toEqual({
      enabled: true,
      iconProperty: "map-icon",
      colorProperty: "faction-color",
      shapeProperty: undefined,
    });
  });
});

describe("plugin settings persistence", () => {
  it("loads defaults when data.json is empty and registers the tab", async () => {
    const plugin = newPlugin();
    await plugin.onload();
    expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
    expect(tabsOf(plugin)).toHaveLength(1);
    expect(tabsOf(plugin)[0]).toBeInstanceOf(MythicalMapsSettingTab);
  });

  it("round-trips load → edit → save → load", async () => {
    const plugin = newPlugin();
    await plugin.saveData({ mapsProperty: "region-maps", junk: true });
    await plugin.loadSettings();
    expect(plugin.settings.mapsProperty).toBe("region-maps");

    plugin.settings.overrides.enabled = true;
    plugin.settings.defaultPinStyle.iconSize = "small";
    await plugin.saveSettings();

    const saved = await plugin.loadData();
    expect(saved).toEqual({ ...DEFAULT_SETTINGS, mapsProperty: "region-maps", overrides: { ...DEFAULT_SETTINGS.overrides, enabled: true }, defaultPinStyle: { ...DEFAULT_SETTINGS.defaultPinStyle, iconSize: "small" } });

    plugin.settings = mergeSettings(null);
    await plugin.loadSettings();
    expect(plugin.settings).toEqual(saved);
  });
});

describe("MythicalMapsSettingTab", () => {
  const setup = async () => {
    const plugin = newPlugin();
    await plugin.onload();
    const tab = tabsOf(plugin)[0] as unknown as MythicalMapsSettingTab;
    tab.display();
    const settings = (tab.containerEl as unknown as MockElement).settings;
    const control = (name: string): MockComponent<unknown> => {
      const row = settings.find((s: Setting) => s.name === name);
      if (!row?.components[0]) throw new Error(`no control for ${name}`);
      return row.components[0];
    };
    return { plugin, settings, control };
  };

  it("renders a control for every field, with current values", async () => {
    const { settings, control } = await setup();
    const named = settings.filter((s) => !s.heading).map((s) => s.name);
    expect(named).toEqual([
      "Maps property",
      "Enable frontmatter style overrides",
      "Icon property",
      "Colour property",
      "Shape property",
      "Glyph",
      "Colour",
      "Shape",
      "Size",
      "Add the library to new maps",
      "Add a preset",
    ]);
    expect(control("Maps property").value).toBe("maps");
    expect(control("Enable frontmatter style overrides").kind).toBe("toggle");
    expect(control("Colour").kind).toBe("color");
    expect(control("Colour").value).toBe("#A7A7A7");
    expect(Object.keys(control("Shape").options)).toEqual([...ICON_SHAPES]);
    expect(Object.keys(control("Size").options)).toEqual([...ICON_SIZES]);
    const toggleRow = settings.find((s) => s.name === "Enable frontmatter style overrides");
    expect(toggleRow?.desc).toMatch(/optional/i);
    expect(toggleRow?.desc).toMatch(/never written to map files/);
  });

  it("saves each change immediately", async () => {
    const { plugin, control } = await setup();
    await control("Maps property").change("region-maps");
    await control("Enable frontmatter style overrides").change(true);
    await control("Icon property").change(" map-icon ");
    await control("Colour property").change("faction-color");
    await control("Shape property").change("map-shape");
    await control("Glyph").change("castle");
    await control("Colour").change("#aa2233");
    await control("Shape").change("diamond");
    await control("Size").change("small");

    expect(await plugin.loadData()).toEqual({
      mapsProperty: "region-maps",
      overrides: { enabled: true, iconProperty: "map-icon", colorProperty: "faction-color", shapeProperty: "map-shape" },
      defaultPinStyle: { iconGlyph: "castle", iconColor: "#AA2233", iconShape: "diamond", iconSize: "small" },
      presetLibrary: [], seedNewMaps: false,
      panelAdded: false, settingsVersion: 1,
    });
  });

  it("restores defaults for an emptied maps property or glyph and ignores invalid choices", async () => {
    const { plugin, control } = await setup();
    await control("Maps property").change("");
    await control("Glyph").change("   ");
    await control("Colour").change("red");
    await control("Shape").change("hexagon");
    expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe("settings tab: preset library (spec pin-presets \"Preset library\")", () => {
  const setup = async (library: unknown[] = [], extra: Record<string, unknown> = {}) => {
    const plugin = newPlugin();
    await plugin.saveData({ presetLibrary: library, ...extra });
    await plugin.onload();
    const tab = tabsOf(plugin)[0] as unknown as MythicalMapsSettingTab;
    tab.display();
    const rows = () => (tab.containerEl as unknown as MockElement).settings;
    const row = (name: string): Setting => {
      const found = rows().find((s) => s.name === name);
      if (!found) throw new Error(`no row ${name}`);
      return found;
    };
    return { plugin, tab, rows, row };
  };
  const TOWN = { id: "lib00001", name: "Town", style: { iconGlyph: "castle", iconColor: "#C0392B", iconShape: "flag" } };
  const CAMP = { id: "lib00002", name: "Camp", style: {} };

  it("lists one row per library preset with its current values", async () => {
    const { row } = await setup([TOWN, CAMP]);
    const [name, glyph, colour, shape, size] = row("Preset 1").components;
    expect(name?.value).toBe("Town");
    expect(glyph?.value).toBe("castle");
    expect(colour?.value).toBe("#C0392B");
    expect(shape?.value).toBe("flag");
    expect(size?.value).toBe("");
    expect(Object.keys(shape?.options ?? {})).toEqual(["", ...ICON_SHAPES]);
    expect(shape?.options[""]).toBe("Default");
    const [name2, glyph2, colour2] = row("Preset 2").components;
    expect(name2?.value).toBe("Camp");
    expect(glyph2?.value).toBe("");
    expect(colour2?.value).toBe("#A7A7A7");
  });

  it("adds a preset with a new id and an empty style, and saves", async () => {
    const { plugin, rows, row } = await setup([TOWN]);
    await row("Add a preset").components[0]?.click();
    expect(plugin.settings.presetLibrary).toHaveLength(2);
    expect(plugin.settings.presetLibrary[1]).toMatchObject({ name: "New preset", style: {} });
    expect(plugin.settings.presetLibrary[1]?.id).not.toBe("lib00001");
    expect(rows().some((s) => s.name === "Preset 2")).toBe(true);
    expect((await plugin.loadData()).presetLibrary).toHaveLength(2);
  });

  it("renames, and keeps the old name for an empty one", async () => {
    const { plugin, row } = await setup([TOWN]);
    await row("Preset 1").components[0]?.change("Village");
    expect(plugin.settings.presetLibrary[0]?.name).toBe("Village");
    await row("Preset 1").components[0]?.change("   ");
    expect(plugin.settings.presetLibrary[0]?.name).toBe("Village");
    expect((await plugin.loadData()).presetLibrary[0].name).toBe("Village");
  });

  it("edits glyph, colour, shape and size, saving each change and trimming the glyph", async () => {
    const { plugin, row } = await setup([CAMP]);
    const [, glyph, colour, shape, size] = row("Preset 1").components;
    await glyph?.change(" tent ");
    await colour?.change("#2e7d32");
    await shape?.change("diamond");
    await size?.change("small");
    expect(plugin.settings.presetLibrary[0]?.style).toEqual({ iconGlyph: "tent", iconColor: "#2E7D32", iconShape: "diamond", iconSize: "small" });
    expect((await plugin.loadData()).presetLibrary[0].style).toEqual(plugin.settings.presetLibrary[0]?.style);
  });

  it("clears a field when it is emptied or set back to Default", async () => {
    const { plugin, row } = await setup([{ ...TOWN, style: { ...TOWN.style, iconSize: "small" } }]);
    const [, glyph, , shape, size] = row("Preset 1").components;
    await glyph?.change("");
    await shape?.change("");
    await size?.change("");
    expect(plugin.settings.presetLibrary[0]?.style).toEqual({ iconColor: "#C0392B" });
  });

  it("refuses an invalid colour and an unknown shape or size", async () => {
    const { plugin, row } = await setup([CAMP]);
    const [, , colour, shape, size] = row("Preset 1").components;
    await colour?.change("red");
    await shape?.change("blob");
    await size?.change("huge");
    expect(plugin.settings.presetLibrary[0]?.style).toEqual({});
  });

  it("the extra buttons reset the colour and delete the preset, without touching other presets", async () => {
    const { plugin, rows, row } = await setup([TOWN, CAMP]);
    const [reset, remove] = row("Preset 1").components.slice(5);
    expect(reset?.kind).toBe("extra-button");
    await reset?.click();
    expect(plugin.settings.presetLibrary[0]?.style).toEqual({ iconGlyph: "castle", iconShape: "flag" });
    await remove?.click();
    expect(plugin.settings.presetLibrary).toEqual([CAMP]);
    expect(rows().filter((s) => /^Preset \d$/.test(s.name))).toHaveLength(1);
    expect((await plugin.loadData()).presetLibrary).toEqual([CAMP]);
  });

  it("saves the Add the library to new maps toggle", async () => {
    const { plugin, row } = await setup([], { seedNewMaps: false });
    expect(row("Add the library to new maps").components[0]?.value).toBe(false);
    await row("Add the library to new maps").components[0]?.change(true);
    expect(plugin.settings.seedNewMaps).toBe(true);
    expect((await plugin.loadData()).seedNewMaps).toBe(true);
  });
});

describe("settings tab: declarative settings (Obsidian 1.13 and later)", () => {
  type Row = { name: string; desc?: string; render(setting: Setting): void };
  type Item = Row | { type: string; heading: string; items: Row[] };
  const setup = async (library: unknown[] = []) => {
    const plugin = newPlugin();
    await plugin.saveData({ presetLibrary: library });
    await plugin.onload();
    const tab = tabsOf(plugin)[0] as unknown as MythicalMapsSettingTab;
    const items = () => tab.getSettingDefinitions() as unknown as Item[];
    const rows = () => items().flatMap((i) => ("items" in i ? i.items : [i]));
    return { plugin, tab, items, rows };
  };

  it("defines the same rows and headings, in the same order, as display()", async () => {
    const { tab, items } = await setup([{ id: "lib00001", name: "Town", style: {} }]);
    tab.display();
    const shown = (tab.containerEl as unknown as MockElement).settings.map((s) => [s.name, s.desc, s.heading]);
    const defined = items().flatMap((i) =>
      "items" in i ? [[i.heading, "", true], ...i.items.map((r) => [r.name, r.desc ?? "", false])] : [[i.name, i.desc ?? "", false]],
    );
    expect(defined).toEqual(shown);
    expect(defined.map((d) => d[0])).toContain("Preset 1");
  });

  it("asks Obsidian to update after a preset is added, and then defines the new row", async () => {
    const { tab, rows } = await setup();
    let updates = 0;
    (tab as unknown as { update(): void }).update = () => updates++;
    const setting = new MockSetting(null as never);
    rows().find((r) => r.name === "Add a preset")!.render(setting);
    await setting.components[0]!.click();
    expect(updates).toBe(1);
    expect(rows().map((r) => r.name)).toContain("Preset 1");
  });
});
