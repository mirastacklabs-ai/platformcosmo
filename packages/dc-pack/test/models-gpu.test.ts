import { describe, expect, it } from "vitest";
import type { Box3, DetailLod, FaceFeature, ScenePart } from "@platformcosmo/core";
import { craftLint } from "@platformcosmo/core/internal";
import { dcPack } from "../src/index.js";
import { gpuNode } from "../src/models/gpu.js";
import { mm, uToWorld } from "../src/units.js";
import { ctxBox, expectDisjoint, inside, request } from "./model-helpers.js";

const hw = dcPack.hardware!;

const ARCH = ctxBox(2, 2, 0.75);
const DC4U = ctxBox(mm(540), mm(820), uToWorld(4), 3.1, -2.2, 0.4);
const BOXES: readonly (readonly [string, Box3])[] = [
  ["arch", ARCH],
  ["dc4u", DC4U],
];

const walk = (ps: readonly ScenePart[]): ScenePart[] =>
  ps.flatMap((p) => [p, ...(p.children ?? [])]);
const featuresOf = (ps: readonly ScenePart[]): FaceFeature[] =>
  walk(ps).flatMap((p) => p.features ?? []);
const build = (lod: DetailLod, box: Box3, turned = false, type = "gpu-node") =>
  hw.build(request(type, box, { lod, turned }))!;
