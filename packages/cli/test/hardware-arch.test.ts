// Hardware detail, task 17: architecture nodes of a hardware type draw the hardware model.
import { readFileSync } from "node:fs";
import * as core from "@platformcosmo/core";
import { dcPack } from "@platformcosmo/dc-pack";
import { themeRegistry } from "@platformcosmo/themes";
import { describe, expect, test } from "vitest";
import { zoomFor } from "../../core/src/anim/timeline.js";
import { lodZoom } from "../../core/src/render/model.js";
import { autoLod, objectZoom } from "../../core/src/scene/lod.js";
import { defaultDeps } from "../src/index.js";

const deps = defaultDeps();
const icons = deps.core.createIconResolver(deps.bundledPacks, deps.core.sanitizeSvg);
const theme = themeRegistry.get("light")!;
const noHardware = { ...dcPack, hardware: undefined };

type Spec = Record<string, unknown>;
const spec = (nodes: Spec[], extra: Spec = {}): core.PlatformCosmoSpec =>
  ({ meta: { version: "1", title: "T" }, nodes, ...extra }) as unknown as core.PlatformCosmoSpec;

const sceneOf = (s: core.PlatformCosmoSpec) => core.buildScene(s, { dc: dcPack, icons });
const modelOf = (s: core.PlatformCosmoSpec, extra: Partial<core.ModelInputs> = {}) =>
  core.buildModel({
    scene: sceneOf(s),
    theme,
    font: "system",
    prefix: "pc-t",
    icons,
    hardware: dcPack.hardware,
    ...extra,
  } as core.ModelInputs);

