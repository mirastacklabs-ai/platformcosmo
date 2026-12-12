import { describe, expect, test } from "vitest";
import { BARE_FACE_MAX_TILES2, craftLint } from "../src/internal.js";
import type { FaceFeature, ScenePart } from "../src/contracts/index.js";

const box = { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 1, z: 0.75 } };

function feat(f: Partial<FaceFeature> & { rect: FaceFeature["rect"] }): FaceFeature {
  return { face: "left", kind: "inset", role: "deep", ...f } as FaceFeature;
}

function part(id: string, features: FaceFeature[], extra: Partial<ScenePart> = {}): ScenePart {
  return {
    id,
    primitive: "box",
    box,
    tone: "neutral",
    material: "chassis",
    features,
    ...extra,
  } as ScenePart;
}

/** A part that draws nothing of its own: no material (what a group parent must be). */
function parent(id: string, extra: Partial<ScenePart>): ScenePart {
  const p: { -readonly [K in keyof ScenePart]?: ScenePart[K] } = part(id, [], extra);
  delete p.material;
  delete p.features;
  return p as ScenePart;
}

/** Features on all three faces so no face is bare. */
const cover = (rect = { u: 0.2, v: 0.2, w: 0.4, h: 0.2 }): FaceFeature[] => [
  feat({ face: "left", rect }),
  feat({ face: "right", rect: { u: 0.2, v: 0.2, w: 0.3, h: 0.2 } }),
  feat({ face: "top", rect: { u: 0.2, v: 0.2, w: 0.3, h: 0.2 } }),
];

const rules = (parts: ScenePart[], lod: "far" | "near" | "open" = "near") =>
  craftLint(parts, lod).map((i) => i.rule);

