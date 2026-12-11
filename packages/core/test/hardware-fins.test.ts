import { describe, expect, test } from "vitest";
import type {
  Box3,
  FaceFeature,
  FinSpec,
  PartGeometry,
  PartPrimitive,
  SceneAssemblyNode,
  SceneObject,
  ScenePart,
} from "../src/contracts/index.js";
import { ruleFor } from "../src/emit/styles.js";
import { createIds } from "../src/emit/index.js";
import { serialize } from "../src/emit/xml.js";
import { createProjection, finPaths, partGeometry } from "../src/geometry/index.js";
import { partGroup, type DomContext } from "../src/render/assembly/dom.js";
import type { WorldLeaf } from "../src/render/assembly/world.js";
import { emit } from "../src/emit/index.js";
import { buildModel } from "../src/render/index.js";
import { loadBalancerScene } from "./fixtures/scene.js";
import { themeRegistry } from "../../themes/src/index.js";
import type { AnimationLayer, SceneGraph, ThemeTokens } from "../src/contracts/index.js";

const projection = createProjection({});
const box: Box3 = { origin: { x: 0, y: 0, z: 0 }, size: { x: 4, y: 2, z: 1 } };
const fins: FinSpec = { axis: "x", count: 20, base: 0.2, thickness: 0.5 };
const count = (s: string, c: string): number => s.split(c).length - 1;

