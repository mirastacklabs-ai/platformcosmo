// Hardware detail, task 18: DC slots and equipment draw the models, at the level each step shows.
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "@platformcosmo/core";
import { dcPack } from "@platformcosmo/dc-pack";
import { themeRegistry } from "@platformcosmo/themes";
import { describe, expect, test } from "vitest";
import { lodZoom } from "../../core/src/render/model.js";
import { defaultDeps, run } from "../src/index.js";

const deps = defaultDeps();
const icons = deps.core.createIconResolver(deps.bundledPacks, deps.core.sanitizeSvg);
const theme = themeRegistry.get("light")!;

const example = (name: string): core.PlatformCosmoSpec =>
  JSON.parse(
    readFileSync(new URL(`../../../examples/${name}.cosmo.json`, import.meta.url), "utf8"),
  ) as core.PlatformCosmoSpec;

const modelOf = (s: core.PlatformCosmoSpec, extra: Partial<core.ModelInputs> = {}) =>
  core.buildModel({
    scene: core.buildScene(s, { dc: dcPack, icons }),
    theme,
    font: "system",
    prefix: "pc-t",
    icons,
    hardware: dcPack.hardware,
    spec: s,
    ...extra,
  } as core.ModelInputs);

const objectOf = (m: core.RenderModel, id: string) => m.scene.objects.find((o) => o.id === id)!;
const stepOf = (m: core.RenderModel, focus: string): number =>
  m.scene.timeline.find((t) => t.focus === focus)!.index;

describe("dc-hall hardware levels", () => {
  const hall = example("dc-hall");

  test("only the gpu node is hardware (the one type with a near model), at far in a hall", () => {
    const sc = core.buildScene(hall, { dc: dcPack, icons });
    const hw = sc.objects.filter((o) => o.hardware !== undefined);
    expect(hw.map((o) => o.id)).toEqual(["rack-a1/gpu"]);
    expect(hw[0]!.hardware).toEqual({ type: "gpu-node", lod: "far", turned: false, level: "auto" });
    expect(sc.objects.find((o) => o.id === "crah-1")!.hardware).toBeUndefined();
  });

  test("rack-a1/gpu resolves to near (zoom 3 gives 2.7 tiles); a slot no step zooms on stays far", () => {
    const m = modelOf(hall);
    const gpu = objectOf(m, "rack-a1/gpu");
    expect(gpu.hardware!.lod).toBe("near");
    expect(gpu.box.size.x * 3).toBeCloseTo(2.7, 1);
  });

  test("a step draws the node at the level its own camera shows", () => {
    const m = modelOf(hall);
    // step 1 is the whole hall: the node is far there; the gpu step (4) zooms to 3 and draws near
    const hallStep = core.withVariant(m, "-s01");
    const gpuStep = core.withVariant(m, `-s0${stepOf(m, "rack-a1/gpu")}`);
    expect(objectOf(hallStep, "rack-a1/gpu").hardware!.lod).toBe("far");
    expect(objectOf(gpuStep, "rack-a1/gpu").hardware!.lod).toBe("near");
    const feats = (x: core.RenderModel) =>
      objectOf(x, "rack-a1/gpu").parts!.flatMap((p) => p.features ?? []).length;
    expect(feats(gpuStep)).toBeGreaterThan(feats(hallStep) + 10);
  });
});

