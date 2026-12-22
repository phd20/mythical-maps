import { type App, type Plugin, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import { addLibraryPreset, type LibraryPreset } from "../core/presetLibrary";
import { ICON_SHAPES, ICON_SIZES } from "../core/schema";
import { DEFAULT_STYLES, isValidHexColor } from "../core/style";
import { IconSuggest } from "./iconSuggest";
import { DEFAULT_SETTINGS, isIconShape, isIconSize, type MythicalMapsSettings } from "./settings";

/** Label of the choice that leaves a library preset's shape or size unset (the pin default applies). */
export const UNSET_CHOICE_LABEL = "Default";
export const NEW_PRESET_NAME = "New preset";

/** What the tab needs from the plugin: its settings and a way to persist them. */
export interface SettingsHost extends Plugin {
  settings: MythicalMapsSettings;
  saveSettings(): Promise<void>;
}

/** One row of the tab: its texts, and what adds its controls. */
interface SettingRow {
  name: string;
  desc?: string;
  render(setting: Setting): void;
}

interface SettingSection {
  heading?: string;
  rows: SettingRow[];
}

/**
 * Settings tab (spec plugin-settings "Settings tab"). Every change saves
 * immediately. `sections()` describes the rows once: Obsidian 1.13 and later
 * reads them through `getSettingDefinitions` (which also puts them in its
 * settings search), and older versions through `display`.
 */
export class MythicalMapsSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly host: SettingsHost,
  ) {
    super(app, host);
  }

  private save(): Promise<void> {
    return this.host.saveSettings();
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    return this.sections().flatMap(({ heading, rows }): SettingDefinitionItem[] =>
      heading === undefined ? rows : [{ type: "group", heading, items: rows }],
    );
  }

  /** Used only before Obsidian 1.13. */
  override display(): void {
    this.renderSections();
  }

  private renderSections(): void {
    const { containerEl } = this;
    containerEl.empty();
    for (const { heading, rows } of this.sections()) {
      if (heading !== undefined) new Setting(containerEl).setName(heading).setHeading();
      for (const row of rows) {
        const setting = new Setting(containerEl).setName(row.name);
        if (row.desc !== undefined) setting.setDesc(row.desc);
        row.render(setting);
      }
    }
  }

  /** Draw the tab again after rows were added, removed or reset. */
  private refresh(): void {
    const tab = this as { update?: () => void }; // `update` exists from Obsidian 1.13
    if (tab.update) tab.update();
    else this.renderSections();
  }

  private sections(): SettingSection[] {
    const s = this.host.settings;
    const overrideRow = (name: string, key: "iconProperty" | "colorProperty" | "shapeProperty", placeholder: string): SettingRow => ({
      name,
      desc: "Frontmatter property name. Leave empty to disable this override.",
      render: (setting) => {
        setting.addText((text) =>
          text
            .setPlaceholder(placeholder)
            .setValue(s.overrides[key])
            .onChange(async (value) => {
              s.overrides[key] = value.trim();
              await this.save();
            }),
        );
      },
    });
    return [
      {
        rows: [
          {
            name: "Maps property",
            desc: `Frontmatter property on a note that lists its maps (default "${DEFAULT_SETTINGS.mapsProperty}").`,
            render: (setting) => {
              setting.addText((text) =>
                text
                  .setPlaceholder(DEFAULT_SETTINGS.mapsProperty)
                  .setValue(s.mapsProperty)
                  .onChange(async (value) => {
                    s.mapsProperty = value.trim() || DEFAULT_SETTINGS.mapsProperty;
                    await this.save();
                  }),
              );
            },
          },
        ],
      },
      {
        heading: "Frontmatter style overrides",
        rows: [
          {
            name: "Enable frontmatter style overrides",
            desc:
              "Optional. Linked pins may take their icon, colour or shape from the linked note's frontmatter. " +
              "Overrides only change how pins are drawn and are never written to map files.",
            render: (setting) => {
              setting.addToggle((toggle) =>
                toggle.setValue(s.overrides.enabled).onChange(async (value) => {
                  s.overrides.enabled = value;
                  await this.save();
                }),
              );
            },
          },
          overrideRow("Icon property", "iconProperty", "map-icon"),
          overrideRow("Colour property", "colorProperty", "map-color"),
          overrideRow("Shape property", "shapeProperty", "map-shape"),
        ],
      },
      {
        heading: "Default pin style",
        rows: [
          {
            name: "Glyph",
            desc: "Lucide icon name used when a pin stores none.",
            render: (setting) => {
              setting.addText((text) =>
                text
                  .setPlaceholder(DEFAULT_SETTINGS.defaultPinStyle.iconGlyph)
                  .setValue(s.defaultPinStyle.iconGlyph)
                  .onChange(async (value) => {
                    s.defaultPinStyle.iconGlyph = value.trim() || DEFAULT_SETTINGS.defaultPinStyle.iconGlyph;
                    await this.save();
                  }),
              );
            },
          },
          {
            name: "Colour",
            desc: "Pin colour (#RRGGBB).",
            render: (setting) => {
              setting.addColorPicker((picker) =>
                picker.setValue(s.defaultPinStyle.iconColor).onChange(async (value) => {
                  if (!isValidHexColor(value)) return;
                  s.defaultPinStyle.iconColor = value.toUpperCase();
                  await this.save();
                }),
              );
            },
          },
          {
            name: "Shape",
            render: (setting) => {
              setting.addDropdown((dropdown) => {
                for (const shape of ICON_SHAPES) dropdown.addOption(shape, shape);
                dropdown.setValue(s.defaultPinStyle.iconShape).onChange(async (value) => {
                  if (!isIconShape(value)) return;
                  s.defaultPinStyle.iconShape = value;
                  await this.save();
                });
              });
            },
          },
          {
            name: "Size",
            render: (setting) => {
              setting.addDropdown((dropdown) => {
                for (const size of ICON_SIZES) dropdown.addOption(size, size);
                dropdown.setValue(s.defaultPinStyle.iconSize).onChange(async (value) => {
                  if (!isIconSize(value)) return;
                  s.defaultPinStyle.iconSize = value;
                  await this.save();
                });
              });
            },
          },
        ],
      },
      this.librarySection(s),
    ];
  }

  /**
   * The preset library (spec pin-presets "Preset library"). A library preset is
   * a template: a map copies it when it is used, so editing or deleting an
   * entry here never changes a map. Each row edits one entry; every change saves.
   */
  private librarySection(s: MythicalMapsSettings): SettingSection {
    return {
      heading: "Pin preset library",
      rows: [
        {
          name: "Add the library to new maps",
          desc: "Copy every library preset into each map made with New map from image.",
          render: (setting) => {
            setting.addToggle((toggle) =>
              toggle.setValue(s.seedNewMaps).onChange(async (value) => {
                s.seedNewMaps = value;
                await this.save();
              }),
            );
          },
        },
        ...s.presetLibrary.map((preset, index) => ({
          name: `Preset ${index + 1}`,
          render: (setting: Setting) => this.renderLibraryRow(setting, s, preset),
        })),
        {
          name: "Add a preset",
          desc: "A map copies a library preset when you use it. Changing or deleting one here never changes a map.",
          render: (setting) => {
            setting.addButton((button) =>
              button.setButtonText("Add preset").onClick(async () => {
                const added = addLibraryPreset(s.presetLibrary, { name: NEW_PRESET_NAME });
                if (!added.ok) return;
                s.presetLibrary = added.library;
                await this.save();
                this.refresh();
              }),
            );
          },
        },
      ],
    };
  }

  private renderLibraryRow(row: Setting, s: MythicalMapsSettings, preset: LibraryPreset): void {
    const edit = async (change: (style: LibraryPreset["style"]) => void): Promise<void> => {
      change(preset.style);
      await this.save();
    };
    row.addText((text) =>
      text
        .setPlaceholder("Name")
        .setValue(preset.name)
        .onChange(async (value) => {
          const name = value.trim();
          if (name === "") return; // a preset needs a name: keep the old one
          preset.name = name;
          await this.save();
        }),
    );
    row.addText((text) => {
      text
        .setPlaceholder(`Icon (${DEFAULT_STYLES.pin.iconGlyph})`)
        .setValue(preset.style.iconGlyph ?? "")
        .onChange((value) =>
          edit((style) => {
            const glyph = value.trim();
            if (glyph === "") delete style.iconGlyph;
            else style.iconGlyph = glyph;
          }),
        );
      // Icon suggestions, as in the pin form (the mock has no input element).
      const input = (text as { inputEl?: HTMLInputElement }).inputEl;
      if (input) {
        new IconSuggest(this.app, input, (name) => {
          void edit((style) => {
            style.iconGlyph = name;
          });
        });
      }
    });
    row.addColorPicker((picker) =>
      picker.setValue(preset.style.iconColor ?? s.defaultPinStyle.iconColor).onChange((value) => {
        if (!isValidHexColor(value)) return;
        return edit((style) => {
          style.iconColor = value.toUpperCase();
        });
      }),
    );
    row.addDropdown((dropdown) => {
      dropdown.addOption("", UNSET_CHOICE_LABEL);
      for (const shape of ICON_SHAPES) dropdown.addOption(shape, shape);
      dropdown.setValue(preset.style.iconShape ?? "").onChange((value) => {
        if (value !== "" && !isIconShape(value)) return;
        return edit((style) => {
          if (value === "") delete style.iconShape;
          else if (isIconShape(value)) style.iconShape = value;
        });
      });
    });
    row.addDropdown((dropdown) => {
      dropdown.addOption("", UNSET_CHOICE_LABEL);
      for (const size of ICON_SIZES) dropdown.addOption(size, size);
      dropdown.setValue(preset.style.iconSize ?? "").onChange((value) => {
        if (value !== "" && !isIconSize(value)) return;
        return edit((style) => {
          if (value === "") delete style.iconSize;
          else if (isIconSize(value)) style.iconSize = value;
        });
      });
    });
    row.addExtraButton((button) =>
      button
        .setIcon("rotate-ccw")
        .setTooltip("Use the default colour")
        .onClick(async () => {
          await edit((style) => {
            delete style.iconColor;
          });
          this.refresh();
        }),
    );
    row.addExtraButton((button) =>
      button
        .setIcon("trash")
        .setTooltip("Delete this preset (no map changes)")
        .onClick(async () => {
          s.presetLibrary = s.presetLibrary.filter((p) => p.id !== preset.id);
          await this.save();
          this.refresh();
        }),
    );
  }
}
