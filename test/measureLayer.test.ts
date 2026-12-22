import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { circleMarkers, featureLayers, MockMap, map as createMap } from "./mocks/leaflet";
import { MockElement } from "./mocks/obsidian";
import { CALIBRATE_HINT, createMeasureLayer, LOCKED_HINT, MEASURE_HINT, NO_SCALE_HINT, type MeasureHandlers } from "../src/ui/measureLayer";
import { pixelToPos, zoomFor } from "../src/core/frame";
import type { LatLng, MapScale } from "../src/core/schema";

const image = { width: 8192, height: 6144 };
const SCALE = { unit: "mi", perPixel: 0.05 };
const at = (x: number, y: number): LatLng => pixelToPos(x, y, zoomFor(image.width, image.height));

interface Container {
  handlers: Record<string, (e: unknown) => void>;
  addEventListener(type: string, fn: (e: unknown) => void): void;
  removeEventListener(type: string, fn: unknown): void;
}

function setup(scale?: MapScale) {
  const container: Container = {
    handlers: {},
    addEventListener(type, fn) {
      this.handlers[type] = fn;
    },
    removeEventListener(type) {
      delete this.handlers[type];
    },
  };
  const map = createMap(container) as MockMap;
  const parent = new MockElement();
  const calls: string[] = [];
  const calibrated: [LatLng, LatLng][] = [];
  const state = { scale, allow: true, locked: false };
  const handlers: MeasureHandlers = {
    image: () => image,
    scale: () => state.scale,
    locked: () => state.locked,
    beginSetScale: () => state.allow && !state.locked,
    onCalibrated: (a, b) => calibrated.push([a, b]),
    onWidthRequested: () => calls.push("width"),
    onClearScale: () => calls.push("clear"),
  };
  const layer = createMeasureLayer(map as never, parent as never, handlers);
  const readout = parent.findAll((e) => e.hasClass("mythical-map-measure"))[0]!;
  const text = () => readout.textContent;
  const buttons = () => readout.findAll((e) => e.tag === "button");
  const press = (key: string) => {
    let prevented = false;
    container.handlers.keydown?.({ key, preventDefault: () => (prevented = true), stopPropagation: () => undefined });
    return prevented;
  };
  return { layer, map, container, readout, text, buttons, press, calls, calibrated, state };
}

beforeEach(() => {
  circleMarkers.length = 0;
  featureLayers.length = 0;
});

