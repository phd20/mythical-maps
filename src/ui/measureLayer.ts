/**
 * Measuring on the map (design D4 and D5 of `add-distance-scale`, specs
 * map-editing "Measure distances" and "Set the map scale").
 *
 * The route is drawn in a pane of its own above the features and is never part
 * of the model. A readout under the toolbar shows the last segment and the total
 * (in pixels until the map has a scale) and offers the scale actions. Setting a
 * scale takes two clicks (calibration); the view then asks for the real distance.
 *
 * Built in the parent's own document (pop-out windows) with Obsidian's DOM helpers.
 */
import * as L from "leaflet";
import { formatDistance, routeLength, segmentLengths, type ImageSize } from "../core/measure";
import { addPoint, EMPTY_ROUTE, finishAfterDoubleClick, finishRoute, removeLastPoint, type Route } from "../core/measureRoute";
import type { LatLng, MapScale } from "../core/schema";

export interface MeasureHandlers {
  image(): ImageSize;
  scale(): MapScale | undefined;
  /** The user wants to set the scale. Return false to refuse (the view shows why, e.g. locked). */
  beginSetScale(): boolean;
  /** Two points were picked for calibration. */
  onCalibrated(a: LatLng, b: LatLng): void;
  /** The user prefers to enter the width of the whole map. */
  onWidthRequested(): void;
  onClearScale(): void;
}

export interface MeasureHandle {
  /** Turn measuring on or off. Off clears the route and hides the readout. */
  setActive(active: boolean): void;
  /** A click on the map while measuring. */
  click(pos: LatLng): void;
  /** Start picking two points for a scale (turns measuring on first if the caller did). */
  startCalibration(): boolean;
  /** Re-draw the readout, e.g. after the scale changed. */
  refresh(): void;
  destroy(): void;
}

const HIDDEN = "mythical-map-measure-hidden";
const PANE = "mythicalMeasure";
const ROUTE_STYLE = { color: "#e8590c", weight: 3, opacity: 0.95, interactive: false } as const;
const POINT_STYLE = { color: "#ffffff", weight: 2, fillColor: "#e8590c", fillOpacity: 1, radius: 5, interactive: false } as const;

export const MEASURE_HINT = "Click the map to start measuring.";
export const CALIBRATE_HINT = "Click two points that are a known distance apart.";

export function createMeasureLayer(map: L.Map, parent: HTMLElement, handlers: MeasureHandlers): MeasureHandle {
  const pane = map.createPane(PANE);
  pane.style.zIndex = "650";
  pane.style.pointerEvents = "none";

  let active = false;
  let route: Route = EMPTY_ROUTE;
  /** Points picked so far for a calibration, or null when not calibrating. */
  let calibration: LatLng[] | null = null;
  let drawn: L.Layer[] = [];
  const readout = parent.createDiv({ cls: "mythical-map-measure" });
  readout.addClass(HIDDEN);
  readout.setAttribute("aria-live", "polite");
  const container = map.getContainer();

  const clearDrawing = (): void => {
    for (const layer of drawn) layer.remove();
    drawn = [];
  };

  const draw = (): void => {
    clearDrawing();
    const points = route.points;
    if (points.length === 0) return;
    if (points.length > 1) drawn.push(L.polyline([...points], { ...ROUTE_STYLE, pane: PANE }).addTo(map));
    for (const p of points) drawn.push(L.circleMarker(p as L.LatLngExpression, { ...POINT_STYLE, pane: PANE }).addTo(map));
  };

  const button = (text: string, onClick: () => void): void => {
    const b = readout.createEl("button", { cls: "mythical-map-measure-button", text });
    b.addEventListener("click", onClick);
  };

  const render = (): void => {
    readout.empty();
    const scale = handlers.scale();
    if (calibration) {
      readout.createSpan({ cls: "mythical-map-measure-text", text: CALIBRATE_HINT });
      button("Enter the map's width instead", () => {
        cancelCalibration();
        handlers.onWidthRequested();
      });
      button("Cancel", cancelCalibration);
      return;
    }
    const image = handlers.image();
    const lengths = segmentLengths(route.points, image);
    const last = lengths[lengths.length - 1] ?? 0;
    const summary =
      lengths.length === 0
        ? MEASURE_HINT
        : `Last segment ${formatDistance(last, scale)} · Total ${formatDistance(routeLength(route.points, image), scale)}`;
    readout.createSpan({ cls: "mythical-map-measure-text", text: summary });
    if (scale) {
      button("Change scale…", () => startCalibration());
      button("Clear scale", () => handlers.onClearScale());
    } else {
      readout.createSpan({ cls: "mythical-map-measure-note", text: "No scale set." });
      button("Set scale…", () => startCalibration());
    }
  };

  const update = (next: Route): void => {
    route = next;
    draw();
    render();
  };

  function cancelCalibration(): void {
    calibration = null;
    update(EMPTY_ROUTE);
  }

  function startCalibration(): boolean {
    if (!handlers.beginSetScale()) return false;
    calibration = [];
    update(EMPTY_ROUTE);
    return true;
  }

  const onKey = (event: KeyboardEvent): void => {
    if (!active) return;
    if (event.key === "Escape") {
      if (calibration) cancelCalibration();
      else update(EMPTY_ROUTE);
    } else if (calibration) {
      return;
    } else if (event.key === "Backspace") update(removeLastPoint(route));
    else if (event.key === "Enter") update(finishRoute(route));
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const onDoubleClick = (): void => {
    if (!active || calibration) return;
    update(finishAfterDoubleClick(route));
  };

  container.addEventListener("keydown", onKey);
  map.on("dblclick", onDoubleClick);

  return {
    setActive: (on) => {
      if (on === active) return;
      active = on;
      calibration = null;
      route = EMPTY_ROUTE;
      clearDrawing();
      if (on) {
        map.doubleClickZoom.disable();
        readout.toggleClass(HIDDEN, false);
        render();
      } else {
        map.doubleClickZoom.enable();
        readout.toggleClass(HIDDEN, true);
      }
    },
    click: (pos) => {
      if (!active) return;
      if (calibration) {
        calibration = [...calibration, pos];
        if (calibration.length < 2) {
          update({ points: calibration, finished: false });
          return;
        }
        const [a, b] = calibration as [LatLng, LatLng];
        calibration = null;
        update({ points: [a, b], finished: true });
        handlers.onCalibrated(a, b);
        return;
      }
      update(addPoint(route, pos));
    },
    startCalibration,
    refresh: () => {
      if (active) render();
    },
    destroy: () => {
      container.removeEventListener("keydown", onKey);
      map.off("dblclick", onDoubleClick);
      clearDrawing();
      readout.remove();
    },
  };
}
