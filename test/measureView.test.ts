import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { App, MockElement, Modal, TFile, WorkspaceLeaf } from "./mocks/obsidian";
import { LOCKED_NOTICE, MapView } from "../src/obsidian/mapView";
import { BAD_DISTANCE, SCALE_BUTTON_TEXT, SetScaleModal, type ScaleRequest } from "../src/obsidian/scaleModal";
import type { BaseMapHandle, BaseMapOptions } from "../src/ui/baseMap";
import type { LatLng } from "../src/core/schema";
import { pixelToPos, zoomFor } from "../src/core/frame";

// The fixture as a map without a scale, whatever has been saved into it by hand.
const MAP = JSON.stringify({
  ...(JSON.parse(readFileSync(fileURLToPath(new URL("../test-vault/Maps/all-types.map", import.meta.url)), "utf8")) as object),
  scale: undefined,
});
// all-types.map is 4096 × 3072.
const at = (x: number, y: number): LatLng => pixelToPos(x, y, zoomFor(4096, 3072));

function open() {
  const view = new MapView(new WorkspaceLeaf(new App()) as never);
  const options: BaseMapOptions[] = [];
  const measureCalls: string[] = [];
  view.mountMap = (_parent, o) => {
    options.push(o);
    const measure = {
      setActive: (on: boolean) => measureCalls.push(`active:${on}`),
      click: (pos: LatLng) => measureCalls.push(`click:${pos.join(",")}`),
      startCalibration: () => {
        measureCalls.push("calibrate");
        return true;
      },
      refresh: () => measureCalls.push("refresh"),
      destroy() {},
    };
    return { refresh() {}, destroy() {}, render() {}, fit() {}, currentViewport: () => null, measure } as unknown as BaseMapHandle;
  };
  const notices: string[] = [];
  view.notify = (m) => notices.push(m);
  const requests: ScaleRequest[] = [];
  view.askScale = (r) => requests.push(r);
  (view as unknown as { loadFile(f: TFile, d: string): void }).loadFile(new TFile("Maps/all-types.map"), MAP);
  const measure = () => options.at(-1)!.measure!;
  return { view, options, measure, measureCalls, notices, requests };
}

describe("Measure mode in the view", () => {
  it("turns the measure layer on and off with the mode", () => {
    const { view, measureCalls } = open();
    view.setEditMode("measure");
    expect(measureCalls.at(-1)).toBe("active:true");
    view.setEditMode("pin");
    expect(measureCalls.at(-1)).toBe("active:false");
  });

  it("sends map clicks to the route, never creating a feature, even with Shift or when locked", () => {
    const { view, options, measureCalls } = open();
    const before = view.mapStore!.map.features.length;
    view.setEditMode("measure");
    options.at(-1)!.pointer!.onClick!(at(10, 10), { shiftKey: true } as MouseEvent);
    view.setLocked(true);
    options.at(-1)!.pointer!.onClick!(at(20, 20), { shiftKey: false } as MouseEvent);
    expect(measureCalls.filter((c) => c.startsWith("click:"))).toHaveLength(2);
    expect(view.mapStore!.map.features).toHaveLength(before);
    expect(view.mapStore!.dirty).toBe(false);
  });

  it("tells the layer about the lock and refreshes it when the lock changes", () => {
    const { view, measure, measureCalls } = open();
    expect(measure().locked()).toBe(false);
    measureCalls.length = 0;
    view.setLocked(true);
    expect(measure().locked()).toBe(true);
    expect(measureCalls).toContain("refresh");
  });

  it("gives the layer the image and the current scale", () => {
    const { view, measure } = open();
    expect(measure().image()).toMatchObject({ width: 4096, height: 3072 });
    expect(measure().scale()).toBeUndefined();
    view.edit({ type: "setScale", scale: { unit: "mi", perPixel: 0.5 } });
    expect(measure().scale()).toEqual({ unit: "mi", perPixel: 0.5 });
  });
});

