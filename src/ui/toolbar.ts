/**
 * Map toolbar (design D10, spec map-editing "Create features"): the editing
 * modes Select, Pin, Label, Region and Path, the Measure mode, plus Fit.
 *
 * Built in the parent's own document (pop-out windows) with Obsidian's DOM
 * helpers; icons come through the injected `IconProvider`. The toolbar only
 * reports clicks: the view owns the mode.
 */
import type { PresetChoice, PresetChoices } from "../core/presetLibrary";
import type { IconProvider } from "./featureRenderer";

export const EDIT_MODES = ["select", "pin", "label", "region", "path", "measure"] as const;
export type EditMode = (typeof EDIT_MODES)[number];

export const MODE_BUTTONS: Record<EditMode, { icon: string; title: string }> = {
  select: { icon: "mouse-pointer-2", title: "Select" },
  pin: { icon: "map-pin", title: "Pin" },
  label: { icon: "type", title: "Label" },
  region: { icon: "pentagon", title: "Region" },
  path: { icon: "route", title: "Path" },
  measure: { icon: "ruler", title: "Measure" },
};
export const FIT_BUTTON = { icon: "maximize", title: "Fit map to view" };

/** What a plain map click creates: Pin mode a pin, Label mode a label; Shift-click always a pin. Null creates nothing. */
export function creationKindFor(mode: EditMode, shiftKey: boolean): "pin" | "label" | null {
  if (shiftKey) return "pin";
  return mode === "pin" ? "pin" : mode === "label" ? "label" : null;
}

export const NO_PRESET_LABEL = "No preset";
export const LIBRARY_GROUP_LABEL = "Library";
export const PRESET_SELECT_TITLE = "Preset for new pins";

/** Value of a `<select>` option: `""` (no preset), `map:<id>` or `library:<id>`. */
export function choiceValue(choice: PresetChoice | null): string {
  return choice === null ? "" : `${choice.source}:${choice.id}`;
}

/** The choice an option value stands for, or null for "No preset" or an unknown value. */
export function choiceFromValue(value: string): PresetChoice | null {
  const colon = value.indexOf(":");
  if (colon < 0) return null;
  const source = value.slice(0, colon);
  const id = value.slice(colon + 1);
  return (source === "map" || source === "library") && id !== "" ? { source, id } : null;
}

/** The preset dropdown shown in Pin mode (spec pin-presets "Choose a preset when placing pins"). */
export interface PresetControl {
  /** What to list: the map's presets, then library presets not yet in the map. */
  choices(): PresetChoices;
  /** The current choice (already checked against `choices()`), or null. */
  current(): PresetChoice | null;
  /** The user chose; null is "No preset". Picking never changes the map. */
  choose(choice: PresetChoice | null): void;
}

export interface ToolbarOptions {
  mode: EditMode;
  icons: IconProvider;
  onMode(mode: EditMode): void;
  onFit(): void;
  /** Omitted: no preset dropdown. */
  presets?: PresetControl;
}

export interface ToolbarHandle {
  readonly el: HTMLElement;
  /** Highlight the button of `mode` (does not call `onMode`). */
  setMode(mode: EditMode): void;
  /** Rebuild the preset dropdown from the control's current choices (the map or the library changed). */
  refreshPresets(): void;
  destroy(): void;
}

export function createToolbar(parent: HTMLElement, options: ToolbarOptions): ToolbarHandle {
  const el = parent.createDiv({ cls: "mythical-map-toolbar" });
  el.setAttribute("role", "toolbar");
  const buttons = new Map<EditMode, HTMLElement>();
  const makeButton = (spec: { icon: string; title: string }, onClick: () => void): HTMLElement => {
    const button = el.createEl("button", { cls: "mythical-map-tool" });
    button.setAttribute("aria-label", spec.title);
    button.setAttribute("title", spec.title);
    options.icons.set(button, spec.icon);
    button.addEventListener("click", onClick);
    return button;
  };
  for (const mode of EDIT_MODES) buttons.set(mode, makeButton(MODE_BUTTONS[mode], () => options.onMode(mode)));
  makeButton(FIT_BUTTON, () => options.onFit()).addClass("mythical-map-tool-fit");

  const presetControl = options.presets;
  const select = presetControl ? el.createEl("select", { cls: "mythical-map-preset-select" }) : null;
  if (select) {
    select.setAttribute("aria-label", PRESET_SELECT_TITLE);
    select.setAttribute("title", PRESET_SELECT_TITLE);
    select.addEventListener("change", () => presetControl?.choose(choiceFromValue(select.value)));
  }
  const refreshPresets = (): void => {
    if (!select || !presetControl) return;
    const { map, library } = presetControl.choices();
    select.empty();
    select.createEl("option", { text: NO_PRESET_LABEL }).value = "";
    for (const preset of map) select.createEl("option", { text: preset.name }).value = choiceValue({ source: "map", id: preset.id });
    if (library.length > 0) {
      const group = select.createEl("optgroup");
      group.setAttribute("label", LIBRARY_GROUP_LABEL);
      for (const entry of library) group.createEl("option", { text: entry.name }).value = choiceValue({ source: "library", id: entry.id });
    }
    select.value = choiceValue(presetControl.current());
  };

  const setMode = (mode: EditMode): void => {
    for (const [m, button] of buttons) {
      button.toggleClass("is-active", m === mode);
      button.setAttribute("aria-pressed", String(m === mode));
    }
    // The dropdown belongs to Pin mode only.
    select?.toggleClass("is-hidden", mode !== "pin");
  };
  setMode(options.mode);
  refreshPresets();
  return { el, setMode, refreshPresets, destroy: () => el.remove() };
}
