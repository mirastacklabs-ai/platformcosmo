import { describe, expect, it } from "vitest";
import type { FaceFeature, ScenePart } from "@platformcosmo/core";
import { craftLint } from "@platformcosmo/core/internal";
import { dcPack } from "../src/index.js";
import { ModelKit, primitiveToKitPart } from "../src/models/kit.js";
import { hardwareModels } from "../src/models/index.js";
import { deviceDefs } from "../src/components/devices.js";
import { equipmentDefs } from "../src/components/equipment.js";
import { ctxBox, expectDisjoint, inside, request } from "./model-helpers.js";

const hw = dcPack.hardware!;
// far models exist for every DC type, though only those with a near model are drawn
const allDcTypes = [...deviceDefs, ...equipmentDefs].map((d) => d.type);
const featuresOf = (parts: readonly ScenePart[]): FaceFeature[] =>
  parts.flatMap((p) => [
    ...(p.features ?? []),
    ...(p.children ?? []).flatMap((c) => c.features ?? []),
  ]);
const kitFor = (turned = false, box = ctxBox(2, 2, 0.75)) => {
  const r = request("gpu-node", box, { turned });
  return new ModelKit(r, hw.envelope("gpu")!);
};

describe("dcPack.hardware", () => {
  it("is wired and lists the node types", () => {
    expect(hw).toBe(hardwareModels);
    expect(hw.nodeTypes).toEqual(["gpu", "inference-server"]);
    expect(hw.dcTypes).toEqual(["gpu-node"]); // only types with a near model draw it
  });

  it("envelopes: DC types, and node types take their DC type's", () => {
    expect(hw.envelope("server-2u")).toEqual({ widthMm: 540, depthMm: 780, heightMm: 2 * 44.45 });
    expect(hw.envelope("ups")).toEqual({ widthMm: 800, depthMm: 1000, heightMm: 1900 });
    expect(hw.envelope("gpu")).toEqual(hw.envelope("gpu-node"));
    expect(hw.envelope("inference-server")).toEqual(hw.envelope("gpu-node"));
    expect(hw.envelope("server")).toEqual(hw.envelope("server-2u"));
    expect(hw.envelope("switch")).toEqual(hw.envelope("switch-tor"));
    expect(hw.envelope("storage")).toEqual(hw.envelope("storage-shelf"));
    expect(hw.envelope("nope")).toBeUndefined();
  });

  it("unknown type builds nothing", () => {
    expect(hw.build(request("nope", ctxBox(1, 1, 1)))).toBeUndefined();
  });

  it("scale: sx = box.x / width, heightMm from the box, u in rack units", () => {
    const k = kitFor();
    expect((k as unknown as { sx: number }).sx).toBe(2 / 540);
    expect(k.heightMm).toBe(202.5);
    expect(k.u).toBe(4);
    expect(new ModelKit(request("blank", ctxBox(1, 1, 0.01)), hw.envelope("blank")!).u).toBe(1);
  });

  for (const turned of [false, true]) {
    describe(`far models, turned=${turned}`, () => {
      for (const type of [...allDcTypes, ...hw.nodeTypes]) {
        const box = ctxBox(1.2, 1.7, 0.9, 3, -2, 0.5);
        const parts = hw.build(request(type, box, { turned }))!;

        it(`${type}: inside the box, disjoint, craft-clean, one led`, () => {
          expect(parts.length).toBeGreaterThan(0);
          for (const p of parts) expect(inside(p.box, box)).toBe(true);
          expectDisjoint(parts);
          expect(craftLint(parts, "far")).toEqual([]);
          const fs = featuresOf(parts);
          expect(fs.filter((f) => f.role === "led")).toHaveLength(1);
          expect(fs.filter((f) => f.kind === "seam").length).toBeLessThanOrEqual(2);
          for (const p of parts) expect(p.id.startsWith(`${type}.`)).toBe(true);
        });
      }
    });
  }

  it("two builds are deep-equal", () => {
    const r = request("storage-flash", ctxBox(1, 1.4, 0.5), { turned: true });
    expect(hw.build(r)).toEqual(hw.build(r));
  });

  it("an unavailable level falls back to the next lower one", () => {
    const far = hw.build(request("switch-tor", ctxBox(1, 1, 0.5), { lod: "far" }));
    expect(hw.build(request("switch-tor", ctxBox(1, 1, 0.5), { lod: "near" }))).toEqual(far);
    expect(hw.build(request("switch-tor", ctxBox(1, 1, 0.5), { lod: "open" }))).toEqual(far);
  });
});

