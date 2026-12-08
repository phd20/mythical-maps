import { describe, expect, it } from "vitest";
import {
  keepScreenPixels,
  placeExactly,
  toScreenPixel,
  useSubpixelView,
  type PlacedOverlay,
  type PointLike,
  type ScreenPixelMarker,
  type SubpixelMap,
} from "../src/ui/subpixel";

class P implements PointLike {
  constructor(
    public x: number,
    public y: number,
  ) {}
  _add(p: PointLike): P {
    return new P(this.x + p.x, this.y + p.y);
  }
  _subtract(p: PointLike): P {
    return new P(this.x - p.x, this.y - p.y);
  }
  _divideBy(n: number): P {
    return new P(this.x / n, this.y / n);
  }
  _round(): P {
    return new P(Math.round(this.x), Math.round(this.y));
  }
}

type C = { lat: number; lng: number };
/** `CRS.Simple`: one map unit is 2^zoom pixels, latitude pointing up. */
const project = (c: C, zoom: number): P => new P(c.lng * 2 ** zoom, -c.lat * 2 ** zoom);

/** A map at `zoom`, centred on `centre`, with the patches installed. */
function viewAt(zoom: number, centre: C, size = new P(1200, 800), ratio = 1): SubpixelMap<C> {
  let origin = new P(0, 0);
  const map: SubpixelMap<C> = {
    getSize: () => size,
    project: (c, z) => project(c, z ?? zoom),
    getPixelOrigin: () => origin,
    _getMapPanePos: () => new P(0, 0),
  };
  useSubpixelView(map, () => ratio);
  origin = map._getNewPixelOrigin!(centre, zoom) as P;
  return map;
}

describe("useSubpixelView: pixel origin", () => {
  it("keeps the fractional part that Leaflet rounds away", () => {
    const map: SubpixelMap<C> = {
      getSize: () => new P(1201, 800),
      project: (c, zoom) => project(c, zoom ?? 3.3),
      getPixelOrigin: () => new P(0, 0),
      _getMapPanePos: () => new P(2, -1),
    };
    useSubpixelView(map, () => 1);
    const origin = map._getNewPixelOrigin!({ lat: -10.1, lng: 20.37 }, 3.3);
    const p = project({ lat: -10.1, lng: 20.37 }, 3.3);
    expect(origin.x).toBeCloseTo(p.x - 600.5 + 2, 9);
    expect(origin.y).toBeCloseTo(p.y - 400 - 1, 9);
    expect(Number.isInteger(origin.x)).toBe(false);
  });

  it("defaults the zoom as Leaflet's project does", () => {
    const map: SubpixelMap<C> = {
      getSize: () => new P(100, 100),
      project: (c, zoom) => project(c, zoom ?? 1.5),
      getPixelOrigin: () => new P(0, 0),
      _getMapPanePos: () => new P(0, 0),
    };
    useSubpixelView(map, () => 1);
    expect(map._getNewPixelOrigin!({ lat: 0, lng: 1 })).toEqual(new P(2 ** 1.5 - 50, -50));
  });
});

