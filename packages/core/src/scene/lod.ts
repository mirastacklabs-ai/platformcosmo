/** Level of detail for hardware models, in tile units, with focus zoom (hardware detail, task 14). */
import type {
  Box3,
  DetailLod,
  Projection,
  Rect,
  SceneGraph,
  SceneHardware,
  SceneStep,
} from "../contracts/index.js";
import { projectBoxBounds } from "../geometry/projection.js";
import type { PlatformCosmoSpec } from "../schema/types.gen.js";

/** A model whose front is at most this many tiles wide reads as `far` in a rack or architecture view. */
export const FAR_MAX_TILES = 0.5;
/** In a hall view a model needs this many on-screen tiles to switch to `near`. */
export const HALL_NEAR_MIN_TILES = 1.5;
/** Focus zoom never exceeds this factor. */
export const LOD_MAX_ZOOM = 3;
/** Tolerance for a focus box containing an object box. */
const CONTAIN_EPS = 1e-6;

export type ViewKind = "arch" | "rack" | "hall";

/** `hall` when the spec has rows or aisles, else `rack`. */
export function dcViewKind(spec: PlatformCosmoSpec): "rack" | "hall" {
  return (spec.rows?.length ?? 0) > 0 || (spec.aisles?.length ?? 0) > 0 ? "hall" : "rack";
}

/** Near or far from the model's front width in tiles at the given zoom. */
export function autoLod(frontTiles: number, zoom: number, view: ViewKind): "far" | "near" {
  return frontTiles * zoom >= (view === "hall" ? HALL_NEAR_MIN_TILES : FAR_MAX_TILES)
    ? "near"
    : "far";
}

/** Zoom that fits `target` in `frame`, between 1 and `LOD_MAX_ZOOM`. A degenerate target gives the cap. */
export function focusZoom(frame: Rect, target: Rect): number {
  if (target.width <= 0 || target.height <= 0) return LOD_MAX_ZOOM;
  return Math.min(
    LOD_MAX_ZOOM,
    Math.max(1, Math.min(frame.width / target.width, frame.height / target.height)),
  );
}

const contains = (outer: Box3, inner: Box3): boolean =>
  (["x", "y", "z"] as const).every(
    (a) =>
      inner.origin[a] >= outer.origin[a] - CONTAIN_EPS &&
      inner.origin[a] + inner.size[a] <= outer.origin[a] + outer.size[a] + CONTAIN_EPS,
  );

/** True when a focus target of a timeline step (only `step` when given) contains `box`. */
export function inFocus(
  box: Box3,
  scene: Pick<SceneGraph, "focusTargets" | "timeline">,
  step?: number,
): boolean {
  return scene.timeline.some(
    (s) =>
      (step === undefined || s.index === step) &&
      s.focus !== undefined &&
      Object.hasOwn(scene.focusTargets, s.focus) &&
      contains(scene.focusTargets[s.focus] as Box3, box),
  );
}

/**
 * Largest focus zoom among the timeline steps whose `focus` box contains `box` (only the step with
 * `index === step` when given); 1 when none does, or when there are no targets or steps.
 * `applied` gives the zoom a step really shows (the renderer's camera, with margins); without it
 * the zoom is the bare projected scene over the bare projected target.
 */
export function objectZoom(
  box: Box3,
  scene: Pick<SceneGraph, "bounds" | "focusTargets" | "timeline">,
  projection: Projection,
  step?: number,
  applied?: (step: SceneStep) => number | undefined,
): number {
  const frame = projectBoxBounds(projection, scene.bounds);
  let best = 1;
  for (const s of scene.timeline) {
    if (step !== undefined && s.index !== step) continue;
    if (s.focus === undefined || !Object.hasOwn(scene.focusTargets, s.focus)) continue;
    const target = scene.focusTargets[s.focus] as Box3;
    if (!contains(target, box)) continue;
    const z =
      applied === undefined
        ? focusZoom(frame, projectBoxBounds(projection, target))
        : (applied(s) ?? 1);
    best = Math.max(best, z);
  }
  return best;
}

/**
 * The detail level to draw. An explicit `level` wins; `auto` picks `far` or `near` by tile size and
 * never `open`, because opening a model is always a deliberate choice (docs/design/hardware-detail.md
 * sections 6-7).
 */
export function resolveLod(hw: SceneHardware, box: Box3, view: ViewKind, zoom: number): DetailLod {
  return hw.level === "auto" ? autoLod(box.size.x, zoom, view) : hw.level;
}