describe("measure layer", () => {
  it("is hidden and ignores clicks until active", () => {
    const { layer, readout, map } = setup(SCALE);
    expect(readout.hasClass("mythical-map-measure-hidden")).toBe(true);
    layer.click(at(0, 0));
    expect(circleMarkers).toHaveLength(0);
    layer.setActive(true);
    expect(readout.hasClass("mythical-map-measure-hidden")).toBe(false);
    expect(map.doubleClickZoom.enabled).toBe(false);
    layer.setActive(false);
    expect(readout.hasClass("mythical-map-measure-hidden")).toBe(true);
    expect(map.doubleClickZoom.enabled).toBe(true);
  });

  it("draws the route in its own pane above the features", () => {
    const { map } = setup();
    expect(map.panes.mythicalMeasure).toBeDefined();
    // Leaflet names the element `leaflet-<name>-pane`; styles.css puts it above the features and lets clicks through.
    const css = readFileSync("styles.css", "utf8");
    expect(css).toMatch(/\.leaflet-mythicalMeasure-pane \{\s*z-index: 650;\s*pointer-events: none;/);
  });

  it("shows the last segment and the total in the map's unit", () => {
    const { layer, text } = setup({ unit: "mi", perPixel: 0.05 });
    layer.setActive(true);
    expect(text()).toContain(MEASURE_HINT);
    layer.click(at(0, 0));
    expect(text()).toContain(MEASURE_HINT);
    layer.click(at(200, 0));
    expect(text()).toContain("Last segment 10 mi · Total 10 mi");
    layer.click(at(200, 400));
    expect(text()).toContain("Last segment 20 mi · Total 30 mi");
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(3);
    expect(featureLayers.at(-1)?.latlngs).toHaveLength(3);
  });

  it("goes straight to setting a scale when there is none", () => {
    const { layer, text, buttons, readout } = setup();
    layer.setActive(true);
    expect(readout.hasClass("mythical-map-measure-hidden")).toBe(false);
    expect(text()).toContain(CALIBRATE_HINT);
    expect(buttons().map((b) => b.textContent)).toEqual(["Enter the map's width instead", "Cancel"]);
  });

  it("does not measure without a scale", () => {
    const { layer, text, buttons } = setup();
    layer.setActive(true);
    buttons().find((b) => b.textContent === "Cancel")?.click();
    expect(text()).toContain(NO_SCALE_HINT);
    expect(buttons().map((b) => b.textContent)).toEqual(["Set scale…"]);
    layer.click(at(0, 0));
    layer.click(at(300, 400));
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(0);
    expect(text()).toContain(NO_SCALE_HINT);
  });

  it("only offers the scale buttons, disabled with a reason, on a locked map", () => {
    const { layer, text, buttons, state, calibrated } = setup();
    state.locked = true;
    layer.setActive(true);
    expect(text()).toContain(NO_SCALE_HINT);
    expect(text()).toContain(LOCKED_HINT);
    const [set] = buttons();
    expect(set?.attributes.disabled).toBe("");
    expect(set?.attributes.title).toBe(LOCKED_HINT);
    set?.click();
    expect(text()).not.toContain(CALIBRATE_HINT);
    expect(calibrated).toEqual([]);
  });

  it("disables Change and Clear scale while locked, and keeps measuring", () => {
    const { layer, text, buttons, state, calls } = setup(SCALE);
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.click(at(200, 0));
    state.locked = true;
    layer.refresh();
    expect(buttons().map((b) => b.attributes.disabled)).toEqual(["", ""]);
    buttons()[1]?.click();
    expect(calls).toEqual([]);
    layer.click(at(200, 400));
    expect(text()).toContain("Total 30 mi");
    state.locked = false;
    layer.refresh();
    expect(buttons().map((b) => b.attributes.disabled)).toEqual([undefined, undefined]);
  });

  it("ends a calibration when the map is locked", () => {
    const { layer, text, state } = setup();
    layer.setActive(true);
    state.locked = true;
    layer.refresh();
    expect(text()).not.toContain(CALIBRATE_HINT);
    expect(text()).toContain(LOCKED_HINT);
  });

  it("offers to change or clear an existing scale", () => {
    const { layer, buttons, calls } = setup({ unit: "km", perPixel: 1 });
    layer.setActive(true);
    expect(buttons().map((b) => b.textContent)).toEqual(["Change scale…", "Clear scale"]);
    buttons()[1]?.click();
    expect(calls).toEqual(["clear"]);
  });

  it("removes the last point with Backspace, ends with Enter and clears with Escape", () => {
    const { layer, text, press } = setup({ unit: "mi", perPixel: 0.05 });
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.click(at(200, 0));
    layer.click(at(200, 400));
    expect(press("Backspace")).toBe(true);
    expect(text()).toContain("Total 10 mi");
    expect(press("Enter")).toBe(true);
    layer.click(at(10, 10));
    expect(text()).toContain(MEASURE_HINT);
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(1);
    expect(press("Escape")).toBe(true);
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(0);
    expect(press("a")).toBe(false);
  });

  it("ignores keys while inactive", () => {
    const { press } = setup();
    expect(press("Escape")).toBe(false);
  });

  it("ends the route on a double-click without counting its repeated point", () => {
    const { layer, map, text } = setup({ unit: "mi", perPixel: 0.05 });
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.click(at(200, 0));
    layer.click(at(200, 0));
    map.fire("dblclick");
    expect(text()).toContain("Last segment 10 mi · Total 10 mi");
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(2);
    layer.click(at(5, 5));
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(1);
  });

  it("clears the route on leaving the mode", () => {
    const { layer, text } = setup(SCALE);
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.click(at(10, 0));
    layer.setActive(false);
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(0);
    layer.setActive(true);
    expect(text()).toContain(MEASURE_HINT);
  });

  it("redraws the readout when the scale changes", () => {
    const { layer, text, state } = setup(SCALE);
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.click(at(200, 0));
    state.scale = { unit: "mi", perPixel: 0.1 };
    layer.refresh();
    expect(text()).toContain("Total 20 mi");
  });
});

describe("calibration", () => {
  it("takes two clicks, then reports the points and drops them once the dialog closes", () => {
    const { layer, text, calibrated } = setup();
    layer.setActive(true);
    expect(text()).toContain(CALIBRATE_HINT);
    layer.click(at(0, 0));
    expect(calibrated).toEqual([]);
    expect(text()).toContain(CALIBRATE_HINT);
    layer.click(at(300, 400));
    expect(calibrated).toEqual([[at(0, 0), at(300, 400)]]);
    expect(text()).not.toContain(CALIBRATE_HINT);
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(2);
    layer.refresh();
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(0);
    expect(text()).toContain(NO_SCALE_HINT);
  });

  it("is refused when setting the scale is not allowed", () => {
    const { layer, text, state } = setup(SCALE);
    layer.setActive(true);
    state.allow = false;
    expect(layer.startCalibration()).toBe(false);
    expect(text()).toContain(MEASURE_HINT);
  });

  it("can be cancelled with the button or Escape", () => {
    const { layer, text, buttons, press, calibrated } = setup(SCALE);
    layer.setActive(true);
    layer.startCalibration();
    layer.click(at(0, 0));
    buttons().find((b) => b.textContent === "Cancel")?.click();
    expect(text()).toContain(MEASURE_HINT);
    layer.startCalibration();
    press("Escape");
    expect(text()).toContain(MEASURE_HINT);
    layer.click(at(1, 1));
    layer.click(at(2, 2));
    expect(calibrated).toEqual([]);
  });

  it("offers the map width instead", () => {
    const { layer, buttons, calls, text } = setup(SCALE);
    layer.setActive(true);
    layer.startCalibration();
    buttons().find((b) => b.textContent === "Enter the map's width instead")?.click();
    expect(calls).toEqual(["width"]);
    expect(text()).toContain(MEASURE_HINT);
  });
});

describe("destroy", () => {
  it("removes the readout, the drawing and the listeners", () => {
    const { layer, container, map } = setup();
    layer.setActive(true);
    layer.click(at(0, 0));
    layer.destroy();
    expect(circleMarkers.filter((m) => m.map)).toHaveLength(0);
    expect(container.handlers.keydown).toBeUndefined();
    expect(map.listeners.dblclick).toEqual([]);
  });
});
