import { expect } from "vitest";
import type { Box3, DetailLod, HardwareRequest, ScenePart } from "@platformcosmo/core";

export const ctxBox = (x: number, y: number, z: number, ox = 0, oy = 0, oz = 0): Box3 => ({
  origin: { x: ox, y: oy, z: oz },
  size: { x, y, z },
});

export function request(
  type: string,
  box: Box3,
  o: { turned?: boolean; lod?: DetailLod } = {},
): HardwareRequest {
  return { type, box, turned: o.turned ?? false, lod: o.lod ?? "far", state: "healthy" };
}

export function inside(inner: Box3, outer: Box3, eps = 1e-9): boolean {
  return (["x", "y", "z"] as const).every(
    (k) =>
      inner.origin[k] >= outer.origin[k] - eps &&
      inner.origin[k] + inner.size[k] <= outer.origin[k] + outer.size[k] + eps,
  );
}

const overlapLen = (a0: number, al: number, b0: number, bl: number): number =>
  Math.min(a0 + al, b0 + bl) - Math.max(a0, b0);

/** Top-level part boxes have pairwise disjoint interiors. */
export function expectDisjoint(parts: readonly ScenePart[], eps = 1e-9): void {
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!.box;
      const b = parts[j]!.box;
      const shared =
        overlapLen(a.origin.x, a.size.x, b.origin.x, b.size.x) > eps &&
        overlapLen(a.origin.y, a.size.y, b.origin.y, b.size.y) > eps &&
        overlapLen(a.origin.z, a.size.z, b.origin.z, b.size.z) > eps;
      expect(shared, `${parts[i]!.id} overlaps ${parts[j]!.id}`).toBe(false);
    }
  }
}
