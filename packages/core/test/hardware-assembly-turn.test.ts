import { describe, expect, test } from "vitest";
import type {
  AssemblyFrame,
  Box3,
  FaceFeature,
  PartPrimitive,
  QuarterTurn,
  SceneAssembly,
  Vec3,
} from "../src/contracts/index.js";
import { createIds } from "../src/emit/index.js";
import { serialize } from "../src/emit/xml.js";
import { createProjection, partGeometry } from "../src/geometry/index.js";
import { faceFrame, facePoint } from "../src/geometry/faces.js";
import { partGroup, type DomContext } from "../src/render/assembly/dom.js";
import { worldLeaves } from "../src/render/assembly/world.js";
import { frameMap } from "../src/scene/assembly/frame.js";

// Task 15b: face features follow quarter-turned assembly frames.

const local: Box3 = { origin: { x: 0, y: 0, z: 0 }, size: { x: 4, y: 2, z: 1 } };
const features = [
  { face: "left", rect: { u: 0.5, v: 0.2, w: 1.5, h: 0.4 }, role: "led", kind: "led" },
  {
    face: "right",
    rect: { u: 0.3, v: 0.1, w: 1.1, h: 0.5 },
    role: "slot",
    kind: "slots",
    cols: 3,
    rows: 1,
    round: false,
  },
  {
    face: "top",
    rect: { u: 0.7, v: 0.3, w: 2.2, h: 0.6 },
    role: "rule",
    kind: "seam",
    along: "u",
  },
] as FaceFeature[];

const frameAt = (rotate: QuarterTurn): AssemblyFrame => ({
  units: "tile",
  scale: { x: 1, y: 1, z: 1 },
  origin: { x: 3, y: 5, z: 0 },
  rotate,
  front: "+y",
});

const assemblyAt = (rotate: QuarterTurn): SceneAssembly => {
  const frame = frameAt(rotate);
  const base = partGeometry({ kind: "box", size: local.size, tone: "base" });
  const prim: PartPrimitive = {
    id: "main",
    kind: "box",
    box: local,
    tone: "base",
    material: "chassis",
    features,
  };
  const geometry = { ...base, primitives: [prim] };
  const node = {
    path: "a/p",
    id: "p",
    kind: "leaf",
    state: "healthy",
    local,
    world: frameMap(frame, local).box(local),
    geometry,
    children: [],
  };
  return { id: "a", frame, root: node } as unknown as SceneAssembly;
};

const centre = (f: FaceFeature): { u: number; v: number } => ({
  u: f.rect.u + f.rect.w / 2,
  v: f.rect.v + f.rect.h / 2,
});

const near = (a: Vec3, b: Vec3): void => {
  expect(Math.abs(a.x - b.x)).toBeLessThan(1e-9);
  expect(Math.abs(a.y - b.y)).toBeLessThan(1e-9);
  expect(Math.abs(a.z - b.z)).toBeLessThan(1e-9);
};

const FACE_NORMAL = { left: "+y", right: "+x" } as const;
const TURNED = ["+x", "+y", "-x", "-y"] as const;

describe("features follow a quarter-turned assembly frame", () => {
  for (const rotate of [0, 90, 180, 270] as const) {
    test(`rotate ${rotate}: world centre of every visible feature is preserved`, () => {
      const asm = assemblyAt(rotate);
      const leaf = worldLeaves([asm])[0]!;
      const prim = leaf.geometry.primitives[0]!;
      const out = prim.features ?? [];
      const q = rotate / 90;
      const map = frameMap(asm.frame, local);
      const visible = features.filter((f) => {
        if (f.face === "top") return true;
        const to = TURNED[(TURNED.indexOf(FACE_NORMAL[f.face]) + q) % 4];
        return to === "+x" || to === "+y";
      });
      expect(out).toHaveLength(visible.length);
      for (const f of visible) {
        const got = out.find((o) => o.kind === f.kind)!;
        expect(got).toBeDefined();
        expect(got.role).toBe(f.role);
        const c = centre(f);
        const expected = map.point(facePoint(faceFrame(local, f.face), c.u, c.v));
        const g = centre(got);
        near(facePoint(faceFrame(prim.box, got.face), g.u, g.v), expected);
      }
      if (rotate === 0) expect(out).toEqual(features);
      if (rotate === 90) expect(out.map((o) => o.kind)).toEqual(["slots", "seam"]);
      if (rotate === 180) expect(out.map((o) => o.kind)).toEqual(["seam"]);
      if (rotate === 270) expect(out.map((o) => o.kind)).toEqual(["led", "seam"]);
    });
  }

  test("a top seam swaps along on odd turns and keeps it on even ones", () => {
    const along = (r: QuarterTurn): unknown =>
      (
        worldLeaves([assemblyAt(r)])[0]!.geometry.primitives[0]!.features!.find(
          (f) => f.kind === "seam",
        ) as { along: string }
      ).along;
    expect([along(0), along(90), along(180), along(270)]).toEqual(["u", "v", "u", "v"]);
  });

  test("a turned leaf with a feature renders without diagnostics", () => {
    const leaf = worldLeaves([assemblyAt(90)])[0]!;
    const diagnostics: unknown[] = [];
    const dom: DomContext = {
      projection: createProjection({}),
      ids: createIds("pc"),
      prefix: "pc",
      images: undefined,
      assets: new Map(),
      defs: [],
      diagnostics,
      count: () => {},
    } as unknown as DomContext;
    const svg = serialize(partGroup(dom, leaf, undefined));
    expect(diagnostics).toEqual([]);
    expect(svg).toContain("pc-hf-slot");
    expect(svg).toContain("pc-hl-ink");
  });
});