const countBy = (xs: readonly string[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const x of xs) out[x] = (out[x] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** Counts that describe a model: parts per level, features by kind, subjects, shared defs, fins. */
function summarize(parts: readonly ScenePart[]) {
  const all = walk(parts);
  const kids = parts.flatMap((p) => p.children ?? []);
  const shared = parts.filter((p) => p.shareKey !== undefined);
  return {
    topLevel: parts.length,
    groups: parts.filter((p) => (p.children?.length ?? 0) > 0).length,
    children: kids.length,
    features: countBy(featuresOf(parts).map((f) => f.kind)),
    subjectGroups: [
      ...new Set(all.filter((p) => p.material === "subject").map((p) => p.group ?? p.id)),
    ].sort(),
    shared: countBy(shared.map((p) => p.shareKey!)),
    finsPerSharedPart: shared
      .map((p) => (p.children ?? []).filter((c) => c.fins !== undefined).length)
      .filter((n) => n > 0)
      .slice(0, 1),
    finCounts: [...new Set(all.filter((p) => p.fins).map((p) => p.fins!.count))].sort(
      (a, b) => a - b,
    ),
  };
}

describe("gpuNode", () => {
  it("is the gpu-node model with all three levels", () => {
    expect(gpuNode.dcTypes).toEqual(["gpu-node"]);
    expect(gpuNode.nodeTypes).toEqual(["gpu", "inference-server"]);
    expect(gpuNode.lods).toEqual(["far", "near", "open"]);
  });

  it("node types build the same parts as the DC type, under their own id prefix", () => {
    const dc = build("near", ARCH);
    const node = build("near", ARCH, false, "gpu");
    expect(node.map((p) => p.id.replace(/^gpu\./, ""))).toEqual(
      dc.map((p) => p.id.replace(/^gpu-node\./, "")),
    );
  });

  it("far is unchanged by the new levels", () => {
    const far = build("far", ARCH);
    expect(far).toHaveLength(1);
    expect(far[0]!.id).toBe("gpu-node.chassis");
  });
});

for (const lod of ["near", "open"] as const) {
  describe(`gpu node at ${lod}`, () => {
    for (const [name, box] of BOXES) {
      for (const turned of [false, true]) {
        it(`${name}, turned=${turned}: inside the box, disjoint, craft-clean`, () => {
          const parts = build(lod, box, turned);
          expect(parts.length).toBeGreaterThan(8);
          for (const p of walk(parts)) expect(inside(p.box, box), p.id).toBe(true);
          // Edges are rounded to 1e-9 in world space, so touching parts need a wider tolerance.
          expectDisjoint(parts, 1e-6);
          expect(craftLint(parts, lod)).toEqual([]);
          for (const p of walk(parts)) expect(p.id.startsWith("gpu-node.")).toBe(true);
        });
      }
    }

    it("two builds are deep-equal", () => {
      expect(build(lod, ARCH, true)).toEqual(build(lod, ARCH, true));
    });

    it("summary", () => {
      expect(summarize(build(lod, ARCH))).toMatchSnapshot();
      expect(summarize(build(lod, DC4U, true))).toMatchSnapshot("dc4u turned");
    });
  });
}

describe("near", () => {
  const parts = build("near", ARCH);

  it("the subject is the fan wall: six grilles", () => {
    expect(summarize(parts).subjectGroups).toEqual(["fan-wall"]);
    const wall = parts.filter((p) => p.group === "fan-wall");
    expect(wall).toHaveLength(6);
    for (const p of wall) {
      expect(p.material).toBe("subject");
      expect((p.features ?? []).filter((f) => f.kind === "grille-round")).toHaveLength(1);
    }
  });

  it("eight shared drive bays with activity LEDs, no led role inside them", () => {
    const bays = parts.filter((p) => p.shareKey === "gpu-node.near.bay");
    expect(bays).toHaveLength(8);
    for (const b of bays) {
      const fs = featuresOf([b]);
      expect(fs.filter((f) => f.kind === "bay" && f.role === "led-on")).toHaveLength(1);
      expect(fs.some((f) => f.role === "led")).toBe(false);
    }
  });

  it("rack ears carry a handle and two screws each", () => {
    for (const side of ["l", "r"]) {
      const ear = parts.find((p) => p.id === `gpu-node.ear-${side}`)!;
      const kinds = (ear.features ?? []).map((f) => f.kind);
      expect(kinds.filter((k) => k === "handle")).toHaveLength(1);
      expect(kinds.filter((k) => k === "screw")).toHaveLength(2);
    }
  });

  it("one status LED and a label plate on the front, lid seams and vents on top", () => {
    const fs = featuresOf(parts);
    expect(fs.filter((f) => f.role === "led")).toHaveLength(1);
    expect(fs.filter((f) => f.kind === "plate" && f.face === "left")).toHaveLength(1);
    const top = fs.filter((f) => f.face === "top");
    expect(top.filter((f) => f.kind === "seam").length).toBeGreaterThanOrEqual(2);
    expect(top.filter((f) => f.kind === "slots").length).toBeGreaterThanOrEqual(1);
    expect(fs.filter((f) => f.face === "right" && f.kind === "slots").length).toBeGreaterThan(0);
  });

  it("turned: the rear shows its PSUs and ports instead of the front", () => {
    const fs = featuresOf(build("near", ARCH, true));
    expect(fs.filter((f) => f.kind === "port").length).toBeGreaterThanOrEqual(4);
    expect(fs.filter((f) => f.kind === "bay")).toHaveLength(0);
    expect(fs.filter((f) => f.role === "led")).toHaveLength(1);
  });
});

describe("open", () => {
  const parts = build("open", ARCH);
  const byPrefix = (p: string) => parts.filter((x) => x.id.startsWith(`gpu-node.${p}`));

  it("the subject is the GPU modules: 8 shared modules, one fin block each", () => {
    expect(summarize(parts).subjectGroups).toEqual(["gpu-modules"]);
    const mods = parts.filter((p) => p.shareKey === "gpu-node.open.gpu-module");
    expect(mods).toHaveLength(8);
    for (const m of mods) {
      const fins = (m.children ?? []).filter((c) => c.fins !== undefined);
      expect(fins).toHaveLength(1);
      expect(fins[0]!.fins!.count).toBeGreaterThanOrEqual(16);
      expect(fins[0]!.material).toBe("subject");
      expect(m.material).toBeUndefined();
      for (const c of m.children!) expect(c.group).toBe("gpu-modules");
      expect(featuresOf([m]).some((f) => f.role === "led")).toBe(false);
    }
  });

  it("shared modules are identical up to translation", () => {
    const rel = (m: ScenePart) =>
      (m.children ?? []).map((c) => ({
        id: c.id.split(".").pop(),
        o: [0, 1, 2].map(
          (i) =>
            [c.box.origin.x, c.box.origin.y, c.box.origin.z][i]! -
            [m.box.origin.x, m.box.origin.y, m.box.origin.z][i]!,
        ),
        s: c.box.size,
        fins: c.fins,
      }));
    const mods = parts.filter((p) => p.shareKey === "gpu-node.open.gpu-module");
    const first = JSON.stringify(rel(mods[0]!), (_, v: unknown) =>
      typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v,
    );
    for (const m of mods) {
      expect(
        JSON.stringify(rel(m), (_, v: unknown) =>
          typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v,
        ),
      ).toBe(first);
    }
  });

  it("holds 4 switch chips with fin blocks, 6 fans, 16 DIMMs, 2 risers, 2 PSUs", () => {
    const chips = byPrefix("switch-");
    expect(chips).toHaveLength(4);
    for (const c of chips) expect(c.children!.some((x) => x.fins !== undefined)).toBe(true);
    expect(byPrefix("fan-")).toHaveLength(6);
    expect(byPrefix("dimm-")).toHaveLength(16);
    expect(byPrefix("riser-")).toHaveLength(2);
    expect(byPrefix("psu-")).toHaveLength(2);
  });

  it("each fan keeps a visible rotor grille", () => {
    for (const turned of [false, true]) {
      const fans = build("open", ARCH, turned).filter((p) => p.id.startsWith("gpu-node.fan-"));
      for (const f of fans) {
        expect(featuresOf([f]).filter((x) => x.kind === "grille-round")).toHaveLength(1);
      }
    }
  });

  it("PSUs sit at the rear, the fan wall in front of the GPU tray", () => {
    const y = (id: string) => parts.find((p) => p.id === id)!.box.origin.y;
    // The front is +y: rear parts have the smallest y.
    expect(y("gpu-node.psu-0")).toBeLessThan(y("gpu-node.gpu-0"));
    expect(y("gpu-node.gpu-0")).toBeLessThan(y("gpu-node.fan-0"));
  });
});