describe("finPaths", () => {
  test("count 20 yields 3 base faces and one compound path each for occluded, ends, tops", () => {
    const p = finPaths(box, fins, projection);
    expect(p.base).toHaveLength(3);
    expect(count(p.occluded, "M")).toBe(20);
    expect(count(p.ends, "M")).toBe(20);
    expect(count(p.tops, "M")).toBe(20);
  });

  test("occluded starts at fin 0 and runs in ascending order", () => {
    const p = finPaths(box, fins, projection);
    // p = 0.2, t = 0.1: fin 0 spans x [0.05, 0.15], so its +x face is the plane x = 0.15
    const corners = [0, 2].flatMap((y) =>
      [0.2, 1].map((z) => projection.project({ x: 0.15, y, z })),
    );
    const m = /^M([-\d.]+) ([-\d.]+)/.exec(p.occluded);
    expect(
      corners.some(
        (c) => Math.abs(c.x - Number(m?.[1])) < 0.01 && Math.abs(c.y - Number(m?.[2])) < 0.01,
      ),
    ).toBe(true);
    const xs = [...p.occluded.matchAll(/M([-\d.]+) /g)].map((x) => Number(x[1]));
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  test("axis y: occluded starts at fin 0's +y face and runs in ascending order", () => {
    const y: FinSpec = { axis: "y", count: 20, base: 0.2, thickness: 0.5 };
    const p = finPaths(box, y, projection);
    // pitch 0.1, t 0.05: fin 0 spans y [0.025, 0.075], so its +y face is the plane y = 0.075
    const corners = [0, 4].flatMap((x) =>
      [0.2, 1].map((z) => projection.project({ x, y: 0.075, z })),
    );
    const m = /^M([-\d.]+) ([-\d.]+)/.exec(p.occluded);
    expect(
      corners.some(
        (c) => Math.abs(c.x - Number(m?.[1])) < 0.01 && Math.abs(c.y - Number(m?.[2])) < 0.01,
      ),
    ).toBe(true);
    // ascending y moves the +y face toward the viewer: its first-corner screen y rises
    const ys = [...p.occluded.matchAll(/M[-\d.]+ ([-\d.]+)/g)].map((x) => Number(x[1]));
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });

  test("an invalid spec draws no fins, only the plain box", () => {
    for (const bad of [
      { ...fins, count: 0 },
      { ...fins, count: 2.5 },
      { ...fins, thickness: 1 },
      { ...fins, thickness: 0 },
      { ...fins, base: Number.NaN },
    ]) {
      const p = finPaths(box, bad, projection);
      expect(p.base).toHaveLength(3);
      expect([p.occluded, p.ends, p.tops]).toEqual(["", "", ""]);
    }
  });

  test("base is clamped to the height", () => {
    const p = finPaths(box, { ...fins, base: 9 }, projection);
    expect(p.tops).toBe("");
    expect(p.base).toHaveLength(3);
  });
});

const part = (extra: Partial<ScenePart>): ScenePart => ({
  id: "hs",
  primitive: "cube",
  box,
  tone: "base",
  material: "chassis",
  ...extra,
});
const noAnim: AnimationLayer = { css: "", defs: [], layers: {}, duration: 0 };
const sceneWith = (p: ScenePart): SceneGraph => {
  const s = loadBalancerScene();
  const o0 = s.objects[0] as SceneObject;
  return { ...s, objects: [{ ...o0, parts: [p] }, ...s.objects.slice(1)] };
};
const render = (p: ScenePart): string =>
  emit(
    buildModel({
      scene: sceneWith(p),
      theme: themeRegistry.get("light") as ThemeTokens,
      font: "system",
      prefix: "pc-test",
    }),
    noAnim,
    { font: "system" },
  );

describe("fins on scene parts", () => {
  test("a fin block is one group in the objects layer: base, occluded, ends, tops", () => {
    const svg = render(part({ fins }));
    const obj = /<g id="pc-test-o_app-1"[^>]*>([\s\S]*?)<path id="pc-test-ov_app-1"/.exec(svg)?.[1];
    expect(obj).toBeDefined();
    // exactly one anonymous <g>, which holds every fin path
    expect(count(obj as string, "<g")).toBe(1);
    const g = /^<g>([\s\S]*)<\/g>$/.exec(obj as string)?.[1] as string;
    expect(g).toBeDefined();
    expect(count(g, "<path")).toBe(3 + 3); // base faces, then occluded, ends, tops
    expect(count(g, "pc-test-hface-nostroke")).toBe(1);
    let pos = 0;
    for (const c of [
      "h-chassis-lit",
      "h-chassis-top",
      "hface-nostroke",
      "h-chassis-lit",
      "h-chassis-top",
    ]) {
      pos = g.indexOf(`pc-test-${c}`, pos);
      expect(pos, c).toBeGreaterThanOrEqual(0);
      pos++;
    }
  });

  test("axis y swaps lit and shade", () => {
    const x = render(part({ fins }));
    const y = render(part({ fins: { ...fins, axis: "y" } }));
    expect(x).toMatch(/class="pc-test-hface pc-test-h-chassis-shade pc-test-hface-nostroke"/);
    expect(y).toMatch(/class="pc-test-hface pc-test-h-chassis-lit pc-test-hface-nostroke"/);
    expect(x).not.toMatch(/pc-test-h-chassis-lit pc-test-hface-nostroke/);
  });

  test("fins are ignored without material or on a non box-like part", () => {
    const plain = (p: Partial<ScenePart>) => render(part({ ...p }));
    expect(plain({ material: undefined, fins })).toBe(plain({ material: undefined }));
    expect(plain({ primitive: "cylinder", fins })).toBe(plain({ primitive: "cylinder" }));
  });

  test("fins apply to a cube only: a slab or platform renders as without them", () => {
    for (const primitive of ["slab", "platform"] as const) {
      expect(render(part({ primitive, fins }))).toBe(render(part({ primitive })));
    }
  });

  test("an invalid spec renders as a plain hardware box", () => {
    expect(render(part({ fins: { ...fins, count: 0 } }))).toBe(render(part({})));
  });

  test("an invalid spec on a slab is byte-identical to no fins", () => {
    for (const bad of [
      { ...fins, count: 0 },
      { ...fins, thickness: 0 },
    ]) {
      expect(render(part({ primitive: "slab", fins: bad }))).toBe(
        render(part({ primitive: "slab" })),
      );
    }
  });
});

test("hface-nostroke removes the stroke", () => {
  expect(ruleFor("hface-nostroke")).toBe("stroke:none");
});

describe("fins on assembly leaves", () => {
  const dom = (): DomContext => ({
    projection,
    ids: createIds("pc"),
    prefix: "pc",
    images: undefined,
    assets: new Map(),
    defs: [],
    diagnostics: [],
    count: () => {},
  });
  const draw = (extra: Partial<PartPrimitive>): string => {
    const prim: PartPrimitive = { id: "main", kind: "box", box, tone: "base", ...extra };
    const base = partGeometry({ kind: "box", size: box.size, tone: "base" });
    const geometry: PartGeometry = { ...base, primitives: [prim] };
    const leaf: WorldLeaf = {
      assembly: "a",
      path: "a/p",
      geometry,
      depthBox: box,
      node: {
        path: "a/p",
        id: "p",
        kind: "leaf",
        state: "healthy",
      } as unknown as SceneAssemblyNode,
    };
    return serialize(partGroup(dom(), leaf, undefined));
  };

  test("a box with fins draws base faces then occluded, ends, tops", () => {
    const svg = draw({ material: "chassis", fins });
    expect(count(svg, "pc-hface-nostroke")).toBe(1);
    const iOcc = svg.indexOf("pc-hface-nostroke");
    expect(iOcc).toBeGreaterThan(svg.indexOf("pc-h-chassis-top"));
    expect(iOcc).toBeLessThan(svg.lastIndexOf("pc-h-chassis-top"));
    expect(count(svg, "pc-hface ")).toBe(6);
    expect(count(svg, 'class="pc-hface pc-h-chassis-lit"')).toBe(2);
  });

  test("an invalid spec is byte-identical to no fins", () => {
    for (const bad of [
      { ...fins, count: 0 },
      { ...fins, thickness: 1 },
      { ...fins, base: NaN },
    ]) {
      expect(draw({ material: "chassis", fins: bad })).toBe(draw({ material: "chassis" }));
    }
  });

  test("fins are ignored on a plate or without material", () => {
    expect(draw({ material: "chassis", kind: "plate", fins })).toBe(
      draw({ material: "chassis", kind: "plate" }),
    );
    expect(draw({ fins })).toBe(draw({}));
  });
});

describe("decor on a fin block sits on the base, under the fins", () => {
  const slot = (v: number): FaceFeature =>
    ({
      face: "left",
      rect: { u: 0.5, v, w: 1, h: 0.05 },
      role: "slot",
      kind: "slots",
      cols: 1,
      rows: 1,
      round: false,
    }) as FaceFeature;

  test("every decor path comes before the first fin path", () => {
    const svg = render(part({ fins, bevel: 0.02, features: [slot(0.05)] }));
    const fin = svg.indexOf('class="pc-test-hface pc-test-h-chassis-shade pc-test-hface-nostroke');
    expect(fin).toBeGreaterThan(0);
    expect(svg.indexOf('class="pc-test-hf-bevel"')).toBeGreaterThan(0);
    expect(svg.lastIndexOf('class="pc-test-hf-bevel"')).toBeLessThan(fin);
    expect(svg.indexOf('class="pc-test-hf-slot"')).toBeGreaterThan(0);
    expect(svg.lastIndexOf('class="pc-test-hf-slot"')).toBeLessThan(fin);
  });

  test("a feature wholly above the base draws nothing", () => {
    expect(render(part({ fins, features: [slot(0.5)] }))).not.toContain('class="pc-test-hf-slot"');
  });

  test("with base 0 there is no bevel", () => {
    const svg = render(part({ fins: { ...fins, base: 0 }, bevel: 0.02, features: [slot(0.05)] }));
    expect(svg).not.toContain('class="pc-test-hf-bevel"');
    expect(svg).not.toContain('class="pc-test-hf-slot"');
  });
});
