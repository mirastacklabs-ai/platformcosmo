import { describe, expect, test } from "vitest";
import type {
  Box3,
  FaceFeature,
  PartGeometry,
  PartPrimitive,
  SceneAssemblyNode,
} from "../src/contracts/index.js";
import { createIds } from "../src/emit/index.js";
import { serialize } from "../src/emit/xml.js";
import { createProjection, partGeometry } from "../src/geometry/index.js";
import { partGroup, type DomContext } from "../src/render/assembly/dom.js";
import type { WorldLeaf } from "../src/render/assembly/world.js";

const box: Box3 = { origin: { x: 0, y: 0, z: 0 }, size: { x: 4, y: 2, z: 1 } };
const bay: FaceFeature = {
  face: "left",
  rect: { u: 0.5, v: 0.2, w: 1.5, h: 0.5 },
  role: "slot",
  kind: "bay",
} as FaceFeature;

const dom = (): DomContext => ({
  projection: createProjection({}),
  ids: createIds("pc"),
  prefix: "pc",
  images: undefined,
  assets: new Map(),
  defs: [],
  diagnostics: [],
  count: () => {},
});

const leafOf = (prims: PartPrimitive[]): WorldLeaf => {
  const base = partGeometry({ kind: "box", size: box.size, tone: "base" });
  const geometry: PartGeometry = { ...base, primitives: prims };
  return {
    assembly: "a",
    path: "a/p",
    geometry,
    depthBox: box,
    node: { path: "a/p", id: "p", kind: "leaf", state: "healthy" } as unknown as SceneAssemblyNode,
  };
};
const prim = (extra: Partial<PartPrimitive>): PartPrimitive => ({
  id: "main",
  kind: "box",
  box,
  tone: "base",
  ...extra,
});
const draw = (prims: PartPrimitive[]): string =>
  serialize(partGroup(dom(), leafOf(prims), undefined));

describe("hardware on assembly leaves", () => {
  test("a box with material draws four-tone faces, a bevel and its features", () => {
    const svg = draw([prim({ material: "chassis", bevel: 0.02, features: [bay] })]);
    expect(svg).toContain("pc-hface pc-h-chassis-top");
    expect(svg).toContain("pc-hface pc-h-chassis-lit");
    expect(svg).toContain("pc-hface pc-h-chassis-shade");
    expect(svg).not.toContain("pc-p-base-");
    expect(svg.match(/pc-hf-bevel/g)).toHaveLength(1);
    expect(svg).toContain("pc-hf-slot");
    expect(svg.lastIndexOf("pc-hface")).toBeLessThan(svg.indexOf("pc-hf-bevel"));
    expect(svg.indexOf("pc-hf-bevel")).toBeLessThan(svg.indexOf("pc-hf-slot"));
  });

  test("a wedge with material takes each face tone from its normal", () => {
    const svg = draw([
      prim({
        kind: "wedge",
        box: { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 2 } },
        rotate: 0,
        material: "chassis",
        bevel: 0.02,
        features: [bay],
      }),
    ]);
    // rotate 0: the slope face is named `top` but its normal faces the light as `lit`, so only the
    // normal-derived rule gives two lit faces and no top face (faceToneOf would give `top`).
    expect(svg.match(/pc-h-chassis-lit/g)).toHaveLength(2);
    expect(svg).not.toContain("pc-h-chassis-top");
    expect(svg).not.toContain("pc-hf-bevel");
    expect(svg).not.toContain("pc-hf-slot");
  });

  test("without material the output is the plain one", () => {
    const svg = draw([prim({})]);
    expect(svg).toContain("pc-face pc-p-base-top");
    expect(svg).not.toContain("hface");
    expect(svg).not.toContain("hf-bevel");
  });
});
