import { describe, expect, it, vi } from "vitest";
import type { PartShapeDef } from "@platformcosmo/core";

vi.mock("@platformcosmo/parts-base", () => {
  const mk = (id: string, w: number): PartShapeDef =>
    ({
      id,
      defaults: {},
      build: () => ({
        primitives: [
          {
            id: "p",
            kind: "box",
            box: { origin: { x: 0, y: 0, z: 0 }, size: { x: w, y: 10, z: 10 } },
            tone: "base",
            material: "chassis",
            features: [
              { kind: "led", face: "left", role: "led", rect: { u: 1, v: 2, w: 2, h: 2 } },
            ],
          },
        ],
        bounds: { origin: { x: 0, y: 0, z: 0 }, size: { x: w, y: 10, z: 10 } },
        depthBox: { origin: { x: 0, y: 0, z: 0 }, size: { x: w, y: 10, z: 10 } },
        solid: true,
      }),
    }) as unknown as PartShapeDef;
  const sided = mk("sided", 20);
  const base = sided.build;
  (sided as { build: PartShapeDef["build"] }).build = (...a) => {
    const g = base(...a);
    const p = g.primitives[0]!;
    return {
      ...g,
      primitives: [
        {
          ...p,
          features: [{ kind: "led", face: "right", role: "led", rect: { u: 1, v: 2, w: 2, h: 2 } }],
        },
      ],
    } as typeof g;
  };
  return { hwShapes: [mk("fake", 20), mk("big", 30), sided] };
});

const { ModelKit } = await import("../src/models/kit.js");
const { dcPack } = await import("../src/index.js");
const { ctxBox, request } = await import("./model-helpers.js");

const kitFor = (turned: boolean) =>
  new ModelKit(
    request("gpu-node", ctxBox(2, 2, 0.75), { turned }),
    dcPack.hardware!.envelope("gpu")!,
  );

describe("shape()", () => {
  it("a primitive larger than the shape box throws, naming the shape", () => {
    expect(() => kitFor(false).shape("ram", "big", [0, 0, 0], [20, 10, 10], {})).toThrow(
      "kit: part ram.p leaves sub ram",
    );
  });

  it("keeps its led exactly once, on world left, turned or not", () => {
    for (const turned of [false, true]) {
      const parts = kitFor(turned).shape("ram", "fake", [100, 100, 10], [20, 10, 10], {}).done();
      const fs = parts[0]!.children!.flatMap((c) => c.features ?? []);
      expect(fs).toHaveLength(1);
      expect(fs[0]).toMatchObject({ kind: "led", face: "left", role: "led" });
    }
  });

  it("a right-face feature moves to the visible left side when turned, u mirrored", () => {
    const at = (turned: boolean) =>
      kitFor(turned).shape("ram", "sided", [100, 100, 10], [20, 12, 10], {}).done()[0]!
        .children![0]!.features![0]!;
    const sy = 2 / 820;
    expect(at(false)).toMatchObject({ face: "right", kind: "led" });
    expect(at(false).rect.u).toBeCloseTo(1 * sy, 9);
    // size y is 10 (the primitive): u' = 10 - 1 - 2 = 7
    expect(at(true)).toMatchObject({ face: "right", kind: "led" });
    expect(at(true).rect.u).toBeCloseTo(7 * sy, 9);
  });
});
