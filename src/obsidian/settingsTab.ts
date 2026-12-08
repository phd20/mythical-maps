import { type App, type Plugin, PluginSettingTab, Setting } from "obsidian";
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

/** Settings tab (spec plugin-settings "Settings tab"). Every change saves immediately. */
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

  override display(): void {
    const { containerEl } = this;
    const s = this.host.settings;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Maps property")
      .setDesc(`Frontmatter property on a note that lists its maps (default "${DEFAULT_SETTINGS.mapsProperty}").`)
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.mapsProperty)
          .setValue(s.mapsProperty)
          .onChange(async (value) => {
            s.mapsProperty = value.trim() || DEFAULT_SETTINGS.mapsProperty;
            await this.save();
          }),
      );

    new Setting(containerEl).setName("Frontmatter style overrides").setHeading();

    new Setting(containerEl)
      .setName("Enable frontmatter style overrides")
      .setDesc(
        "Optional. Linked pins may take their icon, colour or shape from the linked note's frontmatter. " +
          "Overrides only change how pins are drawn and are never written to map files.",
      )
      .addToggle((toggle) =>
        toggle.setValue(s.overrides.enabled).onChange(async (value) => {
          s.overrides.enabled = value;
          await this.save();
        }),
      );

    const overrideName = (name: string, key: "iconProperty" | "colorProperty" | "shapeProperty", placeholder: string) =>
      new Setting(containerEl)
        .setName(name)
        .setDesc("Frontmatter property name. Leave empty to disable this override.")
        .addText((text) =>
          text
            .setPlaceholder(placeholder)
            .setValue(s.overrides[key])
            .onChange(async (value) => {
              s.overrides[key] = value.trim();
              await this.save();
            }),
        );
    overrideName("Icon property", "iconProperty", "map-icon");
    overrideName("Colour property", "colorProperty", "map-color");
    overrideName("Shape property", "shapeProperty", "map-shape");

    new Setting(containerEl).setName("Default pin style").setHeading();

    new Setting(containerEl)
      .setName("Glyph")
      .setDesc("Lucide icon name used when a pin stores none.")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.defaultPinStyle.iconGlyph)
          .setValue(s.defaultPinStyle.iconGlyph)
          .onChange(async (value) => {
            s.defaultPinStyle.iconGlyph = value.trim() || DEFAULT_SETTINGS.defaultPinStyle.iconGlyph;
            await this.save();
          }),
      );

    new Setting(containerEl)
      .setName("Colour")
      .setDesc("Pin colour (#RRGGBB).")
      .addColorPicker((picker) =>
        picker.setValue(s.defaultPinStyle.iconColor).onChange(async (value) => {
          if (!isValidHexColor(value)) return;
          s.defaultPinStyle.iconColor = value.toUpperCase();
          await this.save();
        }),
      );

    new Setting(containerEl).setName("Shape").addDropdown((dropdown) => {
      for (const shape of ICON_SHAPES) dropdown.addOption(shape, shape);
      dropdown.setValue(s.defaultPinStyle.iconShape).onChange(async (value) => {
        if (!isIconShape(value)) return;
        s.defaultPinStyle.iconShape = value;
        await this.save();
      });
    });

    new Setting(containerEl).setName("Size").addDropdown((dropdown) => {
      for (const size of ICON_SIZES) dropdown.addOption(size, size);
      dropdown.setValue(s.defaultPinStyle.iconSize).onChange(async (value) => {
        if (!isIconSize(value)) return;
        s.defaultPinStyle.iconSize = value;
        await this.save();
      });
    });

    this.displayLibrary(containerEl, s);
  }

  /**
   * The preset library (spec pin-presets "Preset library"). A library preset is
   * a template: a map copies it when it is used, so editing or deleting an
   * entry here never changes a map. Each row edits one entry; every change saves.
   */
  private displayLibrary(containerEl: HTMLElement, s: MythicalMapsSettings): void {
    new Setting(containerEl).setName("Pin preset library").setHeading();

    new Setting(containerEl)
      .setName("Add the library to new maps")
      .setDesc("Copy every library preset into each map made with New map from image.")
      .addToggle((toggle) =>
        toggle.setValue(s.seedNewMaps).onChange(async (value) => {
          s.seedNewMaps = value;
          await this.save();
        }),
      );

    s.presetLibrary.forEach((preset, index) => this.displayLibraryRow(containerEl, s, preset, index));

    new Setting(containerEl)
      .setName("Add a preset")
      .setDesc("A map copies a library preset when you use it. Changing or deleting one here never changes a map.")
      .addButton((button) =>
        button.setButtonText("Add preset").onClick(async () => {
          const added = addLibraryPreset(s.presetLibrary, { name: NEW_PRESET_NAME });
          if (!added.ok) return;
          s.presetLibrary = added.library;
          await this.save();
          this.display();
        }),
      );
  }

  private displayLibraryRow(containerEl: HTMLElement, s: MythicalMapsSettings, preset: LibraryPreset, index: number): void {
    const edit = async (change: (style: LibraryPreset["style"]) => void): Promise<void> => {
      change(preset.style);
      await this.save();
    };
    const row = new Setting(containerEl).setName(`Preset ${index + 1}`);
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
          this.display();
        }),
    );
    row.addExtraButton((button) =>
      button
        .setIcon("trash")
        .setTooltip("Delete this preset (no map changes)")
        .onClick(async () => {
          s.presetLibrary = s.presetLibrary.filter((p) => p.id !== preset.id);
          await this.save();
          this.display();
        }),
    );
  }
}
