import { describe, expect, test } from "vitest";
import type {
  AnimationLayer,
  FaceFeature,
  Layer,
  RenderModel,
  SceneGraph,
  ScenePart,
  SvgNode,
  ThemeTokens,
} from "../src/contracts/index.js";
import { SHARED_DEF_TAG, createIds, emit, h } from "../src/emit/index.js";
import { serialize } from "../src/emit/xml.js";
import { rasterize } from "../src/export/index.js";
import { decodePng } from "../src/export/png.js";
import { createProjection } from "../src/geometry/index.js";
import { craftLint } from "../src/geometry/craft.js";
import { buildModel } from "../src/render/index.js";
import { withIdSuffix } from "../src/render/assembly/dom.js";
import { claimShared } from "../src/render/model.js";
import type { DomContext } from "../src/render/assembly/dom.js";
import { themeRegistry } from "../../themes/src/index.js";
import { loadBalancerScene } from "./fixtures/scene.js";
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
    expect(emit(model({}), noAnim, { font: "embed" })).not.toContain("--pc-hardware-");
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

// ---- model-side sharing (Task 12) ----

const PX = "pc-test";
const lightTheme = themeRegistry.get("light") as ThemeTokens;
const unit = (x: number, y: number, z: number) => ({ x, y, z });
const led: FaceFeature = {
  face: "left",
  rect: { u: 0.1, v: 0.1, w: 0.1, h: 0.1 },
  role: "led",
  kind: "led",
};

/** One module: a group whose envelope is the union of its children (base, body, fin block). */
function module(i: number, at = unit(i * 3, 0, 0), extra: Partial<ScenePart> = {}): ScenePart {
  const o = at;
  return {
    id: `m${i}`,
    primitive: "cube",
    tone: "metal",
    box: { origin: o, size: unit(2, 2, 1.75) },
    shareKey: "gpu-node.open.gpu-module",
    children: [
      {
        id: `m${i}-base`,
        primitive: "cube",
        tone: "metal",
        box: { origin: o, size: unit(2, 2, 1) },
        material: "chassis",
        bevel: 0.02,
      },
      {
        id: `m${i}-body`,
        primitive: "cube",
        tone: "metal",
        box: { origin: unit(o.x + 0.25, o.y + 0.25, o.z + 1), size: unit(1.5, 1.5, 0.25) },
        material: "chassis",
        features: [
          {
            face: "left",
            rect: { u: 0.2, v: 0.05, w: 0.6, h: 0.1 },
            role: "slot",
            kind: "slots",
            cols: 3,
            rows: 1,
            round: false,
          },
        ],
      },
      {
        id: `m${i}-sink`,
        primitive: "cube",
        tone: "metal",
        box: { origin: unit(o.x + 0.25, o.y + 0.25, o.z + 1.25), size: unit(1.5, 1.5, 0.5) },
        material: "chassis",
        fins: { axis: "x", count: 4, base: 0.25, thickness: 0.5 },
      },
    ],
    ...extra,
  };
}

function sceneOf(parts: ScenePart[], state: "healthy" | "down" = "healthy"): SceneGraph {
  const base = loadBalancerScene();
  return { ...base, objects: base.objects.map((o, i) => (i === 0 ? { ...o, state, parts } : o)) };
}

const noMotion: AnimationLayer = { css: "", defs: [], layers: {}, duration: 0 };
function render(s: SceneGraph, inlineShared = false, target?: "raster"): string {
  const m = buildModel({
    scene: s,
    theme: lightTheme,
    font: "system",
    prefix: PX,
    ...(inlineShared ? { inlineShared } : {}),
  });
  return emit(m, noMotion, { font: "system", ...(target ? { target } : {}) });
}
const eight = () => Array.from({ length: 8 }, (_, i) => module(i));
const defIds = (svg: string) =>
  [...defsOf(svg).matchAll(/<g id="(pc-test-u_[^"]*)"/g)].map((m) => m[1]);
const useHrefs = (svg: string) =>
  [...svg.matchAll(/<use href="#(pc-test-u_[^"]*)"/g)].map((m) => m[1]);

