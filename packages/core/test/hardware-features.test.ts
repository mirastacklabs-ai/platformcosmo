import { describe, expect, test } from "vitest";
import type { Box3, FaceFeature, FaceName, Vec2 } from "../src/contracts/index.js";
import {
  bevelPath,
  createProjection,
  ellipsePath,
  faceFrame,
  facePoint,
  featurePaths,
} from "../src/geometry/index.js";

const P = createProjection();
const box: Box3 = { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 1 } };
const rect = { u: 0.4, v: 0.3, w: 1, h: 0.5 };

const kinds: { name: string; f: FaceFeature; roles: [string, boolean][] }[] = [
  {
    name: "inset",
    f: { face: "left", rect, role: "slot", kind: "inset" },
    roles: [
      ["slot", false],
      ["deep", true],
      ["bevel", true],
    ],
  },
  {
    name: "slots",
    f: { face: "left", rect, role: "slot", kind: "slots", cols: 3, rows: 2, round: true },
    roles: [["slot", false]],
  },
  {
    name: "grille-round",
    f: { face: "left", rect, role: "ink", kind: "grille-round", rings: 3 },
    roles: [
      ["ink", true],
      ["hole", false],
    ],
  },
  {
    name: "grille-hex",
    f: { face: "left", rect, role: "ink", kind: "grille-hex", cell: 0.1 },
    roles: [["ink", true]],
  },
  {
    name: "bay",
    f: { face: "left", rect, role: "led-on", kind: "bay" },
    roles: [
      ["slot", false],
      ["ink", true],
      ["led-on", false],
    ],
  },
  {
    name: "screw",
    f: { face: "left", rect, role: "screw", kind: "screw" },
    roles: [
      ["screw", false],
      ["ink", true],
    ],
  },
  { name: "led", f: { face: "left", rect, role: "led", kind: "led" }, roles: [["led", false]] },
  {
    name: "plate",
    f: { face: "left", rect, role: "subject", kind: "plate", lines: 2 },
    roles: [
      ["subject", false],
      ["rule", true],
    ],
  },
  {
    name: "seam",
    f: { face: "left", rect, role: "ink", kind: "seam", along: "u", fadeEnd: true },
    roles: [
      ["ink", true],
      ["ink", true],
    ],
  },
  {
    name: "ticks",
    f: { face: "left", rect, role: "rule", kind: "ticks", minor: 0.1, majorEvery: 5 },
    roles: [["rule", true]],
  },
  {
    name: "handle",
    f: { face: "left", rect, role: "subject", kind: "handle" },
    roles: [
      ["bevel", false],
      ["subject", false],
    ],
  },
  {
    name: "port",
    f: { face: "left", rect, role: "hole", kind: "port", port: "rj45" },
    roles: [
      ["hole", false],
      ["slot", false],
    ],
  },
];

const nums = (d: string): number[] => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

function inFace(pts: Vec2[], poly: Vec2[], tol = 0.01): boolean {
  // convex polygon, consistent winding
  return pts.every((p) => {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      const cross =
        ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
      if (Math.abs(cross) <= tol) continue;
      const s = Math.sign(cross);
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
    return true;
  });
}

function facePolygon(b: Box3, face: FaceName): Vec2[] {
  const fr = faceFrame(b, face);
  return [
    [0, 0],
    [fr.width, 0],
    [fr.width, fr.height],
    [0, fr.height],
  ].map(([u, v]) => P.project(facePoint(fr, u!, v!)));
}

function points(d: string): Vec2[] {
  const n = nums(d);
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}

