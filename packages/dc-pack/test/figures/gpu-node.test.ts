// Proves the TypeScript GPU node figure against the ORIGINAL anatomy build (see gpu-node-reference.gen.mjs).
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { anatomyKit } from "@platformcosmo/core/internal";
import reference from "./gpu-node-reference.json" with { type: "json" };
import { gpuNodeFigure, gpuNodeScene } from "../../src/figures/gpu-node.js";
import { devices } from "../../src/figures/index.js";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
// Same tagging as kit-fixtures.gen.mjs / gpu-node-reference.gen.mjs.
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
const exact = (value: unknown) => JSON.parse(JSON.stringify(value, tagged));

const built = gpuNodeFigure.build({ pose: "open" });

describe("gpu-node figure vs the original build", () => {
  it("is registered", () => {
    expect(devices.get("gpu-node")).toBe(gpuNodeFigure);
    expect(gpuNodeFigure.poses).toEqual(["open"]);
  });

  it("has the reference item names in order and every svg hash", () => {
    expect(built.items.map((i) => i.name)).toEqual(reference.names);
    const bad = built.items
      .filter((it, i) => sha(it.svg) !== reference.hashes[i])
      .map((i) => i.name);
    expect(bad).toEqual([]);
  });

  it("matches back, readout, label and css", () => {
    expect(sha(built.back)).toBe(reference.backHash);
    expect(built.readout).toBe(reference.readout);
    expect(built.label).toBe(reference.label);
    // the card rules belong to core's card
    const figureRules = reference.css
      .split("\n")
      .filter((l: string) => l && !l.startsWith(".gn-card") && !l.startsWith(".gn-corner"))
      .join("\n");
    expect(built.css).toBe(figureRules);
    expect([built.width, built.height]).toEqual([820, 600]);
  });

  it("builds twice to identical output", () => {
    expect(gpuNodeFigure.build({ pose: "open" })).toEqual(built);
  }, 30_000);
});

describe("gpu-node audit", () => {
  it("equals the reference report with no failures and the reference counts", () => {
    const { R, P, CABLES } = gpuNodeScene();
    const report = anatomyKit.audit.audit(R, P, {});
    expect(exact(report)).toStrictEqual(reference.report);
    expect(anatomyKit.audit.failures(report)).toBe(0);
    expect(reference.failures).toBe(0);
    expect(R.items.length).toBe(reference.counts.items);
    expect(R.solids.length).toBe(reference.counts.solids);
    expect(R.tubes.length).toBe(reference.counts.tubes);
    expect(CABLES.length).toBe(reference.counts.cables);
  }, 60_000);
});
