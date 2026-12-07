/**
 * Asks what to do with the pins that use a preset before it is deleted (spec
 * pin-presets "Manage map presets"): copy the preset's style onto them, or
 * leave them unstyled. Resolves to the choice, or null when the user cancels
 * or dismisses the dialog. A preset no pin uses is deleted with no dialog.
 */
import { Modal, type App } from "obsidian";
import type { RemoveMode } from "../core/presets";

export const DELETE_PRESET_TITLE = "Delete preset?";
export const COPY_STYLE_TEXT = "Copy style to pins";
export const LEAVE_UNSTYLED_TEXT = "Leave pins unstyled";
export const CANCEL_TEXT = "Cancel";

/** The question, with the preset's name and the number of pins that use it. */
export function deletePresetMessage(name: string, usage: number): string {
  const pins = `${usage} ${usage === 1 ? "pin uses" : "pins use"}`;
  return `${pins} the preset "${name}". Copy its style onto ${usage === 1 ? "that pin" : "those pins"} first, or leave ${usage === 1 ? "it" : "them"} unstyled? You can undo this with Mod+Z.`;
}

export class DeletePresetModal extends Modal {
  private choice: RemoveMode | null = null;
  private resolveChoice: (mode: RemoveMode | null) => void = () => undefined;
  /** Settles once the modal closes. */
  readonly result: Promise<RemoveMode | null>;

  constructor(
    app: App,
    private readonly name: string,
    private readonly usage: number,
  ) {
    super(app);
    this.result = new Promise((resolve) => {
      this.resolveChoice = resolve;
    });
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: DELETE_PRESET_TITLE });
    contentEl.createEl("p", { text: deletePresetMessage(this.name, this.usage) });
    const buttons = contentEl.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: CANCEL_TEXT }).addEventListener("click", () => this.close());
    buttons.createEl("button", { cls: "mod-warning", text: LEAVE_UNSTYLED_TEXT }).addEventListener("click", () => this.choose("unset"));
    buttons.createEl("button", { cls: "mod-cta", text: COPY_STYLE_TEXT }).addEventListener("click", () => this.choose("bake"));
  }

  /** Pick a mode and close. */
  choose(mode: RemoveMode): void {
    this.choice = mode;
    this.close();
  }

  override onClose(): void {
    this.contentEl.empty();
    this.resolveChoice(this.choice);
  }
}

/** Open the dialog and wait for the user's answer. */
export function askDeleteMode(app: App, name: string, usage: number): Promise<RemoveMode | null> {
  const modal = new DeletePresetModal(app, name, usage);
  modal.open();
  return modal.result;
}
