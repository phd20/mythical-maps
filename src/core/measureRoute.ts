/**
 * The route being measured (design D4 of `add-distance-scale`, spec map-editing
 * "Measure distances"). A route is only view state: it is never saved and is not
 * part of the document. Pure, immutable steps.
 */
import type { LatLng } from "./frame";

export interface Route {
  points: readonly LatLng[];
  /** True once the route was ended (Enter or double-click); the next click starts a new one. */
  finished: boolean;
}

export const EMPTY_ROUTE: Route = { points: [], finished: false };

/** Add a point; after a finished route this starts a new one. */
export function addPoint(route: Route, pos: LatLng): Route {
  return route.finished ? { points: [pos], finished: false } : { points: [...route.points, pos], finished: false };
}

/** Remove the last point and reopen the route. */
export function removeLastPoint(route: Route): Route {
  return { points: route.points.slice(0, -1), finished: false };
}

/** End the route. */
export function finishRoute(route: Route): Route {
  return route.points.length === 0 ? route : { ...route, finished: true };
}

/**
 * End the route after a double-click. The two clicks of a double-click each added
 * a point, so the second one (at the same place) is dropped first.
 */
export function finishAfterDoubleClick(route: Route): Route {
  if (route.finished) return route;
  const last = route.points.at(-1);
  const before = route.points.at(-2);
  const dropped = last && before && last[0] === before[0] && last[1] === before[1] ? route.points.slice(0, -1) : route.points;
  return finishRoute({ points: dropped, finished: false });
}
