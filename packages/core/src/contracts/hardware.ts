import type { FaceName } from "./geometry.js";

/** A rectangle in a face frame, in tiles: `u` along the face, `v` up it (away from the front edge on top). */
export interface FaceRect {
  u: number;
  v: number;
  w: number;
  h: number;
}

/** What a feature path is painted as; the emit stage maps each role to a theme colour. */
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

interface FeatureBase {
  face: FaceName;
  rect: FaceRect;
  role: FeatureRole;
  nest?: boolean;
}

/** One detail drawn on a face of a hardware box. */
export type FaceFeature =
  | (FeatureBase & { kind: "inset" })
  | (FeatureBase & { kind: "slots"; cols: number; rows: number; round: boolean })
  | (FeatureBase & { kind: "grille-round"; rings: number })
  | (FeatureBase & { kind: "grille-hex"; cell: number })
  | (FeatureBase & { kind: "bay" })
  | (FeatureBase & { kind: "screw" })
  | (FeatureBase & { kind: "led" })
  | (FeatureBase & { kind: "plate"; lines: 1 | 2 | 3 })
  | (FeatureBase & { kind: "seam"; along: "u" | "v"; fadeEnd?: boolean })
  | (FeatureBase & { kind: "ticks"; minor: number; majorEvery: number })
  | (FeatureBase & { kind: "handle" })
  | (FeatureBase & { kind: "port"; port: "rj45" | "qsfp" | "power" });

export type HardwareMaterial = "chassis" | "subject";

/** The level of detail a hardware model is built at. */
export type DetailLod = "far" | "near" | "open";
