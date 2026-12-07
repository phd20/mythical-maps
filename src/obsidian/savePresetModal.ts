/**
 * "Save as preset" dialog (spec pin-presets "Save a pin's style as a preset").
 * It asks for a name and a scope: this map, the library, or both. While the
 * map is locked, the scopes that edit the map are disabled with a reason, and
 * the library scope stays available. The view does the save through `submit`;
 * a refusal keeps the dialog open and shows its message.
 */
import { Modal, type App } from "obsidian";
import { NAME_REQUIRED, type SaveScope } from "../core/presetLibrary";

export const SAVE_PRESET_TITLE = "Save as preset";
export const SAVE_PRESET_BUTTON = "Save";
export const NAME_LABEL = "Name";
export const SCOPE_LABEL = "Save to";
export const SCOPE_LABELS: Record<SaveScope, string> = {
  map: "This map",
  library: "The library",
  both: "This map and the library",
};
export const LOCKED_SCOPE_REASON = "The map is locked. Unlock it to save to this map.";

export interface SavePresetRequest {
  /** The name shown at first. */
  defaultName: string;
  /** True while the map is locked. */
  locked: boolean;
  /** Save; returns an error message, or null when the save worked. */
  submit(name: string, scope: SaveScope): string | null;
}

export class SavePresetModal extends Modal {
  private nameEl: HTMLInputElement | null = null;
  private scopeEl: HTMLSelectElement | null = null;
  private errorEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly request: SavePresetRequest,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    const { locked } = this.request;
    contentEl.empty();
    contentEl.createEl("h3", { text: SAVE_PRESET_TITLE });
    contentEl.createEl("label", { text: NAME_LABEL });
    this.nameEl = contentEl.createEl("input", { type: "text" });
    this.nameEl.setAttribute("aria-label", NAME_LABEL);
    this.nameEl.value = this.request.defaultName;
    contentEl.createEl("label", { text: SCOPE_LABEL });
    this.scopeEl = contentEl.createEl("select", { cls: "dropdown" });
    this.scopeEl.setAttribute("aria-label", SCOPE_LABEL);
    for (const scope of ["map", "library", "both"] as const) {
      const option = this.scopeEl.createEl("option", { text: SCOPE_LABELS[scope] });
      option.value = scope;
      if (locked && scope !== "library") option.disabled = true;
    }
    this.scopeEl.value = locked ? "library" : "map";
    if (locked) contentEl.createEl("p", { text: LOCKED_SCOPE_REASON });
    this.errorEl = contentEl.createEl("p");
    this.errorEl.setAttribute("style", "min-height: 1.4em; color: var(--text-error);");
    this.nameEl.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Enter") this.save();
    });
    const buttons = contentEl.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    buttons.createEl("button", { cls: "mod-cta", text: SAVE_PRESET_BUTTON }).addEventListener("click", () => this.save());
    this.nameEl.focus();
  }

  /** Check the name, then save. On success close the dialog; otherwise show the problem. */
  save(): boolean {
    const name = this.nameEl?.value ?? "";
    const scope = (this.scopeEl?.value ?? "map") as SaveScope;
    const error = name.trim() === "" ? NAME_REQUIRED : this.request.submit(name, scope);
    if (error !== null) {
      this.errorEl?.setText(error);
      return false;
    }
    this.close();
    return true;
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
