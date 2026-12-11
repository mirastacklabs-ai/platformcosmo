import { describe, expect, test } from "vitest";
import type {
  AnimationLayer,
  Layer,
  RenderModel,
  SceneGraph,
  SvgNode,
} from "../src/contracts/index.js";
import { SHARED_DEF_TAG, createIds, emit, h } from "../src/emit/index.js";
import { createProjection } from "../src/geometry/index.js";
import { fixtureTheme } from "./fixtures/theme.js";

const scene: SceneGraph = {
  meta: { title: "T" },
  canvas: { theme: "light", grid: true, padding: 2, aspect: "auto" },
  objects: [],
  groups: [],
  edges: [],
  flows: [],
  metrics: [],
  legend: [],
  timeline: [],
  focusTargets: {},
  bounds: { origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 } },
  diagnostics: [],
};
const noAnim: AnimationLayer = { css: "", defs: [], layers: {}, duration: 0 };
const noLayers = (): Record<Layer, SvgNode[]> => ({
  background: [],
  groups: [],
  edges: [],
  flows: [],
  objects: [],
  labels: [],
  overlay: [],
});

function model(layers: Partial<Record<Layer, SvgNode[]>>): RenderModel {
  return {
    scene,
    theme: fixtureTheme("light"),
    darkTheme: fixtureTheme("dark", true),
    projection: createProjection(),
    ids: createIds("pc-test"),
    viewBox: { x: 0, y: 0, width: 100, height: 50 },
    layers: { ...noLayers(), ...layers },
    edgePaths: {},
    anchors: {},
    focusRects: {},
    metricRects: {},
    font: "embed",
    fontAssets: [],
  };
}

const ID = "pc-test-u_gpu__0123456789ab";
const body = (cls = "pc-test-h-chassis-top") => [
  h("path", { class: cls, d: "M0 0L4 0L4 4Z" }),
  h("text", { x: 1, y: 2, "font-size": 3, class: "pc-test-t-primary" }, "GPU"),
];
const placeholder = (cls?: string, id = ID) => h(SHARED_DEF_TAG, { id }, ...body(cls));
const use = (x: number) => h("use", { href: `#${ID}`, x });
const defsOf = (svg: string) => /<defs>[\s\S]*?<\/defs>/.exec(svg)?.[0] ?? "";

describe("shared defs", () => {
  test("createIds().shared", () => {
    expect(createIds("pc-a").shared("gpu-node.open.gpu-module", "0123456789ab")).toBe(
      "pc-a-u_gpu-node.open.gpu-module__0123456789ab",
    );
  });

  const svg = emit(
    model({
      objects: [placeholder(), placeholder(), use(1), use(2)],
      overlay: [placeholder(), use(3)],
    }),
    noAnim,
    { font: "embed" },
  );

  test("one <g id> in defs, placeholders render nothing where they sit", () => {
    expect(svg.match(new RegExp(`<g id="${ID}"`, "g"))).toHaveLength(1);
    expect(defsOf(svg)).toContain(`<g id="${ID}">`);
    expect(svg.match(/M0 0L4 0L4 4Z/g)).toHaveLength(1);
    expect(svg).not.toContain(SHARED_DEF_TAG);
    const objects = /<g id="pc-test-ly_objects"[\s\S]*?<\/g>/.exec(svg)?.[0] ?? "";
    expect(objects).not.toContain("M0 0L4 0L4 4Z");
    expect(objects).not.toContain("GPU");
    expect(svg.match(new RegExp(`<use href="#${ID}"`, "g"))).toHaveLength(3);
  });

  test("classes only used inside the def get their rule and the hardware vars", () => {
    expect(svg).toContain(".pc-test-h-chassis-top{");
    expect(svg).toContain("--pc-hardware-chassis-top");
  });

  test("without the def the hardware vars stay out", () => {
    expect(emit(model({ objects: [use(1)] }), noAnim, { font: "embed" })).not.toContain(
      "--pc-hardware-",
    );
  });

  test("defs are sorted by id and renders are byte-identical", () => {
    const m = () =>
      model({
        objects: [
          placeholder(undefined, "pc-test-u_b__000000000000"),
          placeholder(undefined, "pc-test-u_a__000000000000"),
        ],
      });
    const a = emit(m(), noAnim, { font: "embed" });
    expect(a).toBe(emit(m(), noAnim, { font: "embed" }));
    expect(a.indexOf("pc-test-u_a__")).toBeLessThan(a.indexOf("pc-test-u_b__"));
  });

  test("differing content under one id throws", () => {
    const m = model({ objects: [placeholder(), placeholder("pc-test-h-chassis-lit")] });
    expect(() => emit(m, noAnim, { font: "embed" })).toThrow(new Error(`shared def ${ID} differs`));
  });

  test("raster target leaves no var( inside defs", () => {
    const withVar = h(
      SHARED_DEF_TAG,
      { id: ID },
      h("rect", { style: "fill:var(--pc-palette-blue)" }),
    );
    const out = emit(model({ objects: [withVar, use(1)] }), noAnim, {
      font: "embed",
      target: "raster",
    });
    expect(defsOf(out)).toContain(`<g id="${ID}">`);
    expect(defsOf(out)).not.toContain("var(");
    expect(out).not.toContain("var(");
  });
});