const svgOf = async (s: core.PlatformCosmoSpec, dc: core.DcPack): Promise<string> => {
  const r = await core.render(s, { dc, icons, themes: themeRegistry, outputs: ["animated"] });
  expect(r.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  return String(r.outputs[0]!.data);
};

const objectGroup = (m: core.RenderModel, id: string): core.SvgNode | undefined => {
  const find = (nodes: readonly core.SvgNode[]): core.SvgNode | undefined => {
    for (const n of nodes) {
      if (typeof n !== "object" || n === null || !("tag" in n)) continue;
      if (n.attrs?.["id"] === m.ids.object(id)) return n;
      const hit = find(n.children ?? []);
      if (hit) return hit;
    }
    return undefined;
  };
  return find(m.layers.objects);
};
const has = (n: core.SvgNode | undefined, needle: string): boolean =>
  JSON.stringify(n).includes(needle);

describe("architecture hardware nodes", () => {
  test("a gpu node without an icon is a hardware node", () => {
    const o = sceneOf(spec([{ id: "g", type: "gpu" }])).objects[0]!;
    expect(o.hardware).toEqual({ type: "gpu", lod: "near", turned: false, level: "auto" });
    expect(o.box.size.z).toBe(0.75);
    expect(o.parts!.length).toBeGreaterThan(10);
    const m = modelOf(spec([{ id: "g", type: "gpu" }]));
    expect(has(objectGroup(m, "g"), "pc-t-icon")).toBe(false);
    expect(has(objectGroup(m, "g"), "pc-t-plate")).toBe(false);
  });

  test("height follows the envelope, never under 0.75", () => {
    const z = (size: string) =>
      sceneOf(spec([{ id: "g", type: "gpu", size }])).objects[0]!.box.size.z;
    expect([z("sm"), z("md"), z("lg")]).toEqual([0.75, 0.75, 0.99]);
  });

  test("an explicit icon, a vm and a spec without hardware render byte-identically", async () => {
    const specs = [
      spec([{ id: "g", type: "gpu", icon: "cosmo:gpu" }]),
      spec([{ id: "s", type: "server", icon: "cosmo:server" }]),
      spec([{ id: "v", type: "vm", label: "VM" }]),
      // no near model yet: server (and switch, storage) stay icon cubes
      spec([{ id: "s", type: "server", label: "Server" }]),
      spec([
        { id: "a", type: "client" },
        { id: "b", type: "gateway" },
      ]),
    ];
    for (const s of specs) {
      const a = await svgOf(s, dcPack);
      const b = await svgOf(s, noHardware as core.DcPack);
      expect(a).toBe(b);
      expect(sceneOf(s).objects.every((o) => o.hardware === undefined)).toBe(true);
    }
  });

  test("only node types with a near model are hardware nodes", () => {
    expect(dcPack.hardware!.nodeTypes).toEqual(["gpu", "inference-server"]);
  });

  test("the fan wall shows the subject: no fill covers a fan's front face", async () => {
    const s = spec([{ id: "g", type: "gpu", size: "lg" }]);
    const fans = sceneOf(s).objects[0]!.parts!.filter((p) => p.group === "fan-wall");
    expect(fans).toHaveLength(6);
    for (const f of fans) {
      expect(f.material).toBe("subject");
      const feats = f.features ?? [];
      const grille = feats.find((x) => x.kind === "grille-round")!;
      expect(grille).toBeDefined();
      // structure: the rotor grille sits straight on the subject face, with no hole, slot or
      // deep inset on its face (a pixel-level "not covered" check is not practical in an SVG)
      expect(feats.filter((x) => x.face === grille.face).map((x) => x.kind)).toEqual([
        "grille-round",
      ]);
    }
    const svg = await svgOf(s, dcPack);
    expect(svg).toContain("h-subject-lit");
    // visibly accent: the subject face tone is a saturated colour, not a grey
    const hex = /subject-front:#([0-9a-f]{6})/.exec(svg)?.[1];
    expect(hex).toBeDefined();
    const ch = [0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16));
    expect(Math.max(...ch) - Math.min(...ch)).toBeGreaterThan(40);
  });

  test("lodOverrides far draws the plate and the far parts", () => {
    const s = spec([{ id: "gpu-1", type: "gpu" }]);
    const near = modelOf(s);
    const far = modelOf(s, { lodOverrides: new Map([["gpu-1", "far"]]) });
    expect(far.scene.objects[0]!.hardware!.lod).toBe("far");
    expect(has(objectGroup(far, "gpu-1"), "pc-t-plate")).toBe(true);
    expect(has(objectGroup(far, "gpu-1"), "pc-t-icon")).toBe(true);
    expect(far.scene.objects[0]!.parts!.length).toBeLessThan(near.scene.objects[0]!.parts!.length);
  });

  test("gpu-inference-cluster draws near for all four GPU nodes", () => {
    const file = new URL("../../../examples/gpu-inference-cluster.cosmo.json", import.meta.url);
    const m = modelOf(JSON.parse(readFileSync(file, "utf8")) as core.PlatformCosmoSpec);
    const hw = m.scene.objects.filter((o) => o.hardware !== undefined);
    expect(hw.map((o) => o.id).sort()).toEqual(["gpu-1", "gpu-2", "infer-1", "infer-2"]);
    expect(hw.every((o) => o.hardware!.lod === "near")).toBe(true);
  });

  test("the label anchor is the top of the 0.75-tile box silhouette", () => {
    const m = modelOf(spec([{ id: "g", type: "gpu", label: "GPU" }]));
    const box = m.scene.objects[0]!.box;
    expect(box.size.z).toBe(0.75);
    expect(m.anchors["g"]!.top.y).toBe(core.projectBoxBounds(m.projection, box).y);
  });

  test("an open override renders with shared defs and one gpu-module def", () => {
    const m = modelOf(spec([{ id: "g", type: "gpu" }]), {
      lodOverrides: new Map([["g", "open"]]),
    });
    expect(m.scene.objects[0]!.hardware!.lod).toBe("open");
    let svg = "";
    expect(() => {
      svg = core.emit(m, { css: "", defs: [], layers: {}, duration: 0 }, { font: "system" });
    }).not.toThrow(/shared def .* missing/);
    expect(svg.match(/id="[^"]*gpu-node\.open\.gpu-module[^"]*"/g) ?? []).toHaveLength(1);
  });

  test("the zoom that picks the level is the zoom the renderer applies to a focus step", () => {
    const s = spec(
      [
        { id: "g", type: "gpu" },
        { id: "h", type: "gpu" },
      ],
      { steps: [{ duration: 3, focus: "g" }] },
    );
    const m = modelOf(s);
    const src = m as unknown as Parameters<typeof lodZoom>[0];
    const step = m.scene.timeline[0]!;
    const applied = zoomFor(src, step)?.scale ?? 1;
    const box = m.scene.objects.find((o) => o.id === "g")!.box;
    expect(applied).toBeGreaterThan(1);
    expect(Math.abs(lodZoom(src, box, step.index) - applied)).toBeLessThan(1e-9);
    expect(Math.abs(lodZoom(src, box) - applied)).toBeLessThan(1e-9);
    // the bare projected bounds ratio is not what the viewer sees
    const bare = objectZoom(box, m.scene, m.projection, step.index);
    expect(Math.abs(bare - applied)).toBeGreaterThan(1e-3);
  });

  // Today only architecture nodes carry hardware, and those are never `far` by size alone, so the
  // zoom-driven levels are exercised on a node shrunk below the far/near edge (0.5 tiles): far at
  // zoom 1, near once step 2 zooms in on it.
  const shrunk = (edge: number): core.SceneGraph => {
    const sc = sceneOf(
      spec(
        [
          { id: "g", type: "gpu" },
          { id: "h", type: "gpu" },
        ],
        { steps: [{ duration: 3 }, { duration: 3, focus: "g" }] },
      ),
    );
    const box = (b: core.Box3): core.Box3 => ({ ...b, size: { ...b.size, x: edge, y: edge } });
    return {
      ...sc,
      objects: sc.objects.map((o) => (o.id === "g" ? { ...o, box: box(o.box) } : o)),
      focusTargets: { ...sc.focusTargets, g: box(sc.focusTargets["g"]!) },
    };
  };
  const build = (edge: number) =>
    core.buildModel({
      scene: shrunk(edge),
      theme,
      font: "system",
      prefix: "pc-t",
      icons,
      hardware: dcPack.hardware,
    } as core.ModelInputs);
  const lodOf = (m: core.RenderModel, id = "g") =>
    m.scene.objects.find((o) => o.id === id)!.hardware!.lod;
  const ORDER = { far: 0, near: 1, open: 2 } as const;
  const emit = (m: core.RenderModel) =>
    core.emit(m, { css: "", defs: [], layers: {}, duration: 0 }, { font: "system" });

  test("withVariant -sNN draws each step at the level its own camera shows", () => {
    const m = build(0.3);
    const s1 = core.withVariant(m, "-s01");
    const s2 = core.withVariant(m, "-s02");
    expect(lodOf(s1)).toBe("far");
    expect(lodOf(s2)).toBe("near");
    const parts = (x: core.RenderModel) => x.scene.objects.find((o) => o.id === "g")!.parts;
    expect(parts(s2)).not.toEqual(parts(s1));
  });

  test("the level ratchet settles: deterministic, stable, never below the final zoom's level", () => {
    for (let edge = 0.2; edge <= 0.6; edge += 0.02) {
      const a = build(edge);
      expect(emit(a)).toBe(emit(build(edge)));
      const box = a.scene.objects.find((o) => o.id === "g")!.box;
      const zoom = lodZoom(a as unknown as Parameters<typeof lodZoom>[0], box);
      expect(ORDER[lodOf(a)]).toBeGreaterThanOrEqual(ORDER[autoLod(box.size.x, zoom, "arch")]);
      // the other node is untouched by the shrunk one
      expect(lodOf(a, "h")).toBe("near");
    }
  });
});