describe("model-side sharing", () => {
  test("eight identical modules: one def, eight uses, under half the bytes", () => {
    const svg = render(sceneOf(eight()));
    expect(defIds(svg)).toHaveLength(1);
    expect(useHrefs(svg)).toHaveLength(8);
    expect(new Set(useHrefs(svg)).size).toBe(1);
    const inline = render(sceneOf(eight()), true);
    expect(inline).not.toContain("<use");
    // the modules' own bytes: the objects layer plus the defs (the rest of the scene is shared)
    const partBytes = (x: string) =>
      (/<g id="pc-test-ly_objects"[\s\S]*?<\/g><g id="pc-test-ly_labels"/.exec(x)?.[0].length ??
        0) + defsOf(x).length;
    expect(partBytes(svg)).toBeLessThan(partBytes(inline) * 0.5);
    expect(svg).toBe(render(sceneOf(eight())));
  });

  test("a use carries the origin through fmt: never -0", () => {
    const svg = render(sceneOf([module(0, unit(0, 0, 0)), module(1, unit(1, 1, 0))]));
    expect(svg).toMatch(/<use href="#pc-test-u_[^"]*" x="0" y="0"/);
    expect(svg).not.toMatch(/<use [^>]*[xy]="-0"/);
  });

  test("state LEDs are never shared", () => {
    const withLed = (i: number) => {
      const m = module(i);
      return {
        ...m,
        children: m.children!.map((c, k) => (k === 0 ? { ...c, features: [led] } : c)),
      };
    };
    const svg = render(sceneOf([withLed(0), withLed(1), module(2)], "down"));
    // the LED modules draw inline; only the plain module is shared
    expect(svg).toContain(`class="${PX}-hf-led ${PX}-led"`);
    expect(defsOf(svg)).not.toContain(`${PX}-led`);
    expect(useHrefs(svg)).toHaveLength(1);
    expect(svg).toContain(`.${PX}-s-down .${PX}-led{`);
    // a LED on a child, and a tone led part, also keep the subtree inline
    const kidLed = module(3);
    const kid = { ...kidLed.children![1]!, features: [led] };
    const toneLed = { ...module(4), tone: "led" as const };
    const svg2 = render(sceneOf([{ ...kidLed, children: [kid] }, toneLed], "down"));
    expect(useHrefs(svg2)).toHaveLength(0);
    expect(defIds(svg2)).toHaveLength(0);
  });

  test("a subtree with element ids is drawn inline", () => {
    const plainKid: ScenePart = {
      id: "plain",
      primitive: "cube",
      tone: "metal",
      box: { origin: unit(0.2, 0.2, 1), size: unit(1, 1, 0.3) },
    };
    const parts = [0, 1].map((i) => module(i, undefined, { children: [plainKid] }));
    const svg = render(sceneOf(parts));
    expect(useHrefs(svg)).toHaveLength(0);
    expect(defIds(svg)).toHaveLength(0);
    expect(svg).toMatch(/id="[^"]*-f_[^"]*__plain__/);
  });

  test("equal keys whose local drawing differs get separate defs and never throw", () => {
    // A child at 0.1234 tiles is 3.9488 px: the second part's child sits 0.0007 tiles (0.02 px)
    // further along, so its corners round differently though both parts share a key.
    const skew = (m: ScenePart, extra = 0): ScenePart => ({
      ...m,
      children: m.children!.map((c, i) =>
        i === 0
          ? c
          : {
              ...c,
              box: { ...c.box, origin: { ...c.box.origin, x: c.box.origin.x + 0.1234 + extra } },
            },
      ),
    });
    const parts = [skew(module(0, unit(0, 0, 0))), skew(module(1, unit(3, 0, 0)), 0.0007)];
    const svg = render(sceneOf(parts));
    expect(defIds(svg)).toHaveLength(2);
    expect(useHrefs(svg)).toHaveLength(2);
    expect(new Set(useHrefs(svg)).size).toBe(2);
    // the same two parts at translation-equal origins still share one def
    const same = [skew(module(0, unit(0, 0, 0))), skew(module(1, unit(3, 0, 0)))];
    expect(defIds(render(sceneOf(same)))).toHaveLength(1);
  });

  test("a part with children is a group: it draws nothing of its own", () => {
    const m = module(0);
    const decorated: ScenePart = {
      ...m,
      material: "chassis",
      bevel: 0.05,
      features: [led],
      fins: { axis: "x", count: 4, base: 0.25, thickness: 0.5 },
    };
    expect(render(sceneOf([decorated]), true)).toBe(render(sceneOf([m]), true));
  });

  test("children are one level: a grandchild is not drawn", () => {
    const m = module(0);
    const deep: ScenePart = {
      ...m.children![0]!,
      id: "deep",
      features: [],
      children: [
        {
          ...m.children![0]!,
          id: "grand",
          features: [
            {
              face: "top",
              rect: { u: 0.1, v: 0.1, w: 0.4, h: 0.1 },
              role: "slot",
              kind: "slots",
              cols: 1,
              rows: 1,
              round: false,
            },
          ],
        },
      ],
    };
    const bare: ScenePart = { ...deep, children: [] };
    const a = render(sceneOf([{ ...m, children: [deep] }]));
    const b = render(sceneOf([{ ...m, children: [bare] }]));
    expect(a).toBe(b);
  });

  test("craftLint reports child issues under the child's id, one level deep", () => {
    const bad: FaceFeature = {
      face: "left",
      rect: { u: 5, v: 0, w: 1, h: 0.1 },
      role: "slot",
      kind: "slots",
      cols: 1,
      rows: 1,
      round: false,
    };
    const child: ScenePart = { ...module(0).children![0]!, id: "kid", features: [bad] };
    const grand: ScenePart = { ...child, id: "grand" };
    const issues = craftLint(
      [{ ...module(0), children: [{ ...child, children: [grand] }] }],
      "open",
    );
    const parts = issues.filter((i) => i.rule === "outside-face").map((i) => i.part);
    expect(parts).toEqual(["kid"]);
  });

  // Decimal offsets (0.2): `x + <use x>` rounds differently from the absolute value in f32, so a few anti-aliased edge pixels may differ.
  test("PNG drift is bounded on decimal coordinates", async () => {
    const shift = (m: ScenePart): ScenePart => ({
      ...m,
      children: m.children!.map((c) => ({
        ...c,
        box: {
          ...c.box,
          origin: { ...c.box.origin, x: c.box.origin.x + 0.2, y: c.box.origin.y + 0.2 },
        },
      })),
    });
    const png = async (inline: boolean) => {
      const parts = eight().map(shift);
      return decodePng(
        await rasterize(render(sceneOf(parts), inline, "raster"), { scale: 2, fonts: [] }),
      );
    };
    const a = await png(false);
    const b = await png(true);
    expect([a.width, a.height]).toEqual([b.width, b.height]);
    let max = 0;
    let px = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      let d = 0;
      for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.data[i + c]! - b.data[i + c]!));
      if (d > 0) px++;
      max = Math.max(max, d);
    }
    expect(max).toBeLessThanOrEqual(16);
    expect(px).toBeLessThanOrEqual((a.data.length / 4) * 0.001);
  });

  // Boxes sit on binary fractions (0.25, 0.5): decimal coordinates like 0.2 differ by one f32
  // ulp between `x + <use x>` and the absolute value, which flips a few anti-aliased edge pixels.
  test("PNG is identical with and without shared defs", async () => {
    const png = async (inline: boolean) => {
      const svg = render(sceneOf(eight()), inline, "raster");
      expect(svg).not.toContain("var(");
      return decodePng(await rasterize(svg, { scale: 2, fonts: [] })).data;
    };
    const shared = await png(false);
    const inline = await png(true);
    expect(Buffer.from(shared).equals(Buffer.from(inline))).toBe(true);
  });
});

