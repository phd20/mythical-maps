/**
 * Steady placement of the map image and features during a continuous zoom.
 *
 * The smooth wheel zoom (`smoothWheelZoom.ts`) calls `setView` on every frame
 * and keeps the map position under the pointer still. Leaflet rounds twice:
 * - the pixel origin of the view (`_getNewPixelOrigin`), and
 * - the projected point, before it subtracts that origin (`latLngToLayerPoint`).
 * Near the pointer, both values change by many pixels per frame but their
 * difference almost does not, so the rounding error takes a new value on each
 * frame. Pins, shapes and the image then jump back and forth by up to 1 px.
 * When the zoom slows near its end, those jumps are larger than the real
 * motion, so the map shakes.
 *
 * The fix:
 * - The pixel origin is exact.
 * - `latLngToLayerPoint` rounds once, after it subtracts the origin, and to a
 *   whole screen pixel (1 / devicePixelRatio), not a whole CSS pixel. A pin
 *   therefore moves in the smallest steps the screen can show, in one direction
 *   only, and its icon and label stay sharp.
 * - Pins and labels keep that position (`keepScreenPixels`); Leaflet's
 *   `Marker.update` would round it again to a whole CSS pixel.
 * - The image overlay is placed and sized exactly (`placeExactly`).
 *
 * These patches use private Leaflet API (pinned at 1.9.4).
 */

/** The parts of `L.Point` used here. */
export interface PointLike {
  x: number;
  y: number;
  _add(p: PointLike): PointLike;
  _subtract(p: PointLike): PointLike;
  _divideBy(n: number): PointLike;
  _round(): PointLike;
}

/** The parts of `L.Map` that the view patch uses; `C` is Leaflet's `LatLng`. */
export interface SubpixelMap<C> {
  getSize(): PointLike;
  project(latlng: C, zoom?: number): PointLike;
  getPixelOrigin(): PointLike;
  _getMapPanePos(): PointLike;
  _getNewPixelOrigin?(center: C, zoom?: number): PointLike;
  latLngToLayerPoint?(latlng: C): PointLike;
}

/** Round `v` to a whole screen pixel: a multiple of `1 / ratio` CSS pixels. */
export function toScreenPixel(v: number, ratio: number): number {
  const r = ratio > 0 && Number.isFinite(ratio) ? ratio : 1;
  return Math.round(v * r) / r;
}

/**
 * Make the pixel origin exact, and round a layer point once, after the origin
 * is subtracted, to a whole screen pixel. `ratio` reads the devicePixelRatio of
 * the map's own window (pop-outs), so it follows a move to another screen.
 * Leaflet's `latLngToLayerPoint` also accepts `[lat, lng]` arrays, which
 * `project` converts itself.
 */
export function useSubpixelView<C>(map: SubpixelMap<C>, ratio: () => number): void {
  map._getNewPixelOrigin = function (this: SubpixelMap<C>, center: C, zoom?: number): PointLike {
    const viewHalf = this.getSize()._divideBy(2);
    return this.project(center, zoom)._subtract(viewHalf)._add(this._getMapPanePos());
  };
  map.latLngToLayerPoint = function (this: SubpixelMap<C>, latlng: C): PointLike {
    const p = this.project(latlng)._subtract(this.getPixelOrigin());
    const r = ratio();
    p.x = toScreenPixel(p.x, r);
    p.y = toScreenPixel(p.y, r);
    return p;
  };
}

/** The parts of `L.Marker` that `keepScreenPixels` uses. */
export interface ScreenPixelMarker<C> {
  _icon?: unknown;
  _map?: { latLngToLayerPoint(latlng: C): PointLike } | null;
  _latlng?: C;
  _setPos?(pos: PointLike): void;
  update(): unknown;
}

/**
 * Place `marker` at the layer point as given, without Leaflet's extra
 * `.round()` in `Marker.update`. Leaflet's zoom animation still rounds.
 */
export function keepScreenPixels<C, M extends ScreenPixelMarker<C>>(marker: M): M {
  marker.update = function (this: ScreenPixelMarker<C>): ScreenPixelMarker<C> {
    if (this._icon && this._map && this._latlng !== undefined) this._setPos?.(this._map.latLngToLayerPoint(this._latlng));
    return this;
  };
  return marker;
}

/** The parts of `L.LatLngBounds` used here. */
interface BoundsLike<C> {
  getNorthWest(): C;
  getSouthEast(): C;
}

/** The parts of `L.ImageOverlay` that the placement patch uses. */
export interface PlacedOverlay<C> {
  _map?: { project(latlng: C): PointLike; getPixelOrigin(): PointLike } | null;
  _bounds?: BoundsLike<C>;
  _image?: { style: { width: string; height: string } } | null;
  _reset?(): void;
}

/** Sets an element's layer position, as `L.DomUtil.setPosition` does. */
export type SetPosition = (el: never, point: PointLike) => void;

/**
 * Place `overlay` at its exact layer position and size. Must be called before
 * the overlay is added to the map, because Leaflet binds `_reset` then.
 */
export function placeExactly<C, O extends PlacedOverlay<C>>(overlay: O, setPosition: SetPosition): O {
  overlay._reset = function (this: PlacedOverlay<C>): void {
    const map = this._map;
    const image = this._image;
    const bounds = this._bounds;
    if (!map || !image || !bounds) return;
    const origin = map.getPixelOrigin();
    const nw = map.project(bounds.getNorthWest())._subtract(origin);
    const se = map.project(bounds.getSouthEast())._subtract(origin);
    setPosition(image as never, nw);
    image.style.width = `${se.x - nw.x}px`;
    image.style.height = `${se.y - nw.y}px`;
  };
  return overlay;
}
