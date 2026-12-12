/**
 * Leaves in WORLD space (docs/design/assemblies.md §4, §5, §9.1): the geometry the tree resolved
 * is in the part's frame (local units, origin at the part's minimum corner, part `rotate`
 * already applied); here it gets the node's offset, the frame's scale and quarter turn, and
 * becomes depth items. Pure; a leaf whose geometry cannot be mapped is skipped (nothing throws).
 */
import type {
  Box3,
  FaceFeature,
  PartGeometry,
  PartImagePlacement,
  PartPrimitive,
  QuarterTurn,
  SceneAssembly,
  SceneAssemblyNode,
  Vec3,
} from "../../contracts/index.js";
import type { DepthItemInput } from "../../depth/epochs.js";
import { CIRCULAR_KINDS, halfOf, reassignSplit } from "../../geometry/parts.js";
import { frameMap } from "../../scene/assembly/frame.js";
import { assemblyNodes } from "../../scene/assembly/tree.js";

/** A leaf with its geometry in world space (rest pose, frame applied). */
export interface WorldLeaf {
  readonly assembly: string;
  readonly node: SceneAssemblyNode;
  readonly path: string;
  readonly geometry: PartGeometry;
  /** World `depthBox` at rest (the node's `world`). */
  readonly depthBox: Box3;
}

const FACE_CYCLE = ["+x", "+y", "-x", "-y"] as const;

function turnImages(
  images: readonly PartImagePlacement[] | undefined,
  q: number,
): PartImagePlacement[] | undefined {
  if (images === undefined) return undefined;
  const out: PartImagePlacement[] = [];
  for (const im of images) {
    if (q % 4 === 0 || (im.face !== "left" && im.face !== "right")) {
      out.push(im);
      continue;
    }
    const at = FACE_CYCLE.indexOf(im.face === "right" ? "+x" : "+y");
    const to = FACE_CYCLE[(at + q) % 4];
    if (to === "+x") out.push({ ...im, face: "right" });
    else if (to === "+y") out.push({ ...im, face: "left" });
  }
  return out;
}

/** Box-plan (x, y) of face coordinate `u` (and `v` on top) on a box of plan size `sx` x `sy`. */
const facePlan = (face: FaceFeature["face"], u: number, v: number, sx: number, sy: number) =>
  face === "left" ? { x: u, y: sy } : face === "right" ? { x: sx, y: sy - u } : { x: u, y: sy - v };

/**
 * Face features of a primitive on a frame turned by `q` quarter turns (counter-clockwise from
 * above). `box` is the primitive's box in the frame's scaled, unturned axes; rects are in the same
 * units. A side feature follows its normal through `FACE_CYCLE` and is dropped when that normal
 * turns to -x or -y (hidden); its rect is re-expressed in the new face's frame (`u` mirrors when
 * the u axis flips). A top feature stays on top and its rect becomes the bounds of the turned
 * rect; a top `seam` swaps `along` on odd turns. `ticks` on top keep their kind: their hanging
 * edge follows the rect's v = 0 edge in the new frame.
 */
export function turnFeatures(
  features: readonly FaceFeature[] | undefined,
  q: number,
  box: Box3,
): readonly FaceFeature[] | undefined {
  if (features === undefined || q % 4 === 0) return features;
  const k = ((q % 4) + 4) % 4;
  const { x: sx, y: sy } = box.size;
  const [tx, ty] = k % 2 === 1 ? [sy, sx] : [sx, sy];
  // Plan point of the unturned box -> plan point of the turned box (rotation about the centre).
  const turn = (p: { x: number; y: number }): { x: number; y: number } => {
    const qx = p.x - sx / 2;
    const qy = p.y - sy / 2;
    const [rx, ry] = k === 1 ? [-qy, qx] : k === 2 ? [-qx, -qy] : [qy, -qx];
    return { x: rx + tx / 2, y: ry + ty / 2 };
  };
  const out: FaceFeature[] = [];
  for (const f of features) {
    let face = f.face;
    if (face !== "top") {
      const at = FACE_CYCLE.indexOf(face === "right" ? "+x" : "+y");
      const to = FACE_CYCLE[(at + k) % 4];
      if (to === "+x") face = "right";
      else if (to === "+y") face = "left";
      else continue;
    }
    const { u, v, w, h } = f.rect;
    const a = turn(facePlan(f.face, u, v, sx, sy));
    const b = turn(facePlan(f.face, u + w, f.face === "top" ? v + h : v, sx, sy));
    // Back from turned plan coordinates to the new face's (u, v); sides keep v.
    const toU = (p: { x: number; y: number }): number => (face === "right" ? ty - p.y : p.x);
    const us = [toU(a), toU(b)];
    const u2 = Math.min(...us);
    const w2 = Math.abs(us[0]! - us[1]!);
    let rect = { ...f.rect, u: u2, w: w2 };
    if (face === "top") {
      const vs = [ty - a.y, ty - b.y];
      rect = { u: u2, v: Math.min(...vs), w: w2, h: Math.abs(vs[0]! - vs[1]!) };
    }
    const base = { ...f, face, rect } as FaceFeature;
    out.push(
      f.kind === "seam" && f.face === "top" && k % 2 === 1
        ? ({ ...base, along: f.along === "u" ? "v" : "u" } as FaceFeature)
        : base,
    );
  }
  return out;
}

const swap = (a: "x" | "y" | "z"): "x" | "y" | "z" => (a === "x" ? "y" : a === "y" ? "x" : a);

