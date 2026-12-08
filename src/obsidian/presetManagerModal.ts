/**
 * The preset manager (spec pin-presets "Manage map presets"): a dialog that
 * lists the current map's presets with their style controls, the number of pins
 * that use each one, and its library status. The user can rename, edit and
 * delete a preset. Every change is one op through `host.edit`, so it is one
 * undo step and the lock applies; while the map is locked the controls are
 * disabled and a reason shows. The list is drawn again from the model after
 * each change, so undo and redo from outside show up.
 */
import { Modal, type App } from "obsidian";
import { editedPreset, presetUsage, type PresetEdit, type RemoveMode } from "../core/presets";
import { isValidHexColor, DEFAULT_STYLES } from "../core/style";
import {
  differingPresets,
  findLibraryPreset,
  libraryStatus,
  updateAllFromLibrary,
  updateFromLibrary,
  type LibraryPreset,
  type LibraryStatus,
} from "../core/presetLibrary";
import { ICON_SHAPES, ICON_SIZES, type MapDocument, type PinPreset } from "../core/schema";
import type { ApplyResult } from "../core/document";
import type { EditOp } from "./mapView";

export const PRESET_MANAGER_TITLE = "Pin presets";
export const NO_PRESETS_TEXT = "This map has no presets yet. Use Save as preset on a pin's form.";
export const LOCKED_REASON = "The map is locked. Unlock it to change presets.";
export const NAME_NEEDED = "A preset needs a name.";
export const BAD_COLOUR = "Enter a colour as #RRGGBB.";
export const DEFAULT_CHOICE_LABEL = "Default";
export const DELETE_LABEL = "Delete";
export const UPDATE_LABEL = "Update";
export const UPDATE_ALL_LABEL = "Update all";
export const SAVE_TO_LIBRARY_LABEL = "Save to library";
export const LOCKED_SAVE_REASON = "The map is locked. Unlock it to add this preset to the library.";

export const STATUS_LABELS: Record<LibraryStatus, string> = {
  none: "",
  same: "Matches library",
  differs: "Differs from library",
  missing: "Not in library",
};

export function usageLabel(count: number): string {
  return `${count} ${count === 1 ? "pin" : "pins"}`;
}

export interface PresetManagerHost {
  /** The current map, or null when none is open. */
  map(): MapDocument | null;
  /** The library, to show each preset's status. */
  library(): readonly LibraryPreset[];
  locked(): boolean;
  /** Apply an edit op; a not-ok result is refused (lock, invalid). */
  edit(op: EditOp): ApplyResult;
  /** Ask what to do with the pins that use a preset; null: cancel. */
  chooseDeleteMode(preset: PinPreset, usage: number): Promise<RemoveMode | null>;
  /** Show both styles and ask: Update (true) or Keep (false). */
  chooseUpdate(preset: PinPreset, original: LibraryPreset): Promise<boolean>;
  /** List the presets and ask once: Update all (true) or Cancel (false). */
  confirmUpdateAll(presets: PinPreset[]): Promise<boolean>;
  /** Save a map preset to the library (the view stores the library in the settings). */
  saveToLibrary(preset: PinPreset): { ok: true } | { ok: false; error: string };
  /** Call `listener` when the map or the lock changes; returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Icon suggestions for an icon box; omitted: plain text. */
  suggestIcons?(input: HTMLInputElement, pick: (name: string) => void): () => void;
}

export class PresetManagerModal extends Modal {
  private listEl: HTMLElement | null = null;
  /** The message of the last action that failed, shown above the list. */
  private messageEl: HTMLElement | null = null;
  private unsubscribe: (() => void) | null = null;
  private closers: Array<() => void> = [];

  constructor(
    app: App,
    private readonly host: PresetManagerHost,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    // `mythical-map-view` scopes the plugin's CSS; a dialog is outside the map view.
    contentEl.addClass("mythical-map-view", "mythical-map-preset-manager");
    // The dialog frame is wider than the default, so a preset's fields fit on one line (the mock has no frame).
    (this as { modalEl?: HTMLElement }).modalEl?.addClass("mythical-map-view", "mythical-map-preset-manager-frame");
    contentEl.empty();
    contentEl.createEl("h3", { text: PRESET_MANAGER_TITLE });
    this.messageEl = contentEl.createDiv({ cls: "mythical-map-preset-error mythical-map-preset-message" });
    this.listEl = contentEl.createDiv({ cls: "mythical-map-preset-list" });
    this.unsubscribe = this.host.subscribe(() => this.render());
    this.render();
  }

