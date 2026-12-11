import { describe, expect, test } from "vitest";
import { faceFrame, facePoint, facingTone, faceToneOf, LIGHT } from "../src/geometry/index.js";

describe("facingTone", () => {
  test("a zero or non-finite normal falls back to shade", () => {
    expect(facingTone({ x: 0, y: 0, z: 0 })).toBe("shade");
    expect(facingTone({ x: Number.NaN, y: 0, z: 1 })).toBe("shade");
    expect(facingTone({ x: 0, y: Number.POSITIVE_INFINITY, z: 0 })).toBe("shade");
  });

  test("maps normals to the four tones", () => {
    expect(facingTone({ x: 0, y: 0, z: 1 })).toBe("top");
    expect(facingTone({ x: 0, y: 1, z: 0 })).toBe("lit");
    expect(facingTone({ x: 1, y: 0, z: 0 })).toBe("shade");
    expect(facingTone({ x: 0, y: 0, z: -1 })).toBe("deep");
    expect(facingTone({ x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 })).toBe("lit");
  });

  test("LIGHT is a unit vector", () => {
    expect(Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z)).toBeCloseTo(1, 12);
  });

  test("box faces take top, lit, shade", () => {
    expect(faceToneOf("top")).toBe("top");
    expect(faceToneOf("left")).toBe("lit");
    expect(faceToneOf("right")).toBe("shade");
  });

  test("faceToneOf agrees with the tone of the face normal", () => {
    const box = { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 3, z: 1 } };
    for (const face of ["left", "right", "top"] as const)
      expect(faceToneOf(face)).toBe(facingTone(faceFrame(box, face).normal));
  });
});

describe("faceFrame", () => {
  const b = { origin: { x: 1, y: 2, z: 0 }, size: { x: 2, y: 3, z: 0.75 } };

  test("left, right and top frames", () => {
    expect(faceFrame(b, "left")).toEqual({
      origin: { x: 1, y: 5, z: 0 },
      u: { x: 1, y: 0, z: 0 },
      v: { x: 0, y: 0, z: 1 },
      width: 2,
      height: 0.75,
      normal: { x: 0, y: 1, z: 0 },
    });
    expect(faceFrame(b, "right")).toEqual({
      origin: { x: 3, y: 5, z: 0 },
      u: { x: 0, y: -1, z: 0 },
      v: { x: 0, y: 0, z: 1 },
      width: 3,
      height: 0.75,
      normal: { x: 1, y: 0, z: 0 },
    });
    expect(faceFrame(b, "top")).toEqual({
      origin: { x: 1, y: 5, z: 0.75 },
      u: { x: 1, y: 0, z: 0 },
      v: { x: 0, y: -1, z: 0 },
      width: 2,
      height: 3,
      normal: { x: 0, y: 0, z: 1 },
    });
  });

  test("facePoint walks the frame axes", () => {
    expect(facePoint(faceFrame(b, "left"), 0.5, 0.25)).toEqual({ x: 1.5, y: 5, z: 0.25 });
  });
});