describe("shared def guards", () => {
  const run = (m: RenderModel, anim: AnimationLayer = noAnim) => emit(m, anim, { font: "embed" });

  test("a use without its def throws", () => {
    expect(() => run(model({ objects: [use(1)] }))).toThrow(new Error(`shared def ${ID} missing`));
    // a def that exists clears it, wherever the placeholder sits
    expect(() => run(model({ objects: [use(1)], overlay: [placeholder()] }))).not.toThrow();
  });

  test("a use in the animation layers without its def throws", () => {
    const anim: AnimationLayer = { ...noAnim, layers: { overlay: [use(1)] } };
    expect(() => run(model({}), anim)).toThrow(new Error(`shared def ${ID} missing`));
  });

  test("uses of anything else are left alone", () => {
    const other = h("use", { href: "#pc-test-i_icon", x: 1 });
    expect(() => run(model({ objects: [other] }))).not.toThrow();
  });

  test("a placeholder in animation layers or defs throws", () => {
    const inLayer: AnimationLayer = { ...noAnim, layers: { objects: [placeholder()] } };
    const inDefs: AnimationLayer = { ...noAnim, defs: [placeholder()] };
    for (const anim of [inLayer, inDefs]) {
      expect(() => run(model({}), anim)).toThrow(
        new Error("animation output must not contain shared defs"),
      );
    }
  });

  test("a placeholder without an id throws", () => {
    expect(() => run(model({ objects: [h(SHARED_DEF_TAG, null, ...body())] }))).toThrow(
      new Error("shared def without id"),
    );
    expect(() => run(model({ objects: [placeholder(undefined, "")] }))).toThrow(
      new Error("shared def without id"),
    );
  });
});

describe("shared def ids", () => {
  test("withIdSuffix leaves a placeholder and its subtree alone", () => {
    const tree = h(
      "g",
      { id: "outer" },
      h(SHARED_DEF_TAG, { id: ID }, h("path", { id: "inner", d: "M0 0" })),
      use(1),
      h("path", { id: "plain", d: "M1 1" }),
    );
    let counted = 0;
    const ctx = { count: (n: number) => (counted += n) } as unknown as DomContext;
    const out = serialize(withIdSuffix(tree as never, "__c1", ctx));
    expect(out).toContain(`<g id="outer__c1">`);
    expect(out).toContain(`id="plain__c1"`);
    expect(out).toContain(`<${SHARED_DEF_TAG} id="${ID}"><path id="inner" d="M0 0"/>`);
    expect(out).toContain(`<use href="#${ID}"`);
  });

  test("the same id with a different drawing throws", () => {
    const done = new Map<string, string>();
    expect(claimShared(done, ID, "<g>a</g>")).toBe(true);
    expect(claimShared(done, ID, "<g>a</g>")).toBe(false);
    expect(() => claimShared(done, ID, "<g>b</g>")).toThrow(new Error(`shared def ${ID} differs`));
  });
});