describe("Set the map scale", () => {
  it("asks for the distance between the two points, then saves the scale", () => {
    const { view, measure, requests, measureCalls } = open();
    measure().onCalibrated(at(0, 0), at(400, 0));
    expect(requests).toHaveLength(1);
    const request = requests[0]!;
    expect(request.mode).toBe("points");
    expect(request.unit).toBe("mi");
    expect(request.compute(20, "mi")).toEqual({ ok: true, scale: { unit: "mi", perPixel: 0.05 } });
    request.onSubmit({ unit: "mi", perPixel: 0.05 });
    expect(view.mapStore!.map.scale).toEqual({ unit: "mi", perPixel: 0.05 });
    expect(view.mapStore!.dirty).toBe(true);
    expect(measureCalls).toContain("refresh");
  });

  it("refreshes the readout when the dialog closes, even without a scale", () => {
    const { measure, requests, measureCalls } = open();
    measure().onWidthRequested();
    measureCalls.length = 0;
    requests[0]!.onClose?.();
    expect(measureCalls).toEqual(["refresh"]);
  });

  it("sets the scale from the width of the map", () => {
    const { measure, requests } = open();
    measure().onWidthRequested();
    expect(requests[0]?.mode).toBe("width");
    expect(requests[0]?.compute(409.6, "km")).toEqual({ ok: true, scale: { unit: "km", perPixel: 0.1 } });
  });

  it("starts the dialog on the current unit", () => {
    const { view, measure, requests } = open();
    view.edit({ type: "setScale", scale: { unit: "ft", perPixel: 2 } });
    measure().onWidthRequested();
    expect(requests[0]?.unit).toBe("ft");
  });

  it("undoes a scale change", () => {
    const { view, measure, requests } = open();
    measure().onWidthRequested();
    requests[0]!.onSubmit({ unit: "mi", perPixel: 1 });
    expect(view.undo()).toBe(true);
    expect(view.mapStore!.map.scale).toBeUndefined();
  });

  it("clears the scale", () => {
    const { view, measure } = open();
    view.edit({ type: "setScale", scale: { unit: "mi", perPixel: 1 } });
    measure().onClearScale();
    expect(view.mapStore!.map.scale).toBeUndefined();
  });

  it("refuses to set or clear the scale while locked, but not to measure", () => {
    const { view, measure, requests, notices } = open();
    view.edit({ type: "setScale", scale: { unit: "mi", perPixel: 1 } });
    view.setLocked(true);
    expect(measure().beginSetScale()).toBe(false);
    expect(notices.at(-1)).toBe(LOCKED_NOTICE);
    measure().onClearScale();
    measure().onWidthRequested();
    expect(requests).toEqual([]);
    expect(view.mapStore!.map.scale).toEqual({ unit: "mi", perPixel: 1 });
    expect(view.mapStore!.map.features.length).toBeGreaterThan(0);
  });

  it("starts calibration from the command: Measure mode first", () => {
    const { view, measureCalls } = open();
    view.startSetScale();
    expect(view.editMode).toBe("measure");
    expect(measureCalls).toContain("calibrate");
  });

  it("the command does nothing while locked", () => {
    const { view, measureCalls, notices } = open();
    view.setLocked(true);
    view.startSetScale();
    expect(view.editMode).toBe("select");
    expect(measureCalls).not.toContain("calibrate");
    expect(notices.at(-1)).toBe(LOCKED_NOTICE);
  });
});

describe("SetScaleModal", () => {
  const dialog = (compute: ScaleRequest["compute"] = () => ({ ok: true, scale: { unit: "mi", perPixel: 0.5 } })) => {
    const submitted: unknown[] = [];
    const modal = new SetScaleModal(new App() as never, {
      mode: "points",
      unit: "mi",
      compute,
      onSubmit: (s) => submitted.push(s),
    }) as unknown as Modal & { submit(): boolean };
    modal.open();
    const inputs = modal.contentEl.findAll((e: MockElement) => e.tag === "input");
    const [distance, unit] = inputs as unknown as { value: string }[];
    return { modal, distance: distance!, unit: unit!, submitted };
  };

  it("submits a valid entry and closes", () => {
    const { modal, distance, unit, submitted } = dialog();
    distance.value = "20";
    unit.value = "km";
    expect(modal.submit()).toBe(true);
    expect(submitted).toEqual([{ unit: "mi", perPixel: 0.5 }]);
    expect(modal.isOpen).toBe(false);
  });

  it("starts with the given unit", () => {
    expect(dialog().unit.value).toBe("mi");
  });

  it("keeps the dialog open for a bad distance", () => {
    const { modal, distance, submitted } = dialog();
    for (const text of ["", "0", "-4", "abc"]) {
      distance.value = text;
      expect(modal.submit()).toBe(false);
    }
    expect(submitted).toEqual([]);
    expect(modal.isOpen).toBe(true);
    expect(BAD_DISTANCE).toMatch(/greater than 0/);
  });

  it("keeps the dialog open when the entry cannot make a scale", () => {
    const { modal, distance, submitted } = dialog(() => ({ ok: false, error: "Enter a unit, such as mi or km." }));
    distance.value = "5";
    expect(modal.submit()).toBe(false);
    expect(submitted).toEqual([]);
    expect(modal.isOpen).toBe(true);
  });

  it("has a Set scale button", () => {
    const { modal } = dialog();
    const buttons = modal.contentEl.findAll((e: MockElement) => e.tag === "button").map((b: MockElement) => b.textContent);
    expect(buttons).toContain(SCALE_BUTTON_TEXT);
    expect(Modal.opened.length).toBeGreaterThan(0);
  });
});
