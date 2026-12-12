// Hardware detail, task 18: DC slot devices and equipment draw the hardware models.
import { readFileSync } from "node:fs";
import type { Box3, PlatformCosmoSpec, SceneAssemblyNode, ScenePart } from "@platformcosmo/core";
import { describe, expect, it } from "vitest";
import { dcPack } from "../src/index.js";
import { bareRegistry, registry } from "../src/registry.js";
import { estimateDcElements } from "../src/scene.js";
import { dcShapes, flattenParts, partsGeometry } from "../src/shapes.js";
import { hardwareModels } from "../src/models/index.js";
import { inside } from "./model-helpers.js";

const example = (name: string): PlatformCosmoSpec =>
  JSON.parse(
    readFileSync(new URL(`../../../examples/${name}.cosmo.json`, import.meta.url), "utf8"),
  ) as PlatformCosmoSpec;

const hall = example("dc-hall");
const fragment = dcPack.buildScene(hall);
const objectOf = (id: string) => fragment.objects.find((o) => o.id === id)!;
const hwObjects = fragment.objects.filter((o) => o.hardware !== undefined);

describe("component ports and bounds (snapshot taken before the models were wired)", () => {
  for (const def of registry.list()) {
    it(`${def.type}: ports and bounds are unchanged`, () => {
      const built = def.build(def.defaults, { id: def.type, state: "healthy" });
      expect({ ports: built.ports, bounds: built.bounds }).toMatchSnapshot();
    });
  }

  it("the registry's build returns the model at near inside the bare bounds", () => {
    for (const def of registry.list()) {
      if (!hardwareModels.dcTypes.includes(def.type)) continue;
      const ctx = { id: def.type, state: "healthy" as const };
      const bare = bareRegistry.get(def.type)!.build(def.defaults, ctx);
      const built = def.build(def.defaults, ctx);
      expect(built.bounds, def.type).toEqual(bare.bounds);
      expect(built.ports, def.type).toEqual(bare.ports);
      expect(
        built.parts.every(
          (p) =>
            (p.id.startsWith(`${def.type}.`) && p.material !== undefined) ||
            p.children !== undefined,
        ),
        def.type,
      ).toBe(true);
      expect(
        built.parts.every((p) => inside(p.box, bare.bounds, 1e-6)),
        def.type,
      ).toBe(true);
    }
  });

  it("gpu-node builds its near model: bays, fans and a label, more than the far chassis", () => {
    const built = registry.get("gpu-node")!.build(registry.get("gpu-node")!.defaults, {
      id: "g",
      state: "healthy",
    });
    expect(built.parts.length).toBeGreaterThan(10);
    expect(built.parts.some((p) => p.group === "fan-wall")).toBe(true);
  });
});

describe("dc-hall objects", () => {
  it("only the gpu node (the one type with a near model) is hardware, at far in a hall", () => {
    expect(hwObjects.map((o) => o.id)).toEqual(["rack-a1/gpu"]);
    const o = objectOf("rack-a1/gpu");
    expect(o.hardware).toEqual({ type: "gpu-node", lod: "far", turned: false, level: "auto" });
    expect(o.parts!.every((p) => inside(p.box, o.box, 1e-6))).toBe(true);
    // far keeps the accent: one chassis in the subject material
    expect(o.parts!.map((p) => p.material)).toEqual(["subject"]);
  });

  it("every other device, the equipment and the racks keep their 1.1 drawing", () => {
    for (const o of fragment.objects.filter((x) => x.id !== "rack-a1/gpu")) {
      expect(o.hardware, o.id).toBeUndefined();
      expect(
        o.parts?.some((p) => p.material !== undefined),
        o.id,
      ).toBeFalsy();
    }
    expect(objectOf("crah-1").parts!.length).toBeGreaterThan(3);
  });

  it("a rack-only spec (no rows or aisles) starts at near", () => {
    const f = dcPack.buildScene({
      meta: { version: "1" },
      racks: [{ id: "r", slots: [{ id: "g", at: 4, size: 4, type: "gpu-node" }] }],
    } as unknown as PlatformCosmoSpec);
    const g = f.objects.find((o) => o.id === "r/g")!;
    expect(g.hardware).toEqual({ type: "gpu-node", lod: "near", turned: false, level: "auto" });
    expect(g.parts!.length).toBeGreaterThan(10);
  });

  it("ports and bounds come from the component, as before", () => {
    const bare = bareRegistry.get("gpu-node")!;
    const dev = bare.build({ ...bare.defaults, heightU: 4 }, { id: "x", state: "healthy" });
    const o = objectOf("rack-a1/gpu");
    expect(Object.keys(o.ports!).sort()).toEqual(dev.ports.map((p) => p.id).sort());
    expect(o.box.size.x).toBeCloseTo(dev.bounds.size.x, 6);
    expect(o.box.size.y).toBeCloseTo(dev.bounds.size.y, 6);
    expect(o.box.size.z).toBeCloseTo(dev.bounds.size.z, 6);
  });
});

