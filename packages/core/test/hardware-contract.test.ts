import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import type {
  DcPack,
  HardwareModels,
  HardwareTokens,
  SceneAssembly,
  SceneGraph,
  ScenePart,
} from "../src/contracts/index.js";
import { createAnimator } from "../src/anim/index.js";
import { emit } from "../src/emit/index.js";
import { exportOutputs, rasterize } from "../src/export/index.js";
import { mayDrawHardware } from "../src/internal.js";
import { optimize } from "../src/optimize/index.js";
import { createRender, defaultIdPrefix, type RenderDeps } from "../src/render/index.js";
import { loadBalancerScene } from "./fixtures/scene.js";
import { fixtureTheme } from "./fixtures/theme.js";

const EXAMPLES = join(__dirname, "../../../examples");
const examples = readdirSync(EXAMPLES).filter(
  (f) => f.endsWith(".cosmo.json") && !/dc-hall|hall-to|gpu-inference/.test(f),
);

const emptyHardware: HardwareModels = {
  nodeTypes: [],
  dcTypes: [],
  envelope: () => undefined,
  build: () => undefined,
};
const stubDc = (hardware?: HardwareModels): DcPack => ({
  registry: { get: () => undefined, list: () => [] },
  buildScene: () =>
    ({
      objects: [],
      groups: [],
      edges: [],
      cables: [],
      bounds: { origin: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 } },
      diagnostics: [],
    }) as never,
  ...(hardware ? { hardware } : {}),
});

describe("DcPack.hardware contract", () => {
  test("a hardware member listing no types changes no existing fixture", async () => {
    const { render } = await import("../src/render/index.js");
    expect(examples.length).toBeGreaterThan(3);
    let rendered = 0;
    for (const f of examples) {
      const spec = JSON.parse(readFileSync(join(EXAMPLES, f), "utf8")) as unknown;
      const opts = { theme: fixtureTheme(), font: "system", outputs: ["static"] } as const;
      const a = await render(spec, { ...opts, dc: stubDc() });
      const b = await render(spec, { ...opts, dc: stubDc(emptyHardware) });
      expect(b.outputs.map((o) => o.data)).toEqual(a.outputs.map((o) => o.data));
      if (a.outputs.length > 0) rendered++;
    }
    // the ones that need packs or images fail the same way with and without the stub
    expect(rendered).toBeGreaterThan(5);
  });
});

const HW = (top: string): HardwareTokens => ({
  chassis: {
    top,
    lit: "#1f1f1f",
    shade: "#171717",
    deep: "#0c0c0c",
    bevel: "#3a3a3a",
    ink: "#8d8d8d",
  },
  subject: { top: "#e9e9e9", front: "#b9b9b9", side: "#5a5a5a", deep: "#7d7d7d" },
  slot: "#181818",
  hole: "#333333",
  screw: "#6a6a6a",
  rule: "#9a9a9a",
  ledOn: "#2ee6c8",
  ledOff: "#6b6b6b",
});

const part = (extra: Partial<ScenePart> = {}): ScenePart => ({
  id: "p",
  primitive: "cube",
  box: { origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 0.5 } },
  tone: "base",
  ...extra,
});

const withParts = (parts: ScenePart[]): SceneGraph => {
  const s = loadBalancerScene();
  return { ...s, objects: s.objects.map((o, i) => (i === 0 ? { ...o, parts } : o)) };
};

const assemblyWith = (material: boolean): SceneAssembly => {
  const prim = {
    id: "a",
    kind: "box",
    box: { origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 } },
    tone: "base",
    ...(material ? { material: "chassis" } : {}),
  };
  const leaf = {
    path: "asm/x",
    id: "x",
    kind: "leaf",
    children: [],
    geometry: { primitives: [prim] },
  };
  return { id: "asm", root: { path: "asm", id: "asm", kind: "sub", children: [leaf] } } as never;
};

describe("mayDrawHardware", () => {
  test("false for a scene with no hardware-capable content", () => {
    expect(mayDrawHardware(loadBalancerScene())).toBe(false);
    expect(mayDrawHardware(withParts([part()]))).toBe(false);
  });
  test("true for a hardware object, a material part, a material child, an assembly material", () => {
    const s = loadBalancerScene();
    const hw = { type: "server", lod: "far", turned: false, level: "auto" } as const;
    expect(
      mayDrawHardware({ ...s, objects: s.objects.map((o, i) => (i ? o : { ...o, hardware: hw })) }),
    ).toBe(true);
    expect(mayDrawHardware(withParts([part({ material: "chassis" })]))).toBe(true);
    expect(
      mayDrawHardware(withParts([part({ children: [part({ id: "c", material: "subject" })] })])),
    ).toBe(true);
    const asm = (m: boolean) =>
      ({
        ...s,
        assemblies: {
          assemblies: [assemblyWith(m)],
          boards: [],
          plan: [],
          images: [],
          credits: [],
        },
      }) as SceneGraph;
    expect(mayDrawHardware(asm(true))).toBe(true);
    expect(mayDrawHardware(asm(false))).toBe(false);
    // close-up instances are not in `assemblies.assemblies`, but draw hardware classes too
    const lvl = (m: boolean) =>
      ({
        ...s,
        assemblies: {
          assemblies: [],
          boards: [],
          plan: [],
          images: [],
          credits: [],
          levels: [{ path: "asm", assembly: assemblyWith(m) }],
        },
      }) as unknown as SceneGraph;
    expect(mayDrawHardware(lvl(true))).toBe(true);
    expect(mayDrawHardware(lvl(false))).toBe(false);
  });
});

describe("hardware id hash", () => {
  const deps = (scene: SceneGraph): RenderDeps => ({
    validate: (s) => ({ valid: true, spec: s as never, diagnostics: [] }),
    buildScene: () => scene,
    createAnimator,
    exportOutputs,
    rasterize,
    emit,
    optimize,
  });
  const prefixOf = async (scene: SceneGraph, top: string) => {
    const r = await createRender(deps(scene))(
      { meta: { version: "1" }, nodes: [{ id: "a", type: "server" }] },
      { theme: { ...fixtureTheme(), hardware: HW(top) }, font: "system", outputs: ["static"] },
    );
    return /pc-[0-9a-f]{8}/.exec(String(r.outputs[0]?.data))?.[0];
  };

  test("a material part without a hardware object still hashes the hardware tones", async () => {
    const scene = withParts([part({ material: "chassis" })]);
    const a = await prefixOf(scene, "#2b2b2b");
    const b = await prefixOf(scene, "#3c3c3c");
    expect(a).toBeDefined();
    expect(a).not.toBe(b);
  });

  test("a scene without hardware-capable content keeps today's prefix", async () => {
    const scene = loadBalancerScene();
    expect(await prefixOf(scene, "#2b2b2b")).toBe(await prefixOf(scene, "#3c3c3c"));
    const spec = { meta: { version: "1" }, nodes: [{ id: "a", type: "server" }] };
    const base = { font: "system", speed: 1, optimize: true } as const;
    const theme = { ...fixtureTheme(), hardware: HW("#2b2b2b") };
    expect(await prefixOf(scene, "#2b2b2b")).toBe(
      defaultIdPrefix(spec, { ...base, theme: fixtureTheme() }),
    );
    void theme;
  });
});
