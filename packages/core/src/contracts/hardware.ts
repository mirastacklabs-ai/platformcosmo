import type { FaceName } from "./geometry.js";

/**
 * A rectangle in a face frame, in tiles: `u` along the face, `v` up it (away from the front edge on top).
 * @experimental
 */
export interface FaceRect {
  u: number;
  v: number;
  w: number;
  h: number;
}

/**
 * What a feature path is painted as; the emit stage maps each role to a theme colour.
 * @experimental
 */
export type FeatureRole =
  | "deep"
  | "bevel"
  | "slot"
  | "hole"
  | "screw"
  | "rule"
  | "ink"
  | "subject"
  | "led"
  | "led-on"
  | "led-off";

/** @experimental */
interface FeatureBase {
  face: FaceName;
  /**
   * Where the feature sits on the face, in tiles. A rect that overhangs the face is clipped to it
   * and the feature's content re-flows inside the clipped rect (it is not cut off). A rect wholly
   * off the face draws nothing.
   */
  rect: FaceRect;
  role: FeatureRole;
  /** The later feature lies fully inside an earlier one; craft lint then allows the overlap. */
  nest?: boolean;
}

/**
 * One detail drawn on a face of a hardware box.
 * @experimental
 */
export type FaceFeature =
  | (FeatureBase & { kind: "inset" })
  | (FeatureBase & { kind: "slots"; cols: number; rows: number; round: boolean })
  | (FeatureBase & { kind: "grille-round"; rings: number })
  | (FeatureBase & { kind: "grille-hex"; cell: number })
  | (FeatureBase & { kind: "bay" })
  | (FeatureBase & { kind: "screw" })
  | (FeatureBase & { kind: "led" })
  | (FeatureBase & { kind: "plate"; lines: 1 | 2 | 3 })
  /**
   * A line, not a box: it is drawn at the rect's centre along `along`, so zero thickness across
   * (`h: 0` along `u`, `w: 0` along `v`) is valid. Only the along-extent is clipped to the face;
   * the centre must lie on the face. `fadeEnd` fades the last quarter.
   */
  | (FeatureBase & { kind: "seam"; along: "u" | "v"; fadeEnd?: boolean })
  /**
   * `minor` is the spacing between ticks in tiles; every `majorEvery`-th tick (a count) is full
   * height, the others half.
   */
  | (FeatureBase & { kind: "ticks"; minor: number; majorEvery: number })
  | (FeatureBase & { kind: "handle" })
  | (FeatureBase & { kind: "port"; port: "rj45" | "qsfp" | "power" });

/** @experimental */
export type HardwareMaterial = "chassis" | "subject";

/**
 * The level of detail a hardware model is built at.
 * @experimental
 */
export type DetailLod = "far" | "near" | "open";

/**
 * Heat-sink fins on a hardware box: `count` thin slabs spread along `axis`, standing on a solid
 * base, drawn as one depth item.
 *
 * `count` must be a positive integer and `thickness` strictly between 0 and 1; a spec that breaks
 * either, or has a non-finite number, draws no fins and the part renders as a plain hardware box.
 * `base` is clamped to the box height.
 * @experimental
 */
export interface FinSpec {
  /** The axis the fins are spread along; each fin spans the other horizontal axis in full. */
  axis: "x" | "y";
  /** Number of fins, a positive integer. */
  count: number;
  /** Height of the solid base under the fins, in tiles; clamped to `[0, box height]`. */
  base: number;
  /** Fin thickness as a share of the pitch (box length along `axis` / `count`); 0 < t < 1. */
  thickness: number;
}