describe("devices in a mirrored row are turned", () => {
  // the cold aisle makes row B face the viewer's -y side: its racks are the half-turned ones
  const two = {
    meta: { version: "1" },
    racks: ["a", "b"].map((id) => ({
      id,
      slots: [{ id: "g", at: 4, size: 4, type: "gpu-node" }],
    })),
    rows: [
      { id: "row-a", members: ["a"] },
      { id: "row-b", members: ["b"] },
    ],
    aisles: [{ id: "cold", kind: "cold", rows: ["row-a", "row-b"] }],
  } as unknown as PlatformCosmoSpec;
  const f2 = dcPack.buildScene(two);
  const gpu = (r: string) => f2.objects.find((o) => o.id === `${r}/g`)!;

  it("row B's gpu node is turned, row A's is not", () => {
    expect(gpu("a").hardware!.turned).toBe(false);
    expect(gpu("b").hardware!.turned).toBe(true);
  });

  it("turned parts are the model built turned in the same box", () => {
    const o = gpu("b");
    const same = (turned: boolean) =>
      hardwareModels.build({ type: o.type, box: o.box, turned, lod: "far", state: o.state });
    expect(o.parts).toEqual(same(true));
  });

  it("the rear features land on world left when turned: ports and PSUs, not bays", () => {
    const gpuBox: Box3 = {
      origin: { x: 0, y: 0, z: 0 },
      size: { x: 0.9, y: 1.3, z: 0.34 },
    };
    const left = (turned: boolean) =>
      hardwareModels
        .build({ type: "gpu-node", box: gpuBox, turned, lod: "near", state: "healthy" })!
        .flatMap((p) => [
          ...(p.features ?? []),
          ...(p.children ?? []).flatMap((c) => c.features ?? []),
        ])
        .filter((f) => f.face === "left");
    const kinds = (turned: boolean) =>
      new Set(left(turned).map((f) => (f.kind === "port" ? `port:${f.port}` : f.kind)));
    expect(
      kinds(true).has("port:power") || [...kinds(true)].some((k) => k.startsWith("port:")),
    ).toBe(true);
    expect([...kinds(false)].some((k) => k.startsWith("port:"))).toBe(false);
    expect(kinds(true)).not.toEqual(kinds(false));
  });
});

describe("estimateDcElements", () => {
  const part = (id: string, o: Partial<ScenePart> = {}): ScenePart => ({
    id,
    primitive: "cube",
    tone: "base",
    box: { origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 } },
    ...o,
  });
  const frag = (parts: ScenePart[]) =>
    ({
      objects: [{ id: "a", parts }],
      groups: [],
      edges: [],
    }) as unknown as Parameters<typeof estimateDcElements>[0];
  const feat = {
    kind: "seam",
    face: "left",
    role: "rule",
    rect: { u: 0, v: 0, w: 1, h: 0 },
    along: "u",
  } as const;

  it("adds one per face feature and counts a group by its children", () => {
    const plain = estimateDcElements(frag([part("p")]));
    expect(plain).toBe(2 + 3);
    expect(estimateDcElements(frag([part("p", { features: [feat, feat] })]))).toBe(plain + 2);
    const group = part("g", { children: [part("c1", { features: [feat] }), part("c2")] });
    expect(estimateDcElements(frag([group]))).toBe(2 + (3 + 1) + 3);
  });

  it("stays above what dc-hall renders", () => {
    expect(estimateDcElements(fragment)).toBeGreaterThan(500);
  });
});

describe("dc: shapes and assembly leaves draw the model", () => {
  it("partsGeometry flattens groups and carries material, bevel, features and fins", () => {
    const gpu = registry.get("gpu-node")!.build(registry.get("gpu-node")!.defaults, {
      id: "g",
      state: "healthy",
    });
    const flat = flattenParts(gpu.parts);
    expect(flat.every((p) => p.children === undefined)).toBe(true);
    const geo = partsGeometry(gpu.parts);
    expect(geo.primitives.length).toBe(flat.length);
    expect(geo.primitives.some((p) => p.material !== undefined)).toBe(true);
    expect(geo.primitives.some((p) => (p.features?.length ?? 0) > 0)).toBe(true);
    expect(geo.primitives.some((p) => p.bevel !== undefined && p.bevel > 0)).toBe(true);
    // in mm: the 4U chassis is about 19 inches wide
    expect(geo.bounds.size.x).toBeGreaterThan(400);
    const shape = dcShapes.find((s) => s.id === "gpu-node")!;
    const built = shape.build({}, {
      size: shape.defaultSize,
      units: "mm",
      axis: "z",
      tone: "base",
      state: "healthy",
    } as Parameters<typeof shape.build>[1]);
    expect(built.primitives.some((p) => (p.features?.length ?? 0) > 0)).toBe(true);
  });

  it("assembly mode: a near gpu node is flattened leaves with decor, unique ids", () => {
    const spec = {
      meta: { version: "1" },
      racks: [{ id: "r", slots: [{ id: "g", at: 4, size: 4, type: "gpu-node" }] }],
      steps: [{ assembly: [{ explode: "r" }] }],
    } as unknown as PlatformCosmoSpec;
    const f = dcPack.buildScene(spec);
    const built = dcPack.buildAssembly!(spec, "r", f, {});
    const nodes = new Map<string, SceneAssemblyNode>();
    const walk = (n: SceneAssemblyNode): void => {
      nodes.set(n.path, n);
      for (const c of n.children ?? []) walk(c);
    };
    walk(built.assembly!.root);
    const leaves = built.assembly!.leaves.map((p) => nodes.get(p)!);
    const gpu = leaves.filter((l) => l.path.startsWith("r/g/"));
    expect(gpu.length).toBeGreaterThan(15);
    expect(new Set(gpu.map((l) => l.path)).size).toBe(gpu.length);
    expect(gpu.some((l) => l.path === "r/g/chassis" || l.path === "r/g/body")).toBe(true);
    expect(
      gpu.filter((l) => l.geometry?.primitives[0]?.material !== undefined).length,
    ).toBeGreaterThan(10);
  });
});
