import { describe, expect, test } from "vitest";
import type {
  DetailLod,
  DcPack,
  HardwareModels,
  RenderModel,
  SceneGraph,
  SceneObject,
  ScenePart,
} from "../src/contracts/index.js";
import { createAnimator } from "../src/anim/index.js";
import { countElements, emit } from "../src/emit/index.js";
import { exportOutputs, rasterize } from "../src/export/index.js";
import { optimize } from "../src/optimize/index.js";
import {
  ELEMENT_BUDGET,
  countLayerElements,
  fastAcceptLimit,
  stepDownOrder,
} from "../src/render/budget.js";
import { createRender } from "../src/render/index.js";
import { buildModelWithDiagnostics } from "../src/render/model.js";
import { loadBalancerScene } from "./fixtures/scene.js";
import { fixtureTheme } from "./fixtures/theme.js";

/** Parts a stub model draws per level; a part is about 4 elements, so far/near/open are about 5/50/500. */
type Parts = Record<DetailLod, number>;
const STUB: Parts = { far: 1, near: 12, open: 125 };

const stub = (parts: Parts): HardwareModels => ({
  nodeTypes: ["stub"],
  dcTypes: [],
  envelope: () => undefined,
  build: (req) =>
    Array.from({ length: parts[req.lod] }, (_, i): ScenePart => ({
      id: `p${i}`,
      primitive: "cube",
      tone: "base",
      box: {
        origin: { x: req.box.origin.x, y: req.box.origin.y, z: i * 0.001 },
        size: { x: req.box.size.x, y: req.box.size.y, z: 0.001 },
      },
    })),
});

const box = (x: number, w: number) => ({
  origin: { x, y: 0, z: 0 },
  size: { x: w, y: 1, z: 0.8 },
});

/** n open hardware nodes in a row; their widths fall as the ids rise; `focus` is a focus target. */
function sceneOf(n: number, focus?: string): SceneGraph {
  const base = loadBalancerScene();
  const objects: SceneObject[] = Array.from({ length: n }, (_, i) => {
    const id = `n${String(i + 1).padStart(2, "0")}`;
    return {
      id,
      source: "node",
      type: "stub",
      category: "compute",
      primitive: "cube",
      box: box(i * 2, 1.2 - i * 0.05),
      label: id,
      state: "healthy",
      hardware: { type: "stub", lod: "far", turned: false, level: "open" },
    } as SceneObject;
  });
  const target = objects.find((o) => o.id === focus);
  return {
    ...base,
    objects,
    groups: [],
    edges: [],
    flows: [],
    legend: [],
    metrics: [],
    timeline: [
      {
        index: 1,
        duration: 3,
        states: {},
        flows: [],
        metrics: {},
        ...(target ? { focus: target.id } : {}),
      },
    ],
    focusTargets: target ? { [target.id]: target.box } : {},
    bounds: box(0, n * 2),
  };
}

/** `sceneOf(n)` plus `edges` parallel edges, each with a flow, and a many-step timeline. */
function busyScene(n: number, edges: number): SceneGraph {
  const sc = sceneOf(n);
  const p = (x: number) => ({ x, y: 0.5, z: 0.05 });
  const es = Array.from({ length: edges }, (_, k) => {
    const i = k % (n - 1);
    return {
      id: `e${k}`,
      from: sc.objects[i]!.id,
      to: sc.objects[i + 1]!.id,
      kind: "edge" as const,
      style: "solid" as const,
      bidirectional: false,
      hidden: false,
      path: [p(i * 2 + 1), p(i * 2 + 2)],
      arrow: { start: false, end: true },
    };
  });
  const flows = es.map((e, k) => ({
    id: `f${k}`,
    edge: e.id,
    kind: "normal" as const,
    rate: 1,
    reverse: false,
  }));
  const timeline = Array.from({ length: 20 }, (_, k) => ({
    index: k + 1,
    duration: 3,
    states: { [sc.objects[k % n]!.id]: k % 2 ? ("down" as const) : ("healthy" as const) },
    flows: k % 2 ? [] : flows,
    metrics: {},
  }));
  return { ...sc, edges: es, flows, timeline } as SceneGraph;
}

const inputs = (scene: SceneGraph, hardware: HardwareModels) => ({
  scene,
  theme: fixtureTheme(),
  font: "system" as const,
  prefix: "pc-g",
  hardware,
});

const dc = (hardware: HardwareModels): DcPack => ({
  registry: { get: () => undefined, list: () => [] },
  buildScene: () => ({}) as never,
  hardware,
});

const renderWith = async (
  scene: SceneGraph,
  hardware: HardwareModels,
  count?: (n: number) => void,
) => {
  const r = createRender({
    validate: (s) => ({ valid: true, spec: s as never, diagnostics: [] }),
    buildScene: () => scene,
    createAnimator,
    exportOutputs,
    rasterize,
    emit: (m, l, o) => {
      count?.(countLayerElements(m.layers));
      return emit(m, l, o);
    },
    optimize,
  });
  return r(
    { meta: { version: "1" }, nodes: [{ id: "a", type: "server" }] },
    { theme: fixtureTheme(), font: "system", outputs: ["animated"], dc: dc(hardware) },
  );
};

