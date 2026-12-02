import { describe, expect, it } from "vitest";
import { formatDistance, parseDistance, routeLength, scaleFromCalibration, scaleFromWidth, segmentLengths } from "./measure";
import { pixelToPos, zoomFor } from "./frame";

// 8192 × 6144: native zoom 5.
const image = { width: 8192, height: 6144 };
const at = (x: number, y: number) => pixelToPos(x, y, zoomFor(image.width, image.height));

describe("segmentLengths and routeLength", () => {
  it("measure in image pixels whatever the native zoom", () => {
    expect(segmentLengths([at(0, 0), at(300, 400)], image)[0]).toBeCloseTo(500, 9);
    const small = { width: 200, height: 100 };
    const z = zoomFor(small.width, small.height);
    expect(routeLength([pixelToPos(0, 0, z), pixelToPos(30, 40, z)], small)).toBeCloseTo(50, 9);
  });

  it("sums the segments of a route", () => {
    const route = [at(0, 0), at(300, 400), at(300, 1000)];
    expect(segmentLengths(route, image)).toHaveLength(2);
    expect(routeLength(route, image)).toBeCloseTo(1100, 9);
  });

  it("is zero for fewer than two points", () => {
    expect(routeLength([], image)).toBe(0);
    expect(routeLength([at(5, 5)], image)).toBe(0);
  });
});

describe("scaleFromCalibration", () => {
  it("divides the real distance by the pixels between the points", () => {
    const result = scaleFromCalibration(at(0, 0), at(300, 400), image, 20, " mi ");
    expect(result).toEqual({ ok: true, scale: { unit: "mi", perPixel: 0.04 } });
  });

  it("rejects a bad distance, an empty unit and identical points", () => {
    for (const d of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(scaleFromCalibration(at(0, 0), at(10, 0), image, d, "mi").ok).toBe(false);
    }
    expect(scaleFromCalibration(at(0, 0), at(10, 0), image, 5, "  ").ok).toBe(false);
    const same = scaleFromCalibration(at(7, 7), at(7, 7), image, 5, "mi");
    expect(same).toEqual({ ok: false, error: "Pick two different points." });
  });
});

describe("scaleFromWidth", () => {
  it("spreads the distance over the image width", () => {
    expect(scaleFromWidth({ width: 8000, height: 10 }, 400, "km")).toEqual({ ok: true, scale: { unit: "km", perPixel: 0.05 } });
  });

  it("rejects a bad distance or unit", () => {
    expect(scaleFromWidth(image, 0, "km").ok).toBe(false);
    expect(scaleFromWidth(image, 5, "").ok).toBe(false);
  });
});

describe("parseDistance", () => {
  it("reads positive numbers", () => {
    expect(parseDistance("12.5")).toBe(12.5);
    expect(parseDistance(" 1,200 ")).toBe(1200);
    expect(parseDistance(".5")).toBe(0.5);
  });

  it("rejects everything else", () => {
    for (const text of ["", "0", "-3", "abc", "1e3", "1 2", "Infinity"]) expect(parseDistance(text)).toBeNull();
  });
});

describe("formatDistance", () => {
  const scale = { unit: "mi", perPixel: 0.05 };

  it("uses the unit with three significant digits", () => {
    expect(formatDistance(200, scale)).toBe("10 mi");
    expect(formatDistance(248, scale)).toBe("12.4 mi");
    expect(formatDistance(3, scale)).toBe("0.15 mi");
    expect(formatDistance(1234 / 0.05, scale)).toBe("1234 mi");
  });

  it("falls back to pixels without a scale", () => {
    expect(formatDistance(499.6, undefined)).toBe("500 px");
  });
});