describe("featurePaths", () => {
  test.each(kinds)("$name roles and line flags", ({ f, roles }) => {
    const paths = featurePaths(box, f, P);
    expect(paths.map((p) => [p.role, p.line])).toEqual(roles);
    for (const p of paths) expect(p.d.length).toBeGreaterThan(0);
  });

  test("slots 4x1 is one path with four subpaths", () => {
    const [p] = featurePaths(
      box,
      { face: "left", rect, role: "slot", kind: "slots", cols: 4, rows: 1, round: false },
      P,
    );
    expect(p!.d.match(/M/g)).toHaveLength(4);
  });

  test("screw dot has exactly four cubics", () => {
    const [p] = featurePaths(box, { face: "left", rect, role: "screw", kind: "screw" }, P);
    expect(p!.d.match(/C/g)).toHaveLength(4);
  });

  test("non-finite rects and parameters draw nothing", () => {
    const ticks: FaceFeature = {
      face: "left",
      rect,
      role: "rule",
      kind: "ticks",
      minor: Number.NaN,
      majorEvery: 2,
    };
    expect(featurePaths(box, ticks, P)).toEqual([]);
    expect(featurePaths(box, { ...ticks, minor: 0.1, majorEvery: Number.NaN }, P)).toEqual([]);
    for (const { f } of kinds) {
      expect(
        featurePaths(box, { ...f, rect: { ...rect, u: Number.NaN } } as FaceFeature, P),
      ).toEqual([]);
      expect(
        featurePaths(box, { ...f, rect: { ...rect, w: Number.NaN } } as FaceFeature, P),
      ).toEqual([]);
    }
    const slots: FaceFeature = {
      face: "left",
      rect,
      role: "slot",
      kind: "slots",
      cols: Number.NaN,
      rows: 1,
      round: false,
    };
    expect(featurePaths(box, slots, P)).toEqual([]);
  });

  test("no feature path has empty data", () => {
    for (const { f } of kinds)
      for (const p of featurePaths(box, f, P)) expect(p.d.length).toBeGreaterThan(0);
  });

  test("seam fadeEnd marks only the last path", () => {
    const ps = featurePaths(
      box,
      { face: "left", rect, role: "ink", kind: "seam", along: "u", fadeEnd: true },
      P,
    );
    expect(ps.map((p) => p.fade)).toEqual([undefined, true]);
  });

  test.each(kinds)("$name stays inside the face", ({ f }) => {
    for (const face of ["left", "right", "top"] as const) {
      const poly = facePolygon(box, face);
      for (const p of featurePaths(box, { ...f, face } as FaceFeature, P)) {
        expect(inFace(points(p.d), poly)).toBe(true);
      }
    }
  });

  test("an overhanging rect is clipped to the face", () => {
    const f: FaceFeature = {
      face: "left",
      rect: { u: 1.8, v: 0.2, w: 0.5, h: 0.3 },
      role: "slot",
      kind: "inset",
    };
    const [p] = featurePaths(box, f, P);
    const fr = faceFrame(box, "left");
    const o = P.project(facePoint(fr, 0, 0));
    const eu = P.project(facePoint(fr, 1, 0));
    const ev = P.project(facePoint(fr, 0, 1));
    const det = (eu.x - o.x) * (ev.y - o.y) - (ev.x - o.x) * (eu.y - o.y);
    const us = points(p!.d).map(
      (s) => ((s.x - o.x) * (ev.y - o.y) - (ev.x - o.x) * (s.y - o.y)) / det,
    );
    expect(Math.max(...us)).toBeCloseTo(2, 1);
  });

  test("a rect fully off the face gives nothing", () => {
    const f: FaceFeature = {
      face: "left",
      rect: { u: 3, v: 0, w: 0.5, h: 0.3 },
      role: "slot",
      kind: "inset",
    };
    expect(featurePaths(box, f, P)).toEqual([]);
  });

  test("no path carries -0, NaN or Infinity on any face of an offset box", () => {
    const host: Box3 = { origin: { x: 1, y: 2, z: 0.5 }, size: { x: 2, y: 2, z: 1 } };
    for (const { f } of kinds) {
      for (const face of ["left", "right", "top"] as const) {
        for (const p of featurePaths(host, { ...f, face } as FaceFeature, P)) {
          expect(p.d).not.toMatch(/-0(?![.\d])|NaN|Infinity/);
        }
      }
    }
  });

  test("output is deterministic", () => {
    for (const { f } of kinds) expect(featurePaths(box, f, P)).toEqual(featurePaths(box, f, P));
  });
});

describe("power port", () => {
  test.each([
    [0.5, 0.5],
    [1, 0.5],
    [2, 0.5],
  ])("the three dots stay apart at w %f, h %f", (w, h) => {
    const f: FaceFeature = {
      face: "left",
      rect: { u: 0.2, v: 0.2, w, h },
      role: "hole",
      kind: "port",
      port: "power",
    };
    const slot = featurePaths({ ...box, size: { x: 4, y: 2, z: 1 } }, f, P)[1]!;
    const subs = slot.d.split("M").filter(Boolean);
    expect(subs).toHaveLength(3);
    const boxes = subs.map((s) => {
      const pts = points(s);
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    for (let i = 0; i < 2; i++) {
      const a = boxes[i]!;
      const b = boxes[i + 1]!;
      const apart = a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0;
      expect(apart).toBe(true);
    }
  });
});

describe("bevelPath", () => {
  test("is a closed four-point band on the top of the left face", () => {
    const d = bevelPath(box, 0.02, P);
    expect(d.match(/[ML]/g)).toHaveLength(4);
    expect(d.endsWith("Z")).toBe(true);
    const fr = faceFrame(box, "left");
    const top = P.project(facePoint(fr, 0, fr.height));
    const low = P.project(facePoint(fr, 0, fr.height - 0.02));
    expect(d.startsWith(`M${low.x} ${low.y}`)).toBe(true);
    expect(low.y).toBeGreaterThan(top.y);
    expect(bevelPath(box, 0.02, P)).toBe(d);
  });
});

describe("ellipsePath", () => {
  test("four cubics closed, deterministic", () => {
    const d = ellipsePath(faceFrame(box, "right"), 1, 0.5, 0.2, P);
    expect(d.match(/C/g)).toHaveLength(4);
    expect(d.endsWith("Z")).toBe(true);
    expect(d).not.toMatch(/-0(?![.\d])/);
  });
});
