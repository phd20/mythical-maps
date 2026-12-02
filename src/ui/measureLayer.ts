/**
 * Measuring on the map (design D4 and D5 of `add-distance-scale`, specs
 * map-editing "Measure distances" and "Set the map scale").
 *
 * The route is drawn in a pane of its own above the features and is never part
 * of the model. A readout under the toolbar shows the last segment and the total
 * and offers the scale actions. Without a scale there is nothing to measure, so
 * choosing Measure goes straight to setting one: two clicks (calibration), then the
 * view asks for the real distance. The scale actions are disabled while locked.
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
  /** True while the view is locked: the scale cannot be changed. */
  locked(): boolean;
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
  /** Re-draw the readout, e.g. after the scale or the lock changed. */
  refresh(): void;
  destroy(): void;
}

const HIDDEN = "mythical-map-measure-hidden";
const PANE = "mythicalMeasure";
const ROUTE_STYLE = { color: "#e8590c", weight: 3, opacity: 0.95, interactive: false } as const;
const POINT_STYLE = { color: "#ffffff", weight: 2, fillColor: "#e8590c", fillOpacity: 1, radius: 5, interactive: false } as const;

export const MEASURE_HINT = "Click the map to start measuring.";
export const NO_SCALE_HINT = "Set a scale to measure distances.";
export const LOCKED_HINT = "Unlock the map to change the scale.";
export const CALIBRATE_HINT = "Click two points that are a known distance apart.";

export function createMeasureLayer(map: L.Map, parent: HTMLElement, handlers: MeasureHandlers): MeasureHandle {
  const pane = map.createPane(PANE);
  pane.style.zIndex = "650";
  pane.style.pointerEvents = "none";

  let active = false;
  let route: Route = EMPTY_ROUTE;
  /** Points picked so far for a calibration, or null when not calibrating. */
  let calibration: LatLng[] | null = null;
  /** True while the route on show is only the two calibration points. */
  let fromCalibration = false;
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

  /** A readout button; `needsUnlock` ones are disabled, with the reason as hover text, while locked. */
  const button = (text: string, onClick: () => void, needsUnlock = false): void => {
    const b = readout.createEl("button", { cls: "mythical-map-measure-button", text });
    if (needsUnlock && handlers.locked()) {
      b.setAttribute("disabled", "");
      b.setAttribute("aria-disabled", "true");
      b.setAttribute("title", LOCKED_HINT);
      return;
    }
    b.addEventListener("click", onClick);
  };

  const render = (): void => {
    readout.empty();
    const scale = handlers.scale();
    if (calibration) {
      readout.createSpan({ cls: "mythical-map-measure-text", text: CALIBRATE_HINT });
      button(
        "Enter the map's width instead",
        () => {
          cancelCalibration();
          handlers.onWidthRequested();
        },
        true,
      );
      button("Cancel", cancelCalibration);
      return;
    }
    if (!scale) {
      readout.createSpan({ cls: "mythical-map-measure-text", text: handlers.locked() ? `${NO_SCALE_HINT} ${LOCKED_HINT}` : NO_SCALE_HINT });
      button("Set scale…", () => startCalibration(), true);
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
    button("Change scale…", () => startCalibration(), true);
    button("Clear scale", () => handlers.onClearScale(), true);
  };

  const update = (next: Route): void => {
    route = next;
    draw();
    render();
  };

  function cancelCalibration(): void {
    calibration = null;
    fromCalibration = false;
    update(EMPTY_ROUTE);
  }

  function startCalibration(): boolean {
    if (!handlers.beginSetScale()) return false;
    fromCalibration = false;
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
      fromCalibration = false;
      if (on) {
        map.doubleClickZoom.disable();
        readout.toggleClass(HIDDEN, false);
        render();
        // Nothing to measure without a scale, so go straight to setting one.
        if (!handlers.scale() && !handlers.locked()) startCalibration();
      } else {
        map.doubleClickZoom.enable();
        readout.toggleClass(HIDDEN, true);
      }
    },
    click: (pos) => {
      if (!active) return;
      // Without a scale the only thing a click can do is pick calibration points.
      if (!calibration && !handlers.scale()) return;
      if (calibration) {
        calibration = [...calibration, pos];
        if (calibration.length < 2) {
          update({ points: calibration, finished: false });
          return;
        }
        const [a, b] = calibration as [LatLng, LatLng];
        calibration = null;
        fromCalibration = true;
        update({ points: [a, b], finished: true });
        handlers.onCalibrated(a, b);
        return;
      }
      update(addPoint(route, pos));
    },
    startCalibration,
    refresh: () => {
      if (!active) return;
      // Locking mid-way ends a calibration; the two points only stay on show while the dialog is open.
      if (calibration && handlers.locked()) calibration = null;
      if (fromCalibration && !calibration) {
        fromCalibration = false;
        route = EMPTY_ROUTE;
        draw();
      }
      render();
    },
    destroy: () => {
      container.removeEventListener("keydown", onKey);
      map.off("dblclick", onDoubleClick);
      clearDrawing();
      readout.remove();
    },
  };
}
