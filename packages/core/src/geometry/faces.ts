import type { Box3, FaceName, Vec3 } from "../contracts/index.js";

/** Unit vector toward the light: from the upper left, in front of the scene. */
export const LIGHT: Vec3 = { x: -0.25, y: 0.25, z: Math.sqrt(0.875) };

/** The four tones a face can take, brightest first. */
export type FourTone = "top" | "lit" | "shade" | "deep";

const TONES: readonly FourTone[] = ["deep", "shade", "lit", "top"];

/**
 * Maps a face normal to one of the four tones by how much it faces the light. Precondition: a
 * finite, non-zero normal. A zero or non-finite one falls back to `"shade"`.
 */
export function facingTone(n: Vec3): FourTone {
  const len = Math.hypot(n.x, n.y, n.z);
  if (!Number.isFinite(len) || len === 0) return "shade";
  const dot = (n.x * LIGHT.x + n.y * LIGHT.y + n.z * LIGHT.z) / len;
  const lit = (dot + 1) / 2;
  return TONES[Math.min(3, Math.floor(lit * 4))] as FourTone;
}

/** A face as a 2D frame in world space; `u`/`v` are unit axes, `origin` is (0, 0). */
export interface FaceFrame {
  readonly origin: Vec3;
  readonly u: Vec3;
  readonly v: Vec3;
  readonly width: number;
  readonly height: number;
  readonly normal: Vec3;
}

/** The frame of one visible face of a box. For `top`, v = 0 is the front edge. */
export function faceFrame(box: Box3, face: FaceName): FaceFrame {
  const o = box.origin;
  const s = box.size;
  switch (face) {
    case "left":
      return {
        origin: { x: o.x, y: o.y + s.y, z: o.z },
        u: { x: 1, y: 0, z: 0 },
        v: { x: 0, y: 0, z: 1 },
        width: s.x,
        height: s.z,
        normal: { x: 0, y: 1, z: 0 },
      };
    case "right":
      return {
        origin: { x: o.x + s.x, y: o.y + s.y, z: o.z },
        u: { x: 0, y: -1, z: 0 },
        v: { x: 0, y: 0, z: 1 },
        width: s.y,
        height: s.z,
        normal: { x: 1, y: 0, z: 0 },
      };
    case "top":
      return {
        origin: { x: o.x, y: o.y + s.y, z: o.z + s.z },
        u: { x: 1, y: 0, z: 0 },
        v: { x: 0, y: -1, z: 0 },
        width: s.x,
        height: s.y,
        normal: { x: 0, y: 0, z: 1 },
      };
  }
}

/** The world point at (u, v) on a face frame. */
export function facePoint(f: FaceFrame, u: number, v: number): Vec3 {
  return {
    x: f.origin.x + f.u.x * u + f.v.x * v,
    y: f.origin.y + f.u.y * u + f.v.y * v,
    z: f.origin.z + f.u.z * u + f.v.z * v,
  };
}

/** The tone a box face takes: top, left is lit, right is shade. */
export function faceToneOf(face: FaceName): FourTone {
  return face === "top" ? "top" : face === "left" ? "lit" : "shade";
}