describe("Review Focus 1: turned devices draw their rear on the visible face", () => {
  const feats = (turned: boolean) => {
    const k = kitFor(turned);
    k.part("a", [0, 0, 0], [540, 100, 100], { material: "chassis" });
    k.feature("a", "front", { kind: "inset", role: "slot", rectMm: [10, 10, 50, 20] });
    k.feature("a", "rear", { kind: "inset", role: "slot", rectMm: [10, 10, 50, 20] });
    k.feature("a", "right", { kind: "inset", role: "slot", rectMm: [10, 10, 30, 20] });
    k.feature("a", "left", { kind: "inset", role: "slot", rectMm: [10, 10, 30, 20] });
    return k.done()[0]!.features!.map((f) => f.face);
  };

  it("not turned: front -> left, right -> right, rear and left dropped", () => {
    expect(feats(false)).toEqual(["left", "right"]);
  });

  it("turned: rear -> left, left -> right, front and right dropped", () => {
    expect(feats(true)).toEqual(["left", "right"]);
  });

  it("the far model's LED keeps its role and is on the world left face either way", () => {
    for (const turned of [false, true]) {
      const parts = hw.build(request("server-2u", ctxBox(1, 1, 0.3), { turned }))!;
      const leds = featuresOf(parts).filter((f) => f.role === "led");
      expect(leds).toHaveLength(1);
      expect(leds[0]!.face).toBe("left");
      expect(featuresOf(parts).every((f) => f.face === "left")).toBe(true);
    }
  });

  it("a half turn mirrors geometry and the top face", () => {
    const build = (turned: boolean) => {
      const k = kitFor(turned, ctxBox(2, 2, 0.75));
      k.part("a", [0, 0, 0], [100, 200, 50], { material: "chassis" });
      k.part("b", [440, 300, 0], [100, 480, 50], {});
      k.feature("a", "top", { kind: "inset", role: "slot", rectMm: [10, 20, 30, 40] });
      return k.done();
    };
    const t = build(true);
    const a = t.find((p) => p.id.endsWith(".a"))!;
    const b = t.find((p) => p.id.endsWith(".b"))!;
    expect(a.box.origin.x).toBeCloseTo((440 / 540) * 2, 6);
    expect(b.box.origin.x).toBeCloseTo(0, 6);
    expect(a.features![0]!.rect.u).toBeCloseTo((100 - 10 - 30) * (2 / 540), 6);
    expect(a.features![0]!.rect.v).toBeCloseTo(
      (200 - 20 - 40) * (2 / hw.envelope("gpu")!.depthMm),
      6,
    );
  });
});

describe("kit parts", () => {
  it("rejects a part outside the envelope and duplicate ids", () => {
    const k = kitFor();
    expect(() => k.part("a", [0, 0, 0], [541, 10, 10])).toThrow(/leaves the envelope/);
    k.part("a", [0, 0, 0], [10, 10, 10]);
    expect(() => k.part("a", [0, 0, 0], [10, 10, 10])).toThrow(/duplicate/);
  });

  it("screws are 0.5 x bevel across", () => {
    const k = kitFor();
    k.part("a", [0, 0, 0], [100, 100, 100], { material: "chassis", bevelMm: 4 });
    k.feature("a", "front", { kind: "screw", role: "screw", rectMm: [10, 10, 99, 99] });
    const r = k.done()[0]!.features![0]!.rect;
    expect(r.w).toBeCloseTo(2 * (2 / 540), 8);
    expect(r.h).toBeCloseTo(2 * (2 / 540), 8);
  });

  it("done() sorts back to front", () => {
    const k = kitFor();
    k.part("front", [0, 400, 0], [100, 100, 100]);
    k.part("back", [0, 0, 0], [100, 100, 100]);
    expect(k.done().map((p) => p.id)).toEqual(["gpu-node.back", "gpu-node.front"]);
  });
});

