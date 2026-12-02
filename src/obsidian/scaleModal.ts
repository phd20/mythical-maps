/**
 * Asks for the real distance when setting the map scale (design D5 of
 * `add-distance-scale`, spec map-editing "Set the map scale"). The view gives it
 * a `compute` step (from two points, or from the map width); an invalid entry
 * keeps the dialog open and says what is wrong.
 */
import { Modal, type App } from "obsidian";
import { COMMON_UNITS, parseDistance, type ScaleResult } from "../core/measure";
import type { MapScale } from "../core/schema";

export type ScaleMode = "points" | "width";

export interface ScaleRequest {
  mode: ScaleMode;
  /** The unit shown at first (the current scale's, if any). */
  unit: string;
  /** Turns the entry into a scale, or says what is wrong with it. */
  compute(distance: number, unit: string): ScaleResult;
  onSubmit(scale: MapScale): void;
  /** The dialog closed, whether or not a scale was set. */
  onClose?(): void;
}

export const SCALE_TITLE = "Set map scale";
export const SCALE_BUTTON_TEXT = "Set scale";
export const BAD_DISTANCE = "Enter a distance greater than 0.";

const LABELS: Record<ScaleMode, string> = {
  points: "Real distance between the two points",
  width: "Real width of the whole map",
};

export class SetScaleModal extends Modal {
  private distanceEl: HTMLInputElement | null = null;
  private unitEl: HTMLInputElement | null = null;
  private errorEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly request: ScaleRequest,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: SCALE_TITLE });
    contentEl.createEl("p", { text: LABELS[this.request.mode] });
    const row = contentEl.createDiv();
    row.setAttribute("style", "display: flex; gap: 8px; margin-bottom: 8px;");
    this.distanceEl = row.createEl("input", { type: "text", placeholder: "Distance" });
    this.distanceEl.setAttribute("aria-label", "Distance");
    this.unitEl = row.createEl("input", { type: "text", placeholder: "Unit" });
    this.unitEl.setAttribute("aria-label", "Unit");
    this.unitEl.value = this.request.unit;
    const listId = "mythical-map-units";
    this.unitEl.setAttribute("list", listId);
    const list = row.createEl("datalist");
    list.setAttribute("id", listId);
    for (const unit of COMMON_UNITS) list.createEl("option", { value: unit });
    this.errorEl = contentEl.createEl("p");
    this.errorEl.setAttribute("style", "min-height: 1.4em; color: var(--text-error);");
    for (const input of [this.distanceEl, this.unitEl]) {
      input.addEventListener("keydown", (event) => {
        if ((event as KeyboardEvent).key === "Enter") this.submit();
      });
    }
    const buttons = contentEl.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    buttons.createEl("button", { cls: "mod-cta", text: SCALE_BUTTON_TEXT }).addEventListener("click", () => this.submit());
    this.distanceEl.focus();
  }

  /** Check the entry; on success close and report the scale, otherwise show the problem. */
  submit(): boolean {
    const distance = parseDistance(this.distanceEl?.value ?? "");
    const result = distance === null ? ({ ok: false, error: BAD_DISTANCE } as const) : this.request.compute(distance, this.unitEl?.value ?? "");
    if (!result.ok) {
      this.errorEl?.setText(result.error);
      return false;
    }
    this.request.onSubmit(result.scale);
    this.close();
    return true;
  }

  override onClose(): void {
    this.contentEl.empty();
    this.request.onClose?.();
  }
}

export function openScaleDialog(app: App, request: ScaleRequest): void {
  new SetScaleModal(app, request).open();
}
