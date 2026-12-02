/**
 * Distance measurement and map scale (design D3 of `add-distance-scale`, specs
 * map-editing "Measure distances" and "Set the map scale").
 *
 * The frame is linear, so a distance in map positions times `2^z` (the image's
 * native zoom) is a distance in image pixels. A scale says how much of a unit
 * one image pixel covers. Pure: no Leaflet or Obsidian.
 */
import { zoomFor, type LatLng } from "./frame";
import type { MapScale } from "./schema";

export interface ImageSize {
  width: number;
  height: number;
}

export type ScaleResult = { ok: true; scale: MapScale } | { ok: false; error: string };

/** Length in image pixels of each segment of a route of map positions. */
export function segmentLengths(points: readonly LatLng[], image: ImageSize): number[] {
  const perUnit = 2 ** zoomFor(image.width, image.height);
  const lengths: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const [lat1, lng1] = points[i - 1] as LatLng;
    const [lat2, lng2] = points[i] as LatLng;
    lengths.push(Math.hypot(lat2 - lat1, lng2 - lng1) * perUnit);
  }
  return lengths;
}

/** Total of `segmentLengths`, in image pixels. */
export function routeLength(points: readonly LatLng[], image: ImageSize): number {
  return segmentLengths(points, image).reduce((sum, n) => sum + n, 0);
}

const validUnit = (unit: string): string | null => (unit.trim() === "" ? "Enter a unit, such as mi or km." : null);
const validDistance = (distance: number): string | null =>
  Number.isFinite(distance) && distance > 0 ? null : "Enter a distance greater than 0.";

/** The scale for two map positions that are `distance` `unit`s apart. */
export function scaleFromCalibration(a: LatLng, b: LatLng, image: ImageSize, distance: number, unit: string): ScaleResult {
  const error = validDistance(distance) ?? validUnit(unit);
  if (error) return { ok: false, error };
  const pixels = routeLength([a, b], image);
  if (!(pixels > 0)) return { ok: false, error: "Pick two different points." };
  return { ok: true, scale: { unit: unit.trim(), perPixel: distance / pixels } };
}

/** The scale for an image whose whole width is `distance` `unit`s. */
export function scaleFromWidth(image: ImageSize, distance: number, unit: string): ScaleResult {
  const error = validDistance(distance) ?? validUnit(unit);
  if (error) return { ok: false, error };
  if (!(image.width > 0)) return { ok: false, error: "The map image has no width." };
  return { ok: true, scale: { unit: unit.trim(), perPixel: distance / image.width } };
}

/** A positive number from user text (`"12.5"`, `"1,200"`), or null. */
export function parseDistance(text: string): number | null {
  const cleaned = text.trim().replace(/,/g, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value > 0 && Number.isFinite(value) ? value : null;
}

/** `pixels` as a length: in the scale's unit with three significant digits, or in pixels without a scale. */
export function formatDistance(pixels: number, scale: MapScale | undefined): string {
  if (!scale) return `${Math.round(pixels)} px`;
  const value = pixels * scale.perPixel;
  const text = value >= 100 ? String(Math.round(value)) : String(Number(value.toPrecision(3)));
  return `${text} ${scale.unit}`;
}

/** Units offered when setting a scale; any text is also accepted. */
export const COMMON_UNITS = ["ft", "yd", "mi", "m", "km"] as const;
