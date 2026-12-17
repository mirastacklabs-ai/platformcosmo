// Replays every fixture recorded from the ORIGINAL anatomy kit (see kit-fixtures.gen.mjs) through
// the TypeScript port and asserts exact deep equality.
import { describe, expect, it } from "vitest";
import fixtures from "./kit-fixtures.json" with { type: "json" };
import * as kit from "../../src/figure/kit/index.js";

type Fn = (...args: unknown[]) => unknown;
type Case = { mod: string; fn: string; args: unknown[]; out: unknown };
const modules: Record<string, Record<string, unknown>> = {
  "iso-kit": kit.isoKit,
  lathe: kit.lathe,
  tube: kit.tube,
  audit: kit.audit,
};
// Same tagging as kit-fixtures.gen.mjs: NaN, +-Infinity, -0 and undefined survive the round trip.
const tagged = (_key: string, v: unknown) => {
  if (v === undefined) return { $undef: true };
  if (typeof v === "number") {
    if (Number.isNaN(v)) return { $num: "NaN" };
    if (v === Infinity) return { $num: "Infinity" };
    if (v === -Infinity) return { $num: "-Infinity" };
    if (Object.is(v, -0)) return { $num: "-0" };
  }
  return v;
};
const plain = (value: unknown) => JSON.parse(JSON.stringify(value, tagged));
// Inverse of `tagged`: rebuilds the exact input values from the stored fixture.
const revive = (value: unknown) =>
  JSON.parse(JSON.stringify(value), (_key, v) => {
    if (v && typeof v === "object" && "$num" in v) return Number(v.$num);
    if (v && typeof v === "object" && "$undef" in v) return undefined;
    return v;
  });

describe("anatomy kit parity", () => {
  const cases = fixtures.cases as Case[];
  it("has fixtures for every function the GPU build uses", () => {
    const needed: Record<string, string[]> = {
      "iso-kit":
        "slabOf sideSeam figureSvg cylinder ring planOutline insetPlan haloOf depthOf corners topTicks solidSvg sideMatrix roundedPlan pathOf lineSvg lineOnTop iso fitProjection fadedSvg faceTextSvg dotsSvg boxCorners".split(
          " ",
        ),
      lathe:
        "frameOf mul3 arcOf add3 viewOf tangentAlong solidOf scaleOf ribsOf pathLength frameAlong fillet disc".split(
          " ",
        ),
      tube: ["tubePieces", "tubeSvg"],
      audit: "slab tube solid settle recorder grounded disc cylinder audit".split(" "),
    };
    const covered = new Set(cases.map((c) => `${c.mod}.${c.fn}`));
    covered.add("audit.settle").add("audit.recorder").add("audit.audit"); // the scene fixture
    for (const [mod, names] of Object.entries(needed)) {
      for (const name of names) {
        expect(covered.has(`${mod}.${name}`), `${mod}.${name} has no fixture`).toBe(true);
        expect(typeof modules[mod]?.[name], `${mod}.${name} is not exported`).toBe("function");
      }
    }
  });

  it.each(cases.map((c, index) => [`${index} ${c.mod}.${c.fn}`, c] as const))("%s", (_name, c) => {
    const fn = modules[c.mod]?.[c.fn] as Fn;
    expect(plain(fn(...(revive(c.args) as unknown[])))).toStrictEqual(c.out);
  });

  it("recorder, settle and audit reproduce the scene", () => {
    const { audit } = kit;
    const scene = fixtures.scene as unknown as {
      projection: unknown;
      ops: Array<{
        op: string;
        ctor?: string;
        args?: unknown[];
        name: string;
        at?: number[];
        bias?: number;
        svg?: string;
        shapes?: number[];
        piece?: string;
        points?: unknown;
        r?: unknown;
        opts?: unknown;
      }>;
      out: Record<string, unknown>;
    };
    const P = revive(fixtures.projection);
    const R = audit.recorder(P);
    const made: unknown[] = [];
    for (const o of revive(scene.ops) as typeof scene.ops) {
      if (o.op === "solid")
        made.push(R.solid((audit as unknown as Record<string, Fn>)[o.ctor!]!(...o.args!)));
      else if (o.op === "put")
        R.put({
          name: R.nameFor(o.name),
          at: o.at,
          bias: o.bias,
          svg: o.svg,
          shapes: o.shapes!.map((i) => made[i]),
          piece: o.piece,
        });
      else if (o.op === "route") R.route(o.name, o.points, o.r, o.opts);
    }
    const settled = audit.settle(R, P);
    const result = audit.audit(R, P);
    expect(
      plain({
        items: R.items,
        solids: R.solids,
        tubes: R.tubes,
        routes: R.routes,
        names: [R.nameFor("probe"), R.nameFor("probe")],
        settled: {
          states: settled.states,
          keys: settled.solved.keys,
          rules: settled.solved.rules,
          pairs: settled.overlaps.pairs.length,
        },
        audit: result,
        report: audit.report(result),
        failures: audit.failures(result),
      }),
    ).toStrictEqual(scene.out);
  });
});