const lodsOf = (scene: SceneGraph) =>
  Object.fromEntries(scene.objects.map((o) => [o.id, o.hardware?.lod]));

describe("stepDownOrder", () => {
  test("non-focus first, then the smaller front, then the id; far objects drop out", () => {
    const o = (id: string, frontTiles: number, focus: boolean, lod: DetailLod = "open") => ({
      id,
      frontTiles,
      focus,
      lod,
    });
    expect(
      stepDownOrder([
        o("a", 0.5, true),
        o("c", 1, false),
        o("b", 1, false),
        o("d", 0.4, false),
        o("e", 0.1, false, "far"),
      ]),
    ).toEqual(["d", "b", "c", "a"]);
  });
});

// Over-budget cases rebuild, animate and emit a 12-node model several times by design; CI runners
// took 6–7 s (vitest's 5 s default), so the guard suite gets the headroom other heavy suites have.
describe("the element budget guard", { timeout: 60_000 }, () => {
  test("a scene under budget is built once: no warning, no measuring, no rebuild", () => {
    const calls: string[] = [];
    const models = stub(STUB);
    const counting: HardwareModels = {
      ...models,
      build: (req) => {
        calls.push(`${req.type}:${req.lod}`);
        return models.build(req);
      },
    };
    let measured = 0;
    const built = buildModelWithDiagnostics({
      ...inputs(sceneOf(3), counting),
      measure: () => ++measured,
    });
    expect(built.diagnostics.map((d) => d.code)).not.toContain("budget/detail");
    expect(measured).toBe(0);
    // one settle is two passes (build, then confirm the levels at the measured zoom), each asking
    // the model for the 3 objects at their level (open); a rebuild by the guard would add more
    expect(calls).toEqual(Array(6).fill("stub:open"));
  });

  test("when every object is far and the model is still over, the warning says so", () => {
    const fat: Parts = { far: 1300, near: 1300, open: 1300 };
    const models = stub(fat);
    const base = sceneOf(1);
    // the scene arrives with the far parts already built, as the scene stage leaves it
    const scene = {
      ...base,
      objects: base.objects.map((o) => ({
        ...o,
        parts: models.build({
          type: "stub",
          box: o.box,
          turned: false,
          lod: "far",
          state: o.state,
        }),
      })),
    } as SceneGraph;
    const built = buildModelWithDiagnostics(inputs(scene, models));
    const warn = built.diagnostics.find((d) => d.code === "budget/detail");
    expect(warn?.message).toMatch(/^Detail reduced to far; still over 5000 elements: n01 open→far/);
    expect(warn?.params?.["reduced"]).toBe("n01:open>far");
    expect(countLayerElements(built.model.layers)).toBeGreaterThan(ELEMENT_BUDGET);
  });

  test("an over-budget scene whose objects are all far from the start gets no budget/detail", () => {
    const fat: Parts = { far: 1300, near: 1300, open: 1300 };
    const models = stub(fat);
    const base = sceneOf(1);
    // far parts already built, as the scene stage leaves them
    const scene = {
      ...base,
      objects: base.objects.map((o) => ({
        ...o,
        parts: models.build({
          type: "stub",
          box: o.box,
          turned: false,
          lod: "far",
          state: o.state,
        }),
      })),
    } as SceneGraph;
    const built = buildModelWithDiagnostics({
      ...inputs(scene, models),
      lodOverrides: new Map<string, DetailLod>([["n01", "far"]]),
    });
    expect(lodsOf(built.model.scene)["n01"]).toBe("far");
    expect(countLayerElements(built.model.layers)).toBeGreaterThan(ELEMENT_BUDGET);
    expect(built.diagnostics.map((d) => d.code)).not.toContain("budget/detail");
  });

  test("the first candidate over the fast-accept limit is measured once, not twice", () => {
    const parts: Parts = { far: 1, near: 12, open: 94 };
    const scene = busyScene(12, 80);
    const seen: RenderModel[] = [];
    const built = buildModelWithDiagnostics({
      ...inputs(scene, stub(parts)),
      // the emitted SVG of the first candidate is over; every later one fits
      measure: (m) => {
        seen.push(m);
        return seen.length === 1 ? ELEMENT_BUDGET + 1 : 100;
      },
    });
    expect(countLayerElements(seen[0]!.layers)).toBeGreaterThan(fastAcceptLimit(scene));
    expect(seen.filter((m) => m === seen[0])).toHaveLength(1);
    expect(seen.length).toBe(2);
    expect(built.diagnostics.map((d) => d.code)).toContain("budget/detail");
  });

  test("an over-budget scene steps detail down in stepDownOrder, to at most 5000 elements", () => {
    const built = buildModelWithDiagnostics(inputs(sceneOf(12, "n05"), stub(STUB)));
    const warns = built.diagnostics.filter((d) => d.code === "budget/detail");
    expect(warns).toHaveLength(1);
    expect(warns[0]).toMatchObject({ severity: "warning", path: "" });
    expect(countLayerElements(built.model.layers)).toBeLessThanOrEqual(ELEMENT_BUDGET);
    // the narrowest non-focus objects went first, each as far as needed; the focus target stayed open
    const lods = lodsOf(built.model.scene);
    expect(lods["n05"]).toBe("open");
    const reduced = Object.entries(lods).filter(([, l]) => l !== "open");
    expect(reduced.length).toBeGreaterThan(0);
    const ids = reduced.map(([id]) => id).sort();
    expect(ids).toEqual(ids.map((_, i) => `n${String(12 - ids.length + 1 + i).padStart(2, "0")}`));
    expect(warns[0]?.message).toContain("Detail reduced to stay under 5000 elements: n12 open→");
    for (const [id] of reduced) expect(warns[0]?.message).toContain(id);
    expect(String(warns[0]?.params?.["reduced"])).toMatch(/^n12:open>(far|near),/);
  });

  test("the focus target is reduced last", () => {
    const huge: Parts = { far: 1, near: 12, open: 1250 };
    const built = buildModelWithDiagnostics(inputs(sceneOf(12, "n05"), stub(huge)));
    const reduced = String(
      built.diagnostics.find((d) => d.code === "budget/detail")?.params?.["reduced"],
    )
      .split(",")
      .map((e) => e.split(":")[0]);
    expect(reduced.at(-1)).toBe("n05");
    expect(new Set(reduced).size).toBe(12);
    expect(countLayerElements(built.model.layers)).toBeLessThanOrEqual(ELEMENT_BUDGET);
  });

  test("a caller override of open on a focus target is still stepped down when the budget needs it", () => {
    const huge: Parts = { far: 1, near: 12, open: 1500 };
    const scene = sceneOf(1, "n01");
    const built = buildModelWithDiagnostics({
      ...inputs(scene, stub(huge)),
      lodOverrides: new Map<string, DetailLod>([["n01", "open"]]),
    });
    expect(lodsOf(built.model.scene)["n01"]).not.toBe("open");
    expect(built.diagnostics.map((d) => d.code)).toContain("budget/detail");
    expect(countLayerElements(built.model.layers)).toBeLessThanOrEqual(ELEMENT_BUDGET);
  });

  test("a caller override below the resolved level is never raised", () => {
    const built = buildModelWithDiagnostics({
      ...inputs(sceneOf(12), stub(STUB)),
      lodOverrides: new Map<string, DetailLod>([["n12", "far"]]),
    });
    expect(lodsOf(built.model.scene)["n12"]).toBe("far");
  });

  test("the final SVG stays within the budget, and two runs give identical bytes", async () => {
    const scene = sceneOf(12, "n05");
    const a = await renderWith(scene, stub(STUB));
    const b = await renderWith(scene, stub(STUB));
    const svg = String(a.outputs[0]?.data);
    expect(countElements(svg)).toBeLessThanOrEqual(ELEMENT_BUDGET);
    expect(a.diagnostics.map((d) => d.code)).toContain("budget/detail");
    expect(a.diagnostics.map((d) => d.code)).not.toContain("budget/elements");
    expect(svg).toBe(String(b.outputs[0]?.data));
  });

  test("many flows: layers under 5000 but the emitted SVG over, and the guard lowers detail until the SVG fits", async () => {
    const parts: Parts = { far: 1, near: 12, open: 94 };
    const scene = busyScene(12, 80);
    const layers: number[] = [];
    const r = await renderWith(scene, stub(parts), (n) => layers.push(n));
    // the setup: the lowest-cost build the guard can accept by layers alone is still over once emitted
    const unguarded = buildModelWithDiagnostics(inputs(scene, stub(parts)));
    const raw = countLayerElements(unguarded.model.layers);
    expect(raw).toBeLessThanOrEqual(ELEMENT_BUDGET);
    expect(raw).toBeGreaterThan(fastAcceptLimit(scene));
    const svg = String(r.outputs[0]?.data);
    expect(countElements(svg)).toBeLessThanOrEqual(ELEMENT_BUDGET);
    expect(r.diagnostics.map((d) => d.code)).toContain("budget/detail");
    expect(r.diagnostics.map((d) => d.code)).not.toContain("budget/elements");
  });

  test("the same many-flow scene without the guard's help would be over budget when emitted", async () => {
    const parts: Parts = { far: 1, near: 12, open: 94 };
    const scene = busyScene(12, 80);
    const model = buildModelWithDiagnostics(inputs(scene, stub(parts))).model;
    const svg = emit(
      model,
      createAnimator().animate(model, { speed: 1, motion: "smil", mode: "loop" }),
      {
        font: "system",
      },
    );
    expect(countElements(svg)).toBeGreaterThan(ELEMENT_BUDGET);
  });
});