  override onClose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.release();
    this.contentEl.empty();
  }

  private release(): void {
    for (const close of this.closers.splice(0)) close();
  }

  /** Draw the list again from the model. */
  render(): void {
    const list = this.listEl;
    if (!list) return;
    this.release();
    list.empty();
    const map = this.host.map();
    const presets = map?.pinPresets ?? [];
    const locked = this.host.locked();
    if (locked) list.createEl("p", { cls: "mythical-map-preset-locked", text: LOCKED_REASON });
    if (!map || presets.length === 0) {
      list.createEl("p", { cls: "mythical-map-preset-empty", text: NO_PRESETS_TEXT });
      return;
    }
    const library = this.host.library();
    const differing = differingPresets(map, library);
    if (differing.length > 0) {
      const all = list.createEl("button", { text: `${UPDATE_ALL_LABEL} (${differing.length})` });
      all.setAttribute("data-preset-action", "update-all");
      all.disabled = locked;
      if (locked) all.setAttribute("title", LOCKED_REASON);
      all.addEventListener("click", () => void this.updateAll());
    }
    for (const preset of presets) this.renderRow(list, map, preset, library, locked);
  }

  private renderRow(list: HTMLElement, map: MapDocument, preset: PinPreset, library: readonly LibraryPreset[], locked: boolean): void {
    const row = list.createDiv({ cls: "mythical-map-preset-row" });
    row.setAttribute("data-preset-id", preset.id);
    const errorEl = row.createDiv({ cls: "mythical-map-preset-error" });
    const fail = (message: string): void => errorEl.setText(message);
    /** Apply an edit to this preset; show a refusal inline. */
    const commit = (edit: PresetEdit): void => {
      errorEl.setText("");
      const result = this.host.edit({ type: "upsertPreset", preset: editedPreset(preset, edit) });
      if (!result.ok) fail(result.error);
    };
    const field = (key: string, label: string): HTMLElement => {
      const wrap = row.createDiv({ cls: "mythical-map-preset-field" });
      wrap.setAttribute("data-preset-field", key);
      wrap.createEl("label", { text: label });
      return wrap;
    };
    const style = preset.style ?? {};

    const name = field("name", "Name").createEl("input", { type: "text" });
    name.value = preset.name;
    name.disabled = locked;
    name.addEventListener("change", () => {
      if (name.value.trim() === "") {
        name.value = preset.name;
        fail(NAME_NEEDED);
        return;
      }
      commit({ name: name.value });
    });

    const glyph = field("iconGlyph", "Icon").createEl("input", { type: "text", placeholder: DEFAULT_STYLES.pin.iconGlyph });
    glyph.value = style.iconGlyph ?? "";
    glyph.disabled = locked;
    glyph.addEventListener("change", () => commit({ style: { iconGlyph: glyph.value.trim() === "" ? undefined : glyph.value.trim() } }));
    if (!locked && this.host.suggestIcons) {
      this.closers.push(
        this.host.suggestIcons(glyph, (picked) => {
          glyph.value = picked;
          commit({ style: { iconGlyph: picked } });
        }),
      );
    }

    // A colour picker, with a button to go back to the default (no colour stored in the preset).
    const colourField = field("iconColor", "Colour");
    const colourBox = colourField.createDiv({ cls: "mythical-map-preset-colour" });
    const colour = colourBox.createEl("input", { type: "color", cls: "mythical-map-preset-swatch" });
    colour.value = (style.iconColor ?? DEFAULT_STYLES.pin.iconColor).toLowerCase();
    colour.disabled = locked;
    colour.setAttribute("aria-label", "Pick colour");
    // The picker shows the default when nothing is stored, so only a pick may commit.
    let picked = false;
    colour.addEventListener("input", () => {
      picked = true;
    });
    const commitColour = (): void => {
      if (!picked) return;
      picked = false;
      if (!isValidHexColor(colour.value)) return fail(BAD_COLOUR);
      if (colour.value.toUpperCase() === (style.iconColor ?? "").toUpperCase()) return;
      commit({ style: { iconColor: colour.value.toUpperCase() } });
    };
    // Some pickers send no change event when they close; leaving the picker commits too.
    colour.addEventListener("change", () => {
      picked = true;
      commitColour();
    });
    colour.addEventListener("blur", commitColour);
    const useDefault = colourBox.createEl("button", { text: DEFAULT_CHOICE_LABEL, cls: "mythical-map-preset-colour-default" });
    useDefault.setAttribute("data-preset-action", "colourDefault");
    useDefault.disabled = locked || style.iconColor === undefined;
    useDefault.setAttribute("title", locked ? LOCKED_REASON : style.iconColor === undefined ? "No colour is set." : "Remove the colour from this preset.");
    useDefault.addEventListener("click", () => commit({ style: { iconColor: undefined } }));

    const choices = <T extends string>(key: "iconShape" | "iconSize", label: string, values: readonly T[]): void => {
      const select = field(key, label).createEl("select", { cls: "dropdown" });
      select.createEl("option", { text: DEFAULT_CHOICE_LABEL }).value = "";
      for (const value of values) select.createEl("option", { text: value }).value = value;
      select.value = style[key] ?? "";
      select.disabled = locked;
      select.addEventListener("change", () => commit({ style: { [key]: select.value === "" ? undefined : select.value } }));
    };
    choices("iconShape", "Shape", ICON_SHAPES);
    choices("iconSize", "Size", ICON_SIZES);

    // Second line of the card: what the preset does for the map, then its actions.
    const footer = row.createDiv({ cls: "mythical-map-preset-footer" });
    const info = footer.createDiv({ cls: "mythical-map-preset-info" });
    const usage = presetUsage(map, preset.id);
    info.createSpan({ cls: "mythical-map-preset-usage", text: usageLabel(usage) }).setAttribute("data-preset-usage", String(usage));
    const status = libraryStatus(preset, library);
    const statusEl = info.createSpan({ cls: "mythical-map-preset-status", text: STATUS_LABELS[status] });
    statusEl.setAttribute("data-preset-status", status);
    const buttons = footer.createDiv({ cls: "mythical-map-preset-actions" });

    const action = (key: string, label: string, disabled: boolean, reason: string, run: () => void): void => {
      const button = buttons.createEl("button", { text: label });
      button.setAttribute("data-preset-action", key);
      button.disabled = disabled;
      if (disabled) button.setAttribute("title", reason);
      button.addEventListener("click", () => run());
    };
    // Update replaces the map preset's style, so it needs an unlocked map. Saving to an existing
    // library entry only changes the settings; a new entry also sets `from` on the preset.
    if (status === "differs") action("update", UPDATE_LABEL, locked, LOCKED_REASON, () => void this.update(preset));
    const editsMap = findLibraryPreset(library, preset.from ?? "") === undefined;
    action("save-to-library", SAVE_TO_LIBRARY_LABEL, locked && editsMap, LOCKED_SAVE_REASON, () => this.saveToLibrary(preset));

    const remove = buttons.createEl("button", { cls: "mod-warning", text: DELETE_LABEL });
    remove.setAttribute("data-preset-action", "delete");
    remove.disabled = locked;
    remove.addEventListener("click", () => void this.remove(preset));
  }

  /** Delete a preset. A preset that pins use asks first; an unused one goes at once. */
  async remove(preset: PinPreset): Promise<void> {
    const map = this.host.map();
    if (!map) return;
    const usage = presetUsage(map, preset.id);
    const mode = usage === 0 ? "unset" : await this.host.chooseDeleteMode(preset, usage);
    if (mode === null) return;
    this.host.edit({ type: "deletePreset", id: preset.id, mode });
  }

  private say(message: string): void {
    this.messageEl?.setText(message);
  }

  /** Update one preset from its library original, after the user has seen both styles. */
  async update(preset: PinPreset): Promise<void> {
    this.say("");
    const map = this.host.map();
    if (!map) return;
    const library = this.host.library();
    const step = updateFromLibrary(map, library, preset.id);
    if (!step.ok) return this.say(step.error);
    const original = findLibraryPreset(library, preset.from ?? "");
    if (!original || !(await this.host.chooseUpdate(preset, original))) return;
    const result = this.host.edit(step.op);
    if (!result.ok) this.say(result.error);
  }

  /** Update every differing preset in one undo step, after one confirmation. */
  async updateAll(): Promise<void> {
    this.say("");
    const map = this.host.map();
    if (!map) return;
    const library = this.host.library();
    const plan = updateAllFromLibrary(map, library);
    if (!plan.ok) return this.say(plan.error);
    if (!(await this.host.confirmUpdateAll(differingPresets(map, library)))) return;
    const result = this.host.edit(plan.op);
    if (!result.ok) this.say(result.error);
  }

  /** Save a preset to the library: the library entry takes its style, or a new entry is added. */
  saveToLibrary(preset: PinPreset): void {
    this.say("");
    const result = this.host.saveToLibrary(preset);
    if (!result.ok) this.say(result.error);
  }
}
