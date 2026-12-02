import { describe, expect, it } from "vitest";
import { addPoint, EMPTY_ROUTE, finishAfterDoubleClick, finishRoute, removeLastPoint } from "./measureRoute";

const a: [number, number] = [-1, 1];
const b: [number, number] = [-2, 3];
const c: [number, number] = [-4, 5];

describe("route", () => {
  it("collects points in order", () => {
    const route = addPoint(addPoint(EMPTY_ROUTE, a), b);
    expect(route).toEqual({ points: [a, b], finished: false });
    expect(EMPTY_ROUTE.points).toEqual([]);
  });

  it("removes the last point and reopens the route", () => {
    const done = finishRoute(addPoint(addPoint(EMPTY_ROUTE, a), b));
    expect(removeLastPoint(done)).toEqual({ points: [a], finished: false });
    expect(removeLastPoint(EMPTY_ROUTE)).toEqual(EMPTY_ROUTE);
  });

  it("starts a new route with the click after a finished one", () => {
    const done = finishRoute(addPoint(addPoint(EMPTY_ROUTE, a), b));
    expect(done.finished).toBe(true);
    expect(addPoint(done, c)).toEqual({ points: [c], finished: false });
  });

  it("does not finish an empty route", () => {
    expect(finishRoute(EMPTY_ROUTE)).toBe(EMPTY_ROUTE);
  });

  it("drops the repeated point of a double-click and finishes", () => {
    const route = addPoint(addPoint(addPoint(EMPTY_ROUTE, a), b), b);
    expect(finishAfterDoubleClick(route)).toEqual({ points: [a, b], finished: true });
  });

  it("keeps a last point that differs from the one before", () => {
    const route = addPoint(addPoint(EMPTY_ROUTE, a), b);
    expect(finishAfterDoubleClick(route)).toEqual({ points: [a, b], finished: true });
  });

  it("leaves a finished route alone", () => {
    const done = finishRoute(addPoint(EMPTY_ROUTE, a));
    expect(finishAfterDoubleClick(done)).toBe(done);
  });
});
