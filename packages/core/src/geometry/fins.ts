import type { Box3, FinSpec, Projection, ProjectedFace } from "../contracts/index.js";
import { primitiveFaces, faceToPath } from "./primitives.js";

/** The paths of a fin block. Empty strings mean nothing to draw. */
export interface FinPaths {
  /** The solid base under the fins (the whole box when the spec is invalid), faces left/right/top. */
  base: ProjectedFace[];
  /**
   * The box that bevel and features sit on: the base box (the whole box when the spec is invalid).
   * Undefined when there is no base, so no decor.
   */
  host: Box3 | undefined;
  /** Every fin's far face along the spread axis, ascending, one compound path; drawn unstroked. */
  occluded: string;
  /** Every fin's end face (the one across the spread axis), one compound path; stroked. */
  ends: string;
  /** Every fin's top, one compound path; stroked. */
  tops: string;
}

/** Whether a spec draws fins: callers treat an invalid one exactly like no `fins`. */
export const validFins = (f: FinSpec): boolean =>
  (f.axis === "x" || f.axis === "y") &&
  Number.isInteger(f.count) &&
  f.count > 0 &&
  Number.isFinite(f.base) &&
  Number.isFinite(f.thickness) &&
  f.thickness > 0 &&
  f.thickness < 1;

/**
 * The box that bevel and features sit on: the solid base under the fins (clamped to the box),
 * undefined when `base` is 0. The caller checks `validFins` first.
 */
export function finHost(box: Box3, fins: FinSpec): Box3 | undefined {
  const base = Math.min(Math.max(fins.base, 0), box.size.z);
  return base > 0
    ? { origin: box.origin, size: { x: box.size.x, y: box.size.y, z: base } }
    : undefined;
}

/**
 * The paths of a heat-sink fin block in a box: a solid base of height `base` (clamped to the box),
 * with `count` fins above it spread along `axis`.
 *
 * Fin `i` spans `[i*p + (p - t*p)/2, + t*p]` along the axis (`p = length / count`), the other
 * horizontal axis in full, and from the base to the top. A view ray can only be hidden by the
 * next fin along `+axis`, and only on this fin's `+axis` face, so that face is one unstroked
 * compound path in ascending order (the same fill makes the overlap invisible); the ends and the
 * tops cannot be hidden and are one stroked path each. An invalid or non-finite spec draws no
 * fins: `base` is then the whole box.
 */
export function finPaths(box: Box3, fins: FinSpec, projection: Projection): FinPaths {
  const none = (base: ProjectedFace[], host: Box3 | undefined): FinPaths => ({
    base,
    host,
    occluded: "",
    ends: "",
    tops: "",
  });
  if (!validFins(fins)) return none(primitiveFaces("cube", box, projection), box);
  const { origin: o, size: s } = box;
  const base = Math.min(Math.max(fins.base, 0), s.z);
  const baseBox = finHost(box, fins);
  const baseFaces = baseBox ? primitiveFaces("cube", baseBox, projection) : [];
  if (s.z - base <= 0) return none(baseFaces, baseBox);
  const alongX = fins.axis === "x";
  const pitch = (alongX ? s.x : s.y) / fins.count;
  const t = fins.thickness * pitch;
  const occluded: string[] = [];
  const ends: string[] = [];
  const tops: string[] = [];
  for (let i = 0; i < fins.count; i++) {
    const a = (alongX ? o.x : o.y) + i * pitch + (pitch - t) / 2;
    const fin: Box3 = {
      origin: { x: alongX ? a : o.x, y: alongX ? o.y : a, z: o.z + base },
      size: { x: alongX ? t : s.x, y: alongX ? s.y : t, z: s.z - base },
    };
    for (const f of primitiveFaces("cube", fin, projection)) {
      // Axis x hides a fin's +x face (right) and shows its +y end (left); axis y the reverse.
      if (f.face === "top") tops.push(faceToPath(f));
      else if ((f.face === "right") === alongX) occluded.push(faceToPath(f));
      else ends.push(faceToPath(f));
    }
  }
  return {
    base: baseFaces,
    host: baseBox,
    occluded: occluded.join(""),
    ends: ends.join(""),
    tops: tops.join(""),
  };
}
