import { describe, expect, it } from "vitest";
import { App, MockElement } from "./mocks/obsidian";
import { COPY_STYLE_TEXT, DeletePresetModal, LEAVE_UNSTYLED_TEXT, CANCEL_TEXT, deletePresetMessage } from "../src/obsidian/deletePresetModal";

function open(usage = 4) {
  const modal = new DeletePresetModal(new App() as never, "Town", usage);
  modal.open();
  const root = modal.contentEl as unknown as MockElement;
  const click = (text: string) => root.findAll((e) => e.tag === "button" && e.text === text)[0]!.listeners.click?.forEach((cb) => cb({ type: "click" }));
  return { modal, root, click };
}

describe("DeletePresetModal", () => {
  it("names the preset and the number of pins", () => {
    expect(deletePresetMessage("Town", 4)).toContain('4 pins use the preset "Town"');
    expect(deletePresetMessage("Town", 1)).toContain("1 pin uses");
    const { root } = open();
    expect(root.findAll((e) => e.text === deletePresetMessage("Town", 4))).toHaveLength(1);
  });

  it("resolves bake for the copy button", async () => {
    const { modal, click } = open();
    click(COPY_STYLE_TEXT);
    await expect(modal.result).resolves.toBe("bake");
  });

  it("resolves unset for the leave-unstyled button", async () => {
    const { modal, click } = open();
    click(LEAVE_UNSTYLED_TEXT);
    await expect(modal.result).resolves.toBe("unset");
  });

  it("resolves null on cancel and on dismiss", async () => {
    const a = open();
    a.click(CANCEL_TEXT);
    await expect(a.modal.result).resolves.toBeNull();
    const b = open();
    b.modal.close();
    await expect(b.modal.result).resolves.toBeNull();
  });
});