describe("craftLint", () => {
  test("a clean model gives no issues", () => {
    expect(craftLint([part("a", cover(), { group: "g", material: "subject" })], "near")).toEqual(
      [],
    );
  });

  test("outside-face", () => {
    const f = [...cover(), feat({ rect: { u: 1.8, v: 0.5, w: 0.4, h: 0.1 } })];
    expect(rules([part("a", f, { material: "subject", group: "g" })])).toEqual(["outside-face"]);
  });

  test("overlap, and nest inside is allowed", () => {
    const outer = feat({ rect: { u: 0.6, v: 0.1, w: 0.8, h: 0.5 } });
    const inner = feat({ kind: "bay", rect: { u: 0.7, v: 0.2, w: 0.3, h: 0.2 }, nest: true });
    const over = feat({ rect: { u: 1.2, v: 0.3, w: 0.5, h: 0.2 } });
    const subj = { material: "subject", group: "g" } as const;
    expect(rules([part("a", [...cover(), outer, inner], subj)])).toEqual([]);
    expect(rules([part("a", [...cover(), outer, over], subj)])).toEqual(["overlap"]);
    const noNest = feat({ kind: "bay", rect: { u: 0.7, v: 0.2, w: 0.3, h: 0.2 } });
    expect(rules([part("a", [...cover(), outer, noNest], subj)])).toEqual(["overlap"]);
  });

  test("loose-line: seam endpoints and ticks", () => {
    const subj = { material: "subject", group: "g" } as const;
    const loose = feat({ kind: "seam", along: "u", rect: { u: 0.3, v: 0.6, w: 0.5, h: 0 } });
    expect(rules([part("a", [...cover(), loose], subj)])).toEqual(["loose-line", "loose-line"]);
    const faded = feat({
      kind: "seam",
      along: "u",
      fadeEnd: true,
      rect: { u: 0, v: 0.6, w: 0.5, h: 0 },
    });
    expect(rules([part("a", [...cover(), faded], subj)])).toEqual([]);
    const edge = feat({ kind: "seam", along: "u", rect: { u: 0, v: 0.6, w: 2, h: 0 } });
    expect(rules([part("a", [...cover(), edge], subj)])).toEqual([]);
    const ticks = feat({
      kind: "ticks",
      minor: 0.25,
      majorEvery: 2,
      rect: { u: 1, v: 0.3, w: 0.5, h: 0.2 },
    });
    expect(rules([part("a", [...cover(), ticks], subj)])).toEqual(["loose-line"]);
    const topEdge = { ...ticks, rect: { u: 1, v: 0.55, w: 0.5, h: 0.2 } } as FaceFeature;
    expect(rules([part("a", [...cover(), topEdge], subj)])).toEqual([]);
  });

  test("loose-line: touching another feature is enough", () => {
    const subj = { material: "subject", group: "g" } as const;
    const block = feat({ rect: { u: 1, v: 0.5, w: 0.3, h: 0.2 } });
    const seam = feat({ kind: "seam", along: "u", rect: { u: 1.3, v: 0.6, w: 0.5, h: 0 } });
    // Start abuts the block; only the far end is loose.
    expect(rules([part("a", [...cover(), block, seam], subj)])).toEqual(["loose-line"]);
    const ticks = feat({
      kind: "ticks",
      minor: 0.25,
      majorEvery: 2,
      rect: { u: 1, v: 0.1, w: 0.3, h: 0.2 },
    });
    const above = feat({ rect: { u: 1, v: 0.3, w: 0.3, h: 0.2 } });
    expect(rules([part("a", [...cover(), above, ticks], subj)])).toEqual([]);
  });

  test("loose-line: seam along v", () => {
    const subj = { material: "subject", group: "g" } as const;
    const loose = feat({ kind: "seam", along: "v", rect: { u: 1, v: 0.1, w: 0, h: 0.4 } });
    expect(rules([part("a", [...cover(), loose], subj)])).toEqual(["loose-line", "loose-line"]);
    const full = feat({ kind: "seam", along: "v", rect: { u: 1, v: 0, w: 0, h: 0.75 } });
    expect(rules([part("a", [...cover(), full], subj)])).toEqual([]);
  });

  test("nest must be on the later feature and fully inside the earlier", () => {
    const subj = { material: "subject", group: "g" } as const;
    const outer = feat({ rect: { u: 0.6, v: 0.1, w: 0.8, h: 0.5 } });
    const straddle = feat({
      kind: "bay",
      rect: { u: 1.2, v: 0.2, w: 0.4, h: 0.2 },
      nest: true,
    });
    expect(rules([part("a", [...cover(), outer, straddle], subj)])).toEqual(["overlap"]);
    const inner = feat({ kind: "bay", rect: { u: 0.7, v: 0.2, w: 0.3, h: 0.2 } });
    const nestedOuter = feat({ rect: { u: 0.6, v: 0.1, w: 0.8, h: 0.5 }, nest: true });
    expect(rules([part("a", [...cover(), inner, nestedOuter], subj)])).toEqual(["overlap"]);
  });

  test("bare-face at near only", () => {
    const subj = { material: "subject", group: "g" } as const;
    const bare = part("a", [], subj);
    expect(BARE_FACE_MAX_TILES2).toBe(0.12);
    expect(rules([bare], "far")).toEqual([]);
    expect(rules([bare], "near")).toEqual(["bare-face", "bare-face", "bare-face"]);
  });

  test("subject-count", () => {
    const a = part("a", cover(), { material: "subject", group: "g1" });
    const b = part("b", cover(), { material: "subject", group: "g2" });
    expect(rules([a, b], "near")).toEqual(["subject-count"]);
    expect(rules([a, b], "far")).toEqual(["subject-count"]);
    expect(rules([a], "far")).toEqual([]);
    expect(rules([part("c", cover())], "near")).toEqual(["subject-count"]);
    expect(rules([part("c", cover())], "far")).toEqual([]);
  });

  test("issues are sorted by part, then rule", () => {
    const out = craftLint([part("b", []), part("a", [])], "near");
    expect(out.map((i) => `${i.part}:${i.rule}`)).toEqual([
      "(model):subject-count",
      "a:bare-face",
      "a:bare-face",
      "a:bare-face",
      "b:bare-face",
      "b:bare-face",
      "b:bare-face",
    ]);
  });

  test("subject-count counts a subject child", () => {
    const gpu = (kidGroup?: string): ScenePart =>
      parent("gpu", {
        children: [
          part("die", cover(), {
            material: "subject",
            ...(kidGroup ? { group: kidGroup } : {}),
          }),
          part("pcb", cover()),
        ],
      });
    expect(rules([gpu()], "open")).toEqual([]);
    const two = [gpu("g1"), { ...gpu("g2"), id: "gpu2" }];
    const out = craftLint(two, "open").filter((i) => i.rule === "subject-count");
    expect(out).toHaveLength(1);
    const split = parent("gpu", {
      children: [
        part("d1", cover(), { material: "subject", group: "g1" }),
        part("d2", cover(), { material: "subject", group: "g2" }),
      ],
    });
    expect(rules([split], "open")).toEqual(["subject-count"]);
  });

  describe("group parents draw nothing", () => {
    const kidBox = { origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 0.5 } };
    const kid = () => part("k", cover(), { box: kidBox });
    const group = (extra: Partial<ScenePart>): ScenePart => {
      const g = parent("g", { children: [kid()] });
      return { ...g, ...extra };
    };

    test("group-decor: material, features or fins on a parent", () => {
      const out = (g: ScenePart) =>
        craftLint([g, part("s", cover(), { material: "subject" })], "near")
          .filter((i) => i.rule === "group-decor")
          .map((i) => i.part);
      expect(out(group({}))).toEqual([]);
      expect(out(group({ material: "chassis" }))).toEqual(["g"]);
      expect(out(group({ features: cover() }))).toEqual(["g"]);
      expect(
        out(
          group({ fins: { axis: "x", count: 3, thickness: 0.05, gap: 0.05, base: 0.1 } as never }),
        ),
      ).toEqual(["g"]);
    });

    test("a group parent is no subject", () => {
      const g = group({ material: "subject", group: "g" });
      const subject = part("s", cover(), { material: "subject", group: "s" });
      // only "s" counts: one subject group at open, so no subject-count
      expect(rules([g, subject], "open")).toEqual(["group-decor"]);
    });

    test("a group parent's features raise neither outside-face nor bare-face", () => {
      const off = feat({ face: "left", rect: { u: 5, v: 5, w: 1, h: 1 } });
      const subject = part("s", cover(), { material: "subject" });
      const g = group({ features: [off] });
      expect(rules([g, subject], "near")).toEqual(["group-decor"]);
      const bare = group({ material: "chassis" });
      expect(rules([bare, subject], "near")).toEqual(["group-decor"]);
    });
  });

  test("outside-envelope: a child must lie inside its parent's box", () => {
    const kid = (id: string, o: { x: number; y: number; z: number }): ScenePart =>
      part(id, cover(), {
        material: "subject",
        group: "s",
        box: { origin: o, size: { x: 1, y: 1, z: 0.5 } },
      });
    const group = (kids: ScenePart[]): ScenePart =>
      parent("g", {
        group: "g",
        box: { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 1, z: 0.75 } },
        children: kids,
      });
    const ok = group([kid("a", { x: 0, y: 0, z: 0 }), kid("b", { x: 1, y: 0, z: 0.25 })]);
    expect(rules([ok], "open")).toEqual([]);
    const bad = group([kid("a", { x: 0, y: 0, z: 0 }), kid("b", { x: 1.5, y: 0, z: 0.25 })]);
    const out = craftLint([bad], "open");
    expect(out.map((i) => `${i.part}:${i.rule}`)).toEqual(["b:outside-envelope"]);
    // within the 1e-6 tolerance
    const edge = group([kid("a", { x: 1 + 5e-7, y: 0, z: 0 })]);
    expect(rules([edge], "open")).toEqual([]);
  });

  describe("fins", () => {
    const fins = { axis: "x", count: 4, base: 0.25, thickness: 0.5 } as const;
    const finned = (features: FaceFeature[], f: ScenePart["fins"] = fins): ScenePart =>
      part("hs", features, {
        primitive: "cube",
        fins: f,
        material: "subject",
        group: "g",
      });
    const slot = (v: number): FaceFeature =>
      feat({
        kind: "slots",
        role: "slot",
        cols: 1,
        rows: 1,
        round: false,
        rect: { u: 0.2, v, w: 0.5, h: 0.05 },
      } as never);

    test("a feature is checked against the base, not the whole box", () => {
      expect(rules([finned([slot(0.1)])], "near")).toEqual([]);
      // v 0.5 is inside the 0.75 box but above the 0.25 base
      expect(rules([finned([slot(0.5)])], "near")).toEqual(["outside-face"]);
    });

    test("a finned part never has a bare face", () => {
      expect(rules([finned([])], "near")).toEqual([]);
    });

    test("base 0 leaves no host: any feature is outside-face", () => {
      expect(rules([finned([slot(0.1)], { ...fins, base: 0 })], "near")).toEqual(["outside-face"]);
      expect(rules([finned([], { ...fins, base: 0 })], "near")).toEqual([]);
    });

    test("an invalid spec lints like no fins", () => {
      expect(rules([finned([], { ...fins, count: 0 })], "near")).toEqual([
        "bare-face",
        "bare-face",
        "bare-face",
      ]);
    });
  });
});