describe("dc-hall through the real render path", () => {
  test("a step svg draws the gpu node's fan wall only where its camera shows it near", async () => {
    const r = await core.render(example("dc-hall"), {
      dc: dcPack,
      icons,
      themes: themeRegistry,
      outputs: ["steps"],
    });
    expect(r.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const fans = (name: string): number => {
      const svg = String(r.outputs.find((o) => o.path.endsWith(name))!.data);
      return (svg.match(/class="[^"]*h-subject[^"]*"/g) ?? []).length;
    };
    // step 1 is the whole hall (far); the gpu step zooms to 3x: six fans, three faces each
    expect(fans("step-01.svg")).toBe(3); // far: one chassis in the accent material, three faces
    expect(fans("step-04.svg")).toBe(18);
  });
});

describe("hall-to-heatsink: slot templates beat the built-in model", () => {
  test("the close-up draws the template's parts, the slot its model; untargeted racks draw the model", async () => {
    const out = await mkdtemp(join(tmpdir(), "pcosmo-h2h-"));
    try {
      const file = fileURLToPath(
        new URL("../../../examples/hall-to-heatsink.cosmo.json", import.meta.url),
      );
      const r = await run(["build", file, "-o", out, "--name", "h2h", "--packs-dir", out], {
        ...defaultDeps(),
        env: {},
      });
      expect(r.code, `${r.stdout}${r.stderr}`).toBe(0);
      const svg = await readFile(join(out, "h2h.svg"), "utf8");
      // the close-up level draws the template's parts; the slot in assembly mode its model's chassis
      for (const id of [
        "lv_r2.srv.closeup",
        "o_r2.srv.closeup.board.pci-1",
        "o_r2.srv.closeup.board.dimm-bank-1",
        "o_r2.srv.chassis",
      ]) {
        expect(svg).toContain(id);
      }
      // server-2u has no open model yet (task 20): nothing of the built-in `open` level is drawn
      expect(svg).not.toMatch(/server-2u\.open/);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
    // server-2u has no near model yet: the untargeted racks keep the 1.1 drawing
    const sc = core.buildScene(example("hall-to-heatsink"), { dc: dcPack, icons });
    const r1 = sc.objects.find((o) => o.id.startsWith("r1/"))!;
    expect(r1.hardware).toBeUndefined();
    expect(r1.parts!.map((p) => p.id)).toContain("chassis");
  });
});

describe("shared defs across a DC floor", () => {
  const rack = (id: string) => ({
    id,
    slots: [
      { id: "gpu", at: 10, size: 4, type: "gpu-node" },
      { id: "srv", at: 20, type: "server-2u" },
    ],
  });
  // two racks: more open GPU nodes would pass the element budget, and the guard would step them down
  const names = ["g1", "g2"];
  const floor = {
    meta: { version: "1", title: "T" },
    racks: names.map(rack),
    rows: [
      { id: "row-a", members: ["g1"] },
      { id: "row-b", members: ["g2"] },
    ],
    aisles: [{ id: "cold", kind: "cold", rows: ["row-a", "row-b"] }],
    // g2 is taken apart: the other racks stay static objects around it, in the same depth order
    steps: [
      { duration: 2 },
      { duration: 3, assembly: [{ explode: "g2" }], focus: "g2" },
      { duration: 2, assembly: [{ implode: "g2" }] },
    ],
  } as unknown as core.PlatformCosmoSpec;
  const open = new Map(names.map((n) => [`${n}/gpu`, "open"] as const));
  const model = () =>
    core.buildModel({
      scene: core.buildScene(floor, { dc: dcPack, icons }),
      theme,
      font: "system",
      prefix: "pc-t",
      icons,
      hardware: dcPack.hardware,
      spec: floor,
      lodOverrides: open,
    } as core.ModelInputs);
  const animated = (m: core.RenderModel) =>
    core.emit(m, core.createAnimator().animate(m, { speed: 1, motion: "smil", mode: "loop" }), {
      font: "system",
    });

  test("every shared id is hoisted exactly once and no <use> dangles", () => {
    const m = model();
    // the gpu node away from the exploded rack is a static open model; g2's is its leaves
    const draws = ["g1"].map((n) => objectOf(m, `${n}/gpu`).hardware!.lod);
    expect(draws).toEqual(["open"]);
    const variants = [
      animated(m),
      ...["-st", "-s01", "-s02", "-s03"].map((v) => emitVariant(m, v)),
    ];
    for (const svg of variants) {
      const used = new Set(
        [...svg.matchAll(/href="#([^"]*gpu-node\.open[^"]*)"/g)].map((x) => x[1]!),
      );
      expect(used.size).toBeGreaterThan(0);
      for (const id of used) {
        const defs = svg.match(new RegExp(`id="${id}"`, "g")) ?? [];
        expect(defs, id).toHaveLength(1);
      }
    }
  });

  const emitVariant = (m: core.RenderModel, v: string): string => {
    const x = core.withVariant(m, v);
    const mode =
      v === "-st"
        ? { mode: "frame" as const, time: 0 }
        : { mode: "step" as const, step: Number(v.slice(2)) };
    return core.emit(x, core.createAnimator().animate(x, { speed: 1, motion: "smil", ...mode }), {
      font: "system",
    });
  };

  test("near bays shared across four racks: one hoisted def per id, reused, none dangling", () => {
    const four = ["g1", "g2", "g3", "g4"];
    const hall = {
      ...floor,
      racks: four.map(rack),
      rows: [
        { id: "row-a", members: ["g1", "g2"] },
        { id: "row-b", members: ["g3", "g4"] },
      ],
    } as unknown as core.PlatformCosmoSpec;
    const m = core.buildModel({
      scene: core.buildScene(hall, { dc: dcPack, icons }),
      theme,
      font: "system",
      prefix: "pc-t",
      icons,
      hardware: dcPack.hardware,
      spec: hall,
      lodOverrides: new Map(four.map((n) => [`${n}/gpu`, "near"] as const)),
    } as core.ModelInputs);
    // near is under budget: the guard leaves the overrides alone
    // (g2 is taken apart in the steps, so its gpu node is its leaves)
    const lods = ["g1", "g3", "g4"].map((n) => objectOf(m, `${n}/gpu`).hardware!.lod);
    expect(lods).toEqual(["near", "near", "near"]);
    const variants = [
      animated(m),
      ...["-st", "-s01", "-s02", "-s03"].map((v) => emitVariant(m, v)),
    ];
    for (const svg of variants) {
      const uses = [...svg.matchAll(/<use [^>]*href="#([^"]+)"/g)].map((x) => x[1]!);
      expect(uses.length).toBeGreaterThan(0);
      const counts = new Map<string, number>();
      for (const id of uses) counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const id of counts.keys()) {
        expect(svg.match(new RegExp(`id="${id}"`, "g")) ?? [], id).toHaveLength(1);
      }
    }
    const used = new Map<string, number>();
    for (const x of animated(m).matchAll(/<use [^>]*href="#([^"]+)"/g))
      used.set(x[1]!, (used.get(x[1]!) ?? 0) + 1);
    expect(Math.max(...used.values())).toBeGreaterThan(1);
  });

  test("the shared open models are drawn once: one gpu-module def for all the nodes", () => {
    const svg = animated(model());
    const ids = new Set(
      [...svg.matchAll(/id="([^"]*gpu-node\.open\.gpu-module[^"]*)"/g)].map((x) => x[1]),
    );
    expect(ids.size).toBe(1);
    expect((svg.match(/id="[^"]*gpu-node\.open\.gpu-module[^"]*"/g) ?? []).length).toBe(1);
  });
});

describe("the level ratchet binds on a DC hall", () => {
  const hall = example("dc-hall");
  // A probe server at the hall's back corner, with an icon and a step that frames it from above
  // (an 8-tile-tall target). The far level draws the icon plate, which lifts the view box by
  // 25 px; the near level draws none. So the step zooms 1.51x at far and 1.44x at near, around
  // the hall's 1.5-tile edge for a 1.36-tile model: far, then near, then near's zoom is too low.
  const W = 1.36;
  const probeScene = (): core.SceneGraph => {
    const sc = core.buildScene(hall, { dc: dcPack, icons });
    const b = sc.bounds.origin;
    const box = { origin: { x: b.x, y: b.y, z: 0 }, size: { x: W, y: 0.9, z: 0.2 } };
    const parts = dcPack.hardware!.build({
      type: "server-2u",
      box,
      turned: false,
      lod: "far",
      state: "healthy",
    });
    const probe: core.SceneObject = {
      id: "probe",
      source: "dc",
      type: "server-2u",
      category: "dc",
      primitive: "cube",
      box,
      state: "healthy",
      ...(parts === undefined ? {} : { parts }),
      hardware: { type: "server-2u", lod: "far", turned: false, level: "auto" },
      icon: { ref: "cosmo:server", size: 40, anchor: { x: b.x + W / 2, y: b.y + 0.9, z: 0.1 } },
    };
    const last = sc.timeline[sc.timeline.length - 1]!;
    return {
      ...sc,
      objects: [...sc.objects, probe],
      focusTargets: { ...sc.focusTargets, zone: { ...box, size: { ...box.size, z: 8 } } },
      timeline: [...sc.timeline, { ...last, index: last.index + 1, focus: "zone" }],
    };
  };
  const build = (extra: Partial<core.ModelInputs> = {}) =>
    core.buildModel({
      scene: probeScene(),
      theme,
      font: "system",
      prefix: "pc-t",
      icons,
      hardware: dcPack.hardware,
      spec: hall,
      ...extra,
    } as core.ModelInputs);
  const emit = (m: core.RenderModel) =>
    core.emit(m, { css: "", defs: [], layers: {}, duration: 0 }, { font: "system" });
  const zoomOf = (m: core.RenderModel) =>
    lodZoom(m as unknown as Parameters<typeof lodZoom>[0], objectOf(m, "probe").box);

  test("the zoom at near sits below the near edge while at far it sits above it", () => {
    const far = build({ lodOverrides: new Map([["probe", "far"]]) });
    const near = build({ lodOverrides: new Map([["probe", "near"]]) });
    expect(W * zoomOf(far)).toBeGreaterThanOrEqual(1.5);
    expect(W * zoomOf(near)).toBeLessThan(1.5);
  });

  test("the level rises to near, stays there once its zoom drops, and two builds match", () => {
    const a = build();
    expect(objectOf(a, "probe").hardware!.lod).toBe("near");
    // the settled zoom alone would pick far: only the ratchet holds near
    expect(W * zoomOf(a)).toBeLessThan(1.5);
    expect(emit(a)).toBe(emit(build()));
  });
});
