import { describe, expect, test } from "vitest";
import {
  FAR_MAX_TILES,
  HALL_NEAR_MIN_TILES,
  LOD_MAX_ZOOM,
  autoLod,
  dcViewKind,
  focusZoom,
  objectZoom,
  resolveLod,
} from "../src/scene/lod.js";
import { autoLod as internalAutoLod, dcViewKind as internalDcViewKind } from "../src/internal.js";
import type { Box3, Projection, SceneHardware, SceneStep } from "../src/contracts/index.js";
import type { PlatformCosmoSpec } from "../src/schema/types.gen.js";

const projection: Projection = {
  tileWidth: 64,
  zScale: 32,
  project: (p) => ({ x: p.x, y: p.y }),
};
const box = (x: number, y: number, w: number, h: number): Box3 => ({
  origin: { x, y, z: 0 },
  size: { x: w, y: h, z: 0 },
});
const step = (index: number, focus?: string): SceneStep =>
  ({ index, duration: 3, states: {}, flows: [], metrics: {}, focus }) as SceneStep;
const hw = (level: SceneHardware["level"]): SceneHardware => ({
  type: "x",
  lod: "far",
  turned: false,
  level,
});

describe("constants", () => {
  test("values", () => {
    expect([FAR_MAX_TILES, HALL_NEAR_MIN_TILES, LOD_MAX_ZOOM]).toEqual([0.5, 1.5, 3]);
  });
  test("internal exports", () => {
    expect(internalAutoLod).toBe(autoLod);
    expect(internalDcViewKind).toBe(dcViewKind);
  });
});

describe("autoLod", () => {
  test("hall", () => {
    expect(autoLod(0.9, 1, "hall")).toBe("far");
    expect(autoLod(0.9, 1.6, "hall")).toBe("far");
    expect(autoLod(0.9, 1.7, "hall")).toBe("near");
  });
  test("rack and arch", () => {
    expect(autoLod(0.9, 1, "rack")).toBe("near");
    expect(autoLod(0.4, 1, "arch")).toBe("far");
    expect(autoLod(1, 1, "arch")).toBe("near");
  });
});

describe("focusZoom", () => {
  const frame = { x: 0, y: 0, width: 1000, height: 500 };
  test("ratios", () => {
    expect(focusZoom(frame, { x: 0, y: 0, width: 500, height: 250 })).toBe(2);
    expect(focusZoom(frame, { x: 0, y: 0, width: 10, height: 10 })).toBe(3);
    expect(focusZoom(frame, { x: 0, y: 0, width: 2000, height: 900 })).toBe(1);
  });
  test("degenerate targets give the cap, never NaN or Infinity", () => {
    expect(focusZoom(frame, { x: 0, y: 0, width: 0, height: 100 })).toBe(3);
    expect(focusZoom(frame, { x: 0, y: 0, width: 100, height: 0 })).toBe(3);
    expect(focusZoom(frame, { x: 0, y: 0, width: 0, height: 0 })).toBe(3);
  });
});

describe("objectZoom", () => {
  const scene = {
    bounds: box(0, 0, 100, 100),
    focusTargets: { a: box(0, 0, 50, 50), g: box(0, 0, 25, 25) },
    timeline: [step(1, "g"), step(2, "a")],
  };
  const inner = box(10, 10, 5, 5);
  test("inside step focus, largest over steps", () => {
    expect(objectZoom(inner, scene, projection)).toBe(3);
  });
  test("zoom value from the target", () => {
    const s = { ...scene, timeline: [step(1, "g"), step(2, "a")] };
    expect(objectZoom(box(30, 30, 5, 5), s, projection)).toBe(2);
    expect(objectZoom(box(30, 30, 5, 5), s, projection, 2)).toBe(2);
  });
  test("outside focus is 1; other step is 1", () => {
    expect(objectZoom(box(60, 60, 5, 5), scene, projection)).toBe(1);
    expect(objectZoom(box(30, 30, 5, 5), scene, projection, 1)).toBe(1);
  });
  test("group focus containing the box counts", () => {
    expect(objectZoom(inner, scene, projection, 1)).toBeGreaterThan(1);
  });
  test("no focus targets, no timeline, missing step, unknown focus id", () => {
    expect(objectZoom(inner, { ...scene, focusTargets: {} }, projection)).toBe(1);
    expect(objectZoom(inner, { ...scene, timeline: [] }, projection)).toBe(1);
    expect(objectZoom(inner, scene, projection, 9)).toBe(1);
    expect(objectZoom(inner, { ...scene, timeline: [step(1, "nope"), step(2)] }, projection)).toBe(
      1,
    );
  });
  test("containment tolerates 1e-6", () => {
    const edge = box(-5e-7, 0, 5, 5);
    expect(objectZoom(edge, scene, projection, 2)).toBe(2);
    const out = box(-1e-5, 0, 5, 5);
    expect(objectZoom(out, scene, projection, 2)).toBe(1);
  });
});

describe("resolveLod", () => {
  const b = box(0, 0, 0.9, 1);
  test("explicit level wins", () => {
    expect(resolveLod(hw("open"), b, "hall", 1)).toBe("open");
    expect(resolveLod(hw("far"), b, "rack", 1)).toBe("far");
  });
  test("auto resolves by tiles and never opens", () => {
    expect(resolveLod(hw("auto"), b, "hall", 1)).toBe("far");
    expect(resolveLod(hw("auto"), b, "rack", 1)).toBe("near");
  });
});

describe("dcViewKind", () => {
  test("rows or aisles make a hall", () => {
    expect(dcViewKind({ rows: [{ id: "r" }] } as unknown as PlatformCosmoSpec)).toBe("hall");
    expect(dcViewKind({ aisles: [{ id: "a" }] } as unknown as PlatformCosmoSpec)).toBe("hall");
    expect(dcViewKind({ racks: [{ id: "k" }] } as unknown as PlatformCosmoSpec)).toBe("rack");
    expect(dcViewKind({ rows: [], racks: [] } as unknown as PlatformCosmoSpec)).toBe("rack");
  });
});
