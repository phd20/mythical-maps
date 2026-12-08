import { describe, expect, it } from "vitest";
import { App, MockElement } from "./mocks/obsidian";
import {
  CANCEL_UPDATE_TEXT,
  KEEP_TEXT,
  PresetCompareModal,
  UPDATE_ALL_TEXT,
  UPDATE_TEXT,
  UpdateAllModal,
} from "../src/obsidian/presetCompareModal";
import type { PinPreset } from "../src/core/schema";

const preset: PinPreset = { id: "k3f9a2xq", name: "Town (north)", from: "lib00001", style: { iconGlyph: "castle", iconColor: "#C0392B" } };
const original = { id: "lib00001", name: "Town", style: { iconGlyph: "tent", iconSize: "small" as const } };

function click(root: MockElement, text: string): void {
  root.findAll((e) => e.tag === "button" && e.text === text)[0]!.listeners.click?.forEach((cb) => cb({ type: "click" }));
}

describe("PresetCompareModal", () => {
  const open = () => {
    const modal = new PresetCompareModal(new App() as never, preset, original);
    modal.open();
    return { modal, root: modal.contentEl as unknown as MockElement };
  };

  it("shows both styles side by side, even when both sides changed", () => {
    const { root } = open();
    const side = (name: string) => root.findAll((e) => e.attributes["data-compare-side"] === name)[0]!.findAll((e) => e.classes.has("mythical-map-preset-line")).map((e) => e.text);
    expect(side("map")).toEqual(["Icon: castle", "Colour: #C0392B", "Shape: Default", "Size: Default"]);
    expect(side("library")).toEqual(["Icon: tent", "Colour: Default", "Shape: Default", "Size: small"]);
  });

  it("resolves true for Update, and false for Keep and for a dismiss", async () => {
    const a = open();
    click(a.root, UPDATE_TEXT);
    await expect(a.modal.result).resolves.toBe(true);
    const b = open();
    click(b.root, KEEP_TEXT);
    await expect(b.modal.result).resolves.toBe(false);
    const c = open();
    c.modal.close();
    await expect(c.modal.result).resolves.toBe(false);
  });
});

describe("UpdateAllModal", () => {
  const open = () => {
    const modal = new UpdateAllModal(new App() as never, [preset, { id: "p81mz0cd", name: "Camp" }]);
    modal.open();
    return { modal, root: modal.contentEl as unknown as MockElement };
  };

  it("lists the names, and resolves true only for Update all", async () => {
    const a = open();
    expect(a.root.findAll((e) => e.tag === "li").map((e) => e.text)).toEqual(["Town (north)", "Camp"]);
    click(a.root, UPDATE_ALL_TEXT);
    await expect(a.modal.result).resolves.toBe(true);
    const b = open();
    click(b.root, CANCEL_UPDATE_TEXT);
    await expect(b.modal.result).resolves.toBe(false);
  });
});
