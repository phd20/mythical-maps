/**
 * The two questions of "Update from library" (spec pin-presets): one preset,
 * with both styles side by side so the user chooses (the plugin never merges
 * them); and "Update all", with the names of every preset it will change.
 * Each resolves true on the confirm button, and false on Keep, Cancel or any
 * other way to close the dialog.
 */
import { Modal, type App } from "obsidian";
import { describeStyle } from "../core/presetLibrary";
import type { LibraryPreset } from "../core/presetLibrary";
import type { PinPreset, PinStyle } from "../core/schema";

export const COMPARE_TITLE = "Update from library?";
export const UPDATE_TEXT = "Update";
export const KEEP_TEXT = "Keep";
export const MAP_COLUMN_TEXT = "This map";
export const LIBRARY_COLUMN_TEXT = "Library";
export const UPDATE_ALL_TITLE = "Update all from library?";
export const UPDATE_ALL_TEXT = "Update all";
export const CANCEL_UPDATE_TEXT = "Cancel";

abstract class AnswerModal extends Modal {
  private answer = false;
  private resolveAnswer: (ok: boolean) => void = () => undefined;
  /** Settles once the modal closes. */
  readonly result: Promise<boolean>;

  constructor(app: App) {
    super(app);
    this.result = new Promise((resolve) => {
      this.resolveAnswer = resolve;
    });
  }

  /** Confirm and close. */
  confirm(): void {
    this.answer = true;
    this.close();
  }

  override onClose(): void {
    this.contentEl.empty();
    this.resolveAnswer(this.answer);
  }
}

export class PresetCompareModal extends AnswerModal {
  constructor(
    app: App,
    private readonly preset: PinPreset,
    private readonly original: LibraryPreset,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("mythical-map-view", "mythical-map-preset-compare");
    contentEl.empty();
    contentEl.createEl("h3", { text: COMPARE_TITLE });
    contentEl.createEl("p", { text: `"${this.preset.name}" keeps its name. Update replaces its style with the library style.` });
    const columns = contentEl.createDiv({ cls: "mythical-map-preset-columns" });
    this.column(columns, MAP_COLUMN_TEXT, this.preset.style, "map");
    this.column(columns, LIBRARY_COLUMN_TEXT, this.original.style, "library");
    const buttons = contentEl.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: KEEP_TEXT }).addEventListener("click", () => this.close());
    buttons.createEl("button", { cls: "mod-cta", text: UPDATE_TEXT }).addEventListener("click", () => this.confirm());
  }

  private column(parent: HTMLElement, title: string, style: PinStyle | undefined, side: string): void {
    const col = parent.createDiv({ cls: "mythical-map-preset-column" });
    col.setAttribute("data-compare-side", side);
    col.createEl("h4", { text: title });
    for (const line of describeStyle(style)) {
      col.createDiv({ cls: "mythical-map-preset-line", text: `${line.label}: ${line.value}` });
    }
  }
}

export class UpdateAllModal extends AnswerModal {
  constructor(
    app: App,
    private readonly presets: readonly PinPreset[],
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: UPDATE_ALL_TITLE });
    contentEl.createEl("p", { text: "These presets take their style from the library. Each keeps its name." });
    const list = contentEl.createEl("ul");
    for (const preset of this.presets) list.createEl("li", { text: preset.name });
    const buttons = contentEl.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: CANCEL_UPDATE_TEXT }).addEventListener("click", () => this.close());
    buttons.createEl("button", { cls: "mod-cta", text: UPDATE_ALL_TEXT }).addEventListener("click", () => this.confirm());
  }
}

/** Show both styles and wait for Update (true) or Keep (false). */
export function askUpdateFromLibrary(app: App, preset: PinPreset, original: LibraryPreset): Promise<boolean> {
  const modal = new PresetCompareModal(app, preset, original);
  modal.open();
  return modal.result;
}

/** List the presets and wait for Update all (true) or Cancel (false). */
export function askUpdateAll(app: App, presets: readonly PinPreset[]): Promise<boolean> {
  const modal = new UpdateAllModal(app, presets);
  modal.open();
  return modal.result;
}