describe("sub()", () => {
  it("throws when the parent carries decor", () => {
    for (const o of [
      { material: "chassis" as const },
      { tone: "base" as const },
      { bevelMm: 1 },
      { fins: { axis: "x" as const, count: 3, baseMm: 1, thickness: 0.5 } },
      { primitive: "slab" as const },
    ]) {
      const k = kitFor();
      expect(() => k.sub("g", [0, 0, 0], [100, 100, 100], o, () => {})).toThrow(
        "kit: sub g parent carries decor",
      );
    }
  });

  it("a valid sub is a group whose children sit inside it and pass craft lint", () => {
    const k = kitFor();
    k.sub("g", [10, 10, 0], [200, 200, 100], { shareKey: "s", group: "grp" }, (kk) => {
      kk.part("c1", [10, 10, 0], [50, 50, 50], { material: "chassis" });
      kk.part("c2", [100, 100, 0], [50, 50, 50], { material: "chassis" });
      kk.feature("c1", "front", { kind: "inset", role: "slot", rectMm: [5, 5, 20, 20] });
    });
    const parts = k.done();
    expect(parts).toHaveLength(1);
    const g = parts[0]!;
    expect(g.children).toHaveLength(2);
    expect(g.material).toBeUndefined();
    expect(g.shareKey).toBe("s");
    expect(g.group).toBe("grp");
    const rules = craftLint(parts, "far").map((i) => i.rule);
    expect(rules).not.toContain("outside-envelope");
    expect(rules).not.toContain("group-decor");
  });

  it("rejects features on a group, nested subs and empty subs", () => {
    const k = kitFor();
    k.sub("g", [0, 0, 0], [100, 100, 100], {}, (kk) => {
      kk.part("c", [0, 0, 0], [10, 10, 10]);
      expect(() => kk.sub("h", [0, 0, 0], [10, 10, 10], {}, () => {})).toThrow(/nested/);
    });
    expect(() =>
      k.feature("g", "front", { kind: "inset", role: "slot", rectMm: [0, 0, 1, 1] }),
    ).toThrow(/group/);
    expect(() => kitFor().sub("e", [0, 0, 0], [10, 10, 10], {}, () => {})).toThrow(/no children/);
  });
});

describe("shape()", () => {
  it("builds an hw: shape as group children inside the envelope", () => {
    const k = kitFor();
    k.shape("ram", "dimm", [100, 100, 10], [133.35, 4, 31.25], { shareKey: "dimm" });
    const parts = k.done();
    expect(parts).toHaveLength(1);
    expect(parts[0]!.children!.length).toBeGreaterThan(5);
    expect(parts[0]!.children!.every((c) => c.id.startsWith("gpu-node.ram."))).toBe(true);
    expect(craftLint(parts, "far").filter((i) => i.rule === "outside-envelope")).toEqual([]);
  });

  it("throws on decor and on an unknown shape", () => {
    expect(() => kitFor().shape("x", "dimm", [0, 0, 0], [10, 10, 10], { tone: "base" })).toThrow(
      "kit: shape x parent carries decor",
    );
    expect(() => kitFor().shape("x", "nope", [0, 0, 0], [10, 10, 10], {})).toThrow(/unknown hw/);
  });

  it("primitiveToKitPart maps solids and drops what a ScenePart cannot draw", () => {
    const base = { id: "p", box: ctxBox(1, 2, 3), tone: "metal" as const };
    expect(primitiveToKitPart({ ...base, kind: "box" })?.part.primitive).toBe("cube");
    expect(primitiveToKitPart({ ...base, kind: "plate" })?.part.primitive).toBe("slab");
    expect(primitiveToKitPart({ ...base, kind: "prism" })?.part.primitive).toBe("hex-prism");
    expect(primitiveToKitPart({ ...base, kind: "cylinder", axis: "z" })?.part.primitive).toBe(
      "cylinder",
    );
    for (const kind of ["wedge", "card", "shaft", "stud", "ring", "tray", "sprite"] as const) {
      expect(primitiveToKitPart({ ...base, kind })).toBeUndefined();
    }
    expect(primitiveToKitPart({ ...base, kind: "cylinder", axis: "y" })).toBeUndefined();
    const f = primitiveToKitPart({
      ...base,
      kind: "box",
      material: "chassis",
      bevel: 1,
      features: [{ kind: "inset", face: "left", role: "slot", rect: { u: 1, v: 2, w: 3, h: 4 } }],
    })!;
    expect(f.part).toMatchObject({ material: "chassis", bevelMm: 1, tone: "metal" });
    expect(f.features).toEqual([
      { side: "front", feature: { kind: "inset", role: "slot", rectMm: [1, 2, 3, 4] } },
    ]);
  });
});

describe("sub bounds", () => {
  it("a sub child outside its parent throws; within epsilon passes", () => {
    expect(() =>
      kitFor().sub("g", [0, 0, 0], [50, 50, 50], {}, (kk) => {
        kk.part("c", [40, 0, 0], [50, 10, 10]);
      }),
    ).toThrow("kit: part c leaves sub g");
    expect(() =>
      kitFor().sub("g", [0, 0, 0], [50, 50, 50], {}, (kk) => {
        kk.part("c", [0, 0, 0], [50 + 1e-9, 50, 50]);
      }),
    ).not.toThrow();
  });
});