const turnRotate = (r: QuarterTurn | undefined, q: number): QuarterTurn =>
  ((((r ?? 0) / 90 + q) % 4) * 90) as QuarterTurn;

/**
 * Every primitive of a split geometry belongs to a depth item: primitives listed in neither half
 * go to `back` (they would otherwise be drawn by no item).
 */
export function normalizeSplit(g: PartGeometry): PartGeometry {
  const s = g.split;
  if (s === undefined) return g;
  const listed = new Set([...s.back, ...s.front]);
  const extra = g.primitives.filter((p) => !listed.has(p.id)).map((p) => p.id);
  return extra.length === 0 ? g : { ...g, split: { back: [...s.back, ...extra], front: s.front } };
}

/** Leaves of every assembly in world space, assembly order then tree order. */
export function worldLeaves(assemblies: readonly SceneAssembly[]): WorldLeaf[] {
  const out: WorldLeaf[] = [];
  for (const asm of assemblies) {
    const map = frameMap(asm.frame, asm.root.local);
    const q = (asm.frame.rotate / 90) % 4;
    for (const node of assemblyNodes(asm)) {
      if (node.kind !== "leaf" || node.geometry === undefined) continue;
      const g = node.geometry;
      const o = node.local.origin;
      const lift = (b: Box3): Box3 =>
        map.box({
          origin: { x: o.x + b.origin.x, y: o.y + b.origin.y, z: o.z + b.origin.z },
          size: b.size,
        });
      const scaled = (b: Box3): Box3 => ({
        origin: b.origin,
        size: {
          x: b.size.x * asm.frame.scale.x,
          y: b.size.y * asm.frame.scale.y,
          z: b.size.z * asm.frame.scale.z,
        },
      });
      const primitives: PartPrimitive[] = g.primitives.map((p) => ({
        ...p,
        box: lift(p.box),
        ...(p.axis === undefined || !CIRCULAR_KINDS.has(p.kind) || q % 2 === 0
          ? {}
          : { axis: swap(p.axis) }),
        ...(p.features === undefined || q % 4 === 0
          ? {}
          : { features: turnFeatures(p.features, q, scaled(p.box)) }),
        ...(p.kind === "wedge" ? { rotate: turnRotate(p.rotate, q) } : {}),
      }));
      const images = turnImages(g.images, q);
      const geometry: PartGeometry = normalizeSplit(
        reassignSplit({
          ...g,
          primitives,
          bounds: lift(g.bounds),
          depthBox: node.world,
          ...(images === undefined ? {} : { images }),
        }),
      );
      out.push({ assembly: asm.id, node, path: node.path, geometry, depthBox: node.world });
    }
  }
  return out;
}

const bounds3 = (boxes: readonly Box3[]): Box3 => {
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.origin.x);
    y0 = Math.min(y0, b.origin.y);
    z0 = Math.min(z0, b.origin.z);
    x1 = Math.max(x1, b.origin.x + b.size.x);
    y1 = Math.max(y1, b.origin.y + b.size.y);
    z1 = Math.max(z1, b.origin.z + b.size.z);
  }
  return { origin: { x: x0, y: y0, z: z0 }, size: { x: x1 - x0, y: y1 - y0, z: z1 - z0 } };
};

const sameBox = (a: Box3, b: Box3): boolean => {
  const e = 1e-6;
  return (
    Math.abs(a.origin.x - b.origin.x) < e &&
    Math.abs(a.origin.y - b.origin.y) < e &&
    Math.abs(a.origin.z - b.origin.z) < e &&
    Math.abs(a.size.x - b.size.x) < e &&
    Math.abs(a.size.y - b.size.y) < e &&
    Math.abs(a.size.z - b.size.z) < e
  );
};

/** Item key of a half of a split leaf. */
export const halfKey = (path: string, half: "back" | "front"): string => `${path}__${half}`;

/**
 * Depth items (§9.1) of the leaves: one per leaf, two for a split leaf (`tray`, `ring`). `fills`:
 * the solid is one `box`, `plate` or `card` primitive whose box is the depth box (§9.5).
 */
export function depthItems(leaves: readonly WorldLeaf[]): DepthItemInput[] {
  const out: DepthItemInput[] = [];
  for (const l of leaves) {
    const g = l.geometry;
    const base = { path: l.path, leaf: l.path } as const;
    if (g.split !== undefined) {
      for (const half of ["back", "front"] as const) {
        const prims = g.primitives.filter((p) => halfOf(g, p.id) === half);
        if (prims.length === 0) continue;
        const ring = prims.every((p) => p.kind === "ring");
        out.push({
          key: halfKey(l.path, half),
          ...base,
          box: bounds3(prims.map((p) => p.box)),
          ...(ring ? { ring: half } : { boxes: prims.map((p) => p.box) }),
        });
      }
      continue;
    }
    // Fills (§9.5): any single box, plate or card primitive equal to the depth box makes the
    // solid region contain the whole box; other primitives (studs, lugs, bores) may coexist.
    const fills = g.primitives.some(
      (p) =>
        (p.kind === "box" || p.kind === "plate" || p.kind === "card") && sameBox(p.box, l.depthBox),
    );
    out.push({
      key: l.path,
      ...base,
      box: l.depthBox,
      solid: g.solid,
      ...(fills ? { fills: true } : {}),
      ...(l.node.inserts === undefined ? {} : { inserts: l.node.inserts }),
    });
  }
  return out;
}

export const addVec = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