describe("useSubpixelView: layer points", () => {
  it("rounds once, after the origin is subtracted", () => {
    // Zoom 2, centre lng -0.1: the exact origin x is -0.4 - 600 = -600.4.
    const map = viewAt(2, { lat: 0, lng: -0.1 });
    // Projected x is 2.4. Exact: 2.4 + 600.4 = 602.8 → 603. Leaflet: round(2.4) + 600 = 602.
    expect(map.latLngToLayerPoint!({ lat: 0, lng: 0.6 }).x).toBe(603);
  });

  it("rounds to a whole screen pixel on a high-density screen", () => {
    const map = viewAt(2, { lat: 0, lng: -0.1 }, new P(1200, 800), 2);
    // Exact x: 2.4 + 600.4 = 602.8 → 603, and 1 + 600.4 = 601.4 → 601.5 (half pixels at ratio 2).
    expect(map.latLngToLayerPoint!({ lat: 0, lng: 0.6 }).x).toBe(603);
    expect(map.latLngToLayerPoint!({ lat: 0, lng: 0.25 }).x).toBe(601.5);
  });

  it("moves a pin near the pointer in one direction only while the zoom eases out", () => {
    // The smooth wheel zoom picks the centre so the anchor stays at the pointer.
    const half = new P(600, 400);
    const pointer = new P(900, 300);
    const anchor: C = { lat: -1.3, lng: 1.7 };
    const pin: C = { lat: -1.31, lng: 1.685 };
    let zoom = 8;
    let prev: P | null = null;
    let step = 0;
    for (let frame = 0; frame < 60; frame++) {
      zoom += (8.6 - zoom) * (1 - Math.exp(-16 / 100));
      const c = project(anchor, zoom)._subtract(pointer._subtract(half));
      const map = viewAt(zoom, { lat: -c.y / 2 ** zoom, lng: c.x / 2 ** zoom });
      const at = map.latLngToLayerPoint!(pin) as P;
      // Within half a pixel of the exact position, so never off by a whole pixel.
      const exact = map.project(pin)._subtract(map.getPixelOrigin());
      expect(Math.abs(at.x - exact.x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(at.y - exact.y)).toBeLessThanOrEqual(0.5);
      if (prev) {
        const dx = at.x - prev.x;
        if (dx !== 0) {
          // The pin is left of the anchor, so zooming in moves it left; never back.
          expect(Math.sign(dx)).toBe(-1);
          step++;
        }
      }
      prev = at;
    }
    expect(step).toBeGreaterThan(0);
  });
});

describe("toScreenPixel", () => {
  it("rounds to multiples of 1 / ratio", () => {
    expect(toScreenPixel(10.3, 1)).toBe(10);
    expect(toScreenPixel(10.3, 2)).toBe(10.5);
    expect(toScreenPixel(10.2, 2)).toBe(10);
    expect(toScreenPixel(10.5, 1.5)).toBeCloseTo(10 + 2 / 3, 9);
  });

  it("treats a missing or odd ratio as 1", () => {
    expect(toScreenPixel(10.3, 0)).toBe(10);
    expect(toScreenPixel(10.3, NaN)).toBe(10);
  });
});

describe("keepScreenPixels", () => {
  it("places the marker at the layer point without rounding it again", () => {
    const placed: PointLike[] = [];
    const marker: ScreenPixelMarker<C> = {
      _icon: {},
      _map: { latLngToLayerPoint: () => new P(10.5, 3.5) },
      _latlng: { lat: 0, lng: 0 },
      _setPos: (p) => placed.push(p),
      update: () => "leaflet",
    };
    expect(keepScreenPixels(marker).update()).toBe(marker);
    expect(placed).toEqual([new P(10.5, 3.5)]);
  });

  it("does nothing before the marker has an icon on a map", () => {
    const placed: PointLike[] = [];
    const marker: ScreenPixelMarker<C> = { _map: null, _setPos: (p) => placed.push(p), update: () => "leaflet" };
    keepScreenPixels(marker).update();
    expect(placed).toEqual([]);
  });
});

describe("placeExactly", () => {
  const nwC: C = { lat: 0, lng: 0 };
  const seC: C = { lat: -3, lng: 4 };
  const makeOverlay = (zoom: number, origin: P) => {
    const image = { style: { width: "", height: "" } };
    const overlay: PlacedOverlay<C> = {
      _map: { project: (c) => project(c, zoom), getPixelOrigin: () => origin },
      _bounds: { getNorthWest: () => nwC, getSouthEast: () => seC },
      _image: image,
    };
    return { overlay, image };
  };

  it("positions and sizes the image without rounding", () => {
    const { overlay, image } = makeOverlay(2.3, new P(-0.25, 0.5));
    const positions: PointLike[] = [];
    placeExactly(overlay, (_el, p) => positions.push(p));
    overlay._reset!();
    const s = 2 ** 2.3;
    expect(positions).toHaveLength(1);
    expect(positions[0]!.x).toBeCloseTo(0.25, 9);
    expect(positions[0]!.y).toBeCloseTo(-0.5, 9);
    expect(parseFloat(image.style.width)).toBeCloseTo(4 * s, 9);
    expect(parseFloat(image.style.height)).toBeCloseTo(3 * s, 9);
  });

  it("does nothing before the overlay is on a map", () => {
    const { overlay, image } = makeOverlay(1, new P(0, 0));
    overlay._map = null;
    const positions: PointLike[] = [];
    placeExactly(overlay, (_el, p) => positions.push(p))._reset!();
    expect(positions).toEqual([]);
    expect(image.style.width).toBe("");
  });

  it("keeps the anchor under the pointer still while the zoom eases out", () => {
    // The smooth wheel zoom picks the centre so the anchor stays at the pointer.
    const half = new P(600, 400);
    const pointer = new P(900, 300);
    const anchor: C = { lat: -1.3, lng: 1.7 };
    let zoom = 8;
    for (let frame = 0; frame < 40; frame++) {
      zoom += (8.6 - zoom) * (1 - Math.exp(-16 / 100));
      const centre = project(anchor, zoom)._subtract(pointer._subtract(half));
      const origin = viewAt(zoom, { lat: -centre.y / 2 ** zoom, lng: centre.x / 2 ** zoom }).getPixelOrigin() as P;
      const { overlay, image } = makeOverlay(zoom, origin);
      let left = new P(0, 0);
      placeExactly(overlay, (_el, p) => (left = p as P))._reset!();
      // Screen x of the anchor's image pixel: left edge + its share of the width.
      const x = left.x + (anchor.lng / seC.lng) * parseFloat(image.style.width);
      expect(x).toBeCloseTo(pointer.x, 6);
    }
  });
});
