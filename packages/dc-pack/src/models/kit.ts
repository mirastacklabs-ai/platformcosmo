/**
 * Model kit: authors a hardware model in millimetres in a device-local frame (x width, y depth
 * with the front at +y, z up) and turns it into world-space `ScenePart`s inside the request box.
 *
 * Face sides and the half turn. A device is seen from the front (world `left` face) and its
 * right side (world `right` face), or, when `turned`, from its rear (world `left`) and its left
 * side (world `right`). Features are authored per local side:
 * - `front`, `right` and `top` are authored in the frame the face has when the device is not
 *   turned (`front`: u along +x; `right`: u from the front going back; `top`: u along +x, v from
 *   the front edge going back).
 * - `rear` and `left` are authored in the frame they take on the world face when the device is
 *   turned (`rear`: u along world +x; `left`: u from the world front going back), so a half turn
 *   keeps their rects as written.
 * - Turned: `rear` -> world `left`, `left` -> world `right`, `top` has u and v mirrored; `front`
 *   and `right` features are dropped. Not turned: `front` -> `left`, `right` -> `right`, `top`
 *   -> `top`; `rear` and `left` features are dropped.
 * Part geometry mirrors with the half turn (x' = width - x - w, y' = depth - y - d).
 */
import type {
  DetailLod,
  FaceFeature,
  FaceName,
  FinSpec,
  HardwareEnvelope,
  HardwareMaterial,
  HardwareRequest,
  PartPrimitive,
  PartTone,
  PrimitiveKind,
  ScenePart,
} from "@platformcosmo/core";
import { hwShapes } from "@platformcosmo/parts-base";
import { depthSort } from "../sort.js";
import { U_MM } from "../units.js";

export type Side = "front" | "rear" | "left" | "right" | "top";

type Vec = readonly [number, number, number];

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A `FaceFeature` without `face`/`rect`, placed by `rectMm` = [u, v, w, h] in millimetres. */
export type KitFeature = DistributiveOmit<FaceFeature, "face" | "rect"> & {
  rectMm: readonly [number, number, number, number];
};

export interface KitPart {
  material?: HardwareMaterial;
  tone?: PartTone;
  bevelMm?: number;
  primitive?: PrimitiveKind;
  group?: string;
  fins?: { axis: "x" | "y"; count: number; baseMm: number; thickness: number };
  shareKey?: string;
}

export interface ModelDef {
  dcTypes: readonly string[];
  nodeTypes?: readonly string[];
  lods: readonly DetailLod[];
  build(k: ModelKit, lod: DetailLod, type: string): void;
}

interface FeatureDraft {
  side: Side;
  f: KitFeature;
}

interface PartDraft {
  id: string;
  at: Vec;
  size: Vec;
  o: KitPart;
  features: FeatureDraft[];
  children: PartDraft[];
  group: boolean;
}

const EPS = 1e-6;
const r9 = (n: number): number => Math.round(n * 1e9) / 1e9 + 0;

const DECOR_KEYS = ["material", "tone", "bevelMm", "fins", "primitive"] as const;

function assertNoDecor(kind: "sub" | "shape", id: string, o: KitPart): void {
  if (DECOR_KEYS.some((k) => o[k] !== undefined)) {
    throw new Error(`kit: ${kind} ${id} parent carries decor`);
  }
}

/** The kit side an `hw:`-style primitive face feature goes on (the unturned frame). */
const FACE_SIDE: Readonly<Record<FaceName, Side>> = { left: "front", right: "right", top: "top" };

/**
 * Converts one `PartPrimitive` (millimetres, part-local) into a kit part and its features.
 * Maps `box` -> cube, `plate` -> slab, `prism` -> hex-prism and a vertical (`z`) `cylinder` ->
 * cylinder, carrying tone, material, bevel, fins and face features (face `left` -> `front`,
 * `right` -> `right`, `top` -> `top`; rects are taken in the primitive's own units, millimetres).
 * Returns `undefined` (drops the primitive) for everything a `ScenePart` cannot draw: cylinders
 * along x or y, `wedge`, `card`, `shaft`, `stud`, `ring`, `tray` and `sprite`. `color` and
 * `rotate` are dropped.
 */
export function primitiveToKitPart(
  p: PartPrimitive,
):
  | { at: Vec; size: Vec; part: KitPart; features: { side: Side; feature: KitFeature }[] }
  | undefined {
  let primitive: PrimitiveKind;
  switch (p.kind) {
    case "box":
      primitive = "cube";
      break;
    case "plate":
      primitive = "slab";
      break;
    case "prism":
      primitive = "hex-prism";
      break;
    case "cylinder":
      if ((p.axis ?? "z") !== "z") return undefined;
      primitive = "cylinder";
      break;
    default:
      return undefined;
  }
  const part: KitPart = { primitive, tone: p.tone };
  if (p.material !== undefined) part.material = p.material;
  if (p.bevel !== undefined) part.bevelMm = p.bevel;
  if (p.fins !== undefined) {
    part.fins = {
      axis: p.fins.axis,
      count: p.fins.count,
      baseMm: p.fins.base,
      thickness: p.fins.thickness,
    };
  }
  const features = (p.features ?? []).map((f) => {
    const { face, rect, ...rest } = f;
    return {
      side: FACE_SIDE[face],
      feature: { ...rest, rectMm: [rect.u, rect.v, rect.w, rect.h] } as KitFeature,
    };
  });
  const o = p.box.origin;
  const s = p.box.size;
  return { at: [o.x, o.y, o.z], size: [s.x, s.y, s.z], part, features };
}

export class ModelKit {
  readonly heightMm: number;
  readonly u: number;
  readonly turned: boolean;
  readonly widthMm: number;
  readonly depthMm: number;

  private readonly sx: number;
  private readonly sy: number;
  private readonly sz: number;
  private readonly roots: PartDraft[] = [];
  private readonly byId = new Map<string, PartDraft>();
  private target: PartDraft[] = this.roots;
  private inSub = false;
  private parent: PartDraft | undefined;

  constructor(
    private readonly req: HardwareRequest,
    env: HardwareEnvelope,
  ) {
    this.widthMm = env.widthMm;
    this.depthMm = env.depthMm;
    this.turned = req.turned;
    this.sx = req.box.size.x / env.widthMm;
    this.sy = req.box.size.y / env.depthMm;
    this.sz = this.sx;
    this.heightMm = req.box.size.z / this.sz;
    this.u = Math.max(1, Math.floor(this.heightMm / U_MM));
  }

  private draft(id: string, at: Vec, size: Vec, o: KitPart, group: boolean): PartDraft {
    if (this.byId.has(id)) throw new Error(`kit: duplicate part id ${id}`);
    if (!/^[a-z0-9_.-]+$/.test(id)) throw new Error(`kit: bad part id ${id}`);
    const lim: Vec = [this.widthMm, this.depthMm, this.heightMm];
    for (let i = 0; i < 3; i++) {
      if (!(size[i]! > 0) || at[i]! < -EPS || at[i]! + size[i]! > lim[i]! + EPS) {
        throw new Error(`kit: part ${id} leaves the envelope`);
      }
    }
    const par = this.parent;
    if (par !== undefined) {
      for (let i = 0; i < 3; i++) {
        if (at[i]! < par.at[i]! - EPS || at[i]! + size[i]! > par.at[i]! + par.size[i]! + EPS) {
          throw new Error(`kit: part ${id} leaves sub ${par.id}`);
        }
      }
    }
    const d: PartDraft = { id, at, size, o, features: [], children: [], group };
    this.byId.set(id, d);
    this.target.push(d);
    return d;
  }

  /** Adds a part; `at` and `size` in mm in the local frame. */
  part(id: string, at: Vec, size: Vec, o: KitPart = {}): this {
    this.draft(id, at, size, o, false);
    return this;
  }

  /** Adds a feature to a part, on a local `side`; `rectMm` is `[u, v, w, h]` in mm. */
  feature(partId: string, side: Side, f: KitFeature): this {
    const d = this.byId.get(partId);
    if (d === undefined) throw new Error(`kit: unknown part ${partId}`);
    if (d.group) throw new Error(`kit: group ${partId} cannot carry features`);
    d.features.push({ side, f });
    return this;
  }

  /**
   * A group: a part whose children are what `fill` adds, in the same local frame, inside its
   * `at`/`size` envelope. The parent may carry only `shareKey` and `group`.
   */
  sub(id: string, at: Vec, size: Vec, o: KitPart, fill: (k: ModelKit) => void): this {
    assertNoDecor("sub", id, o);
    if (this.inSub) throw new Error(`kit: sub ${id} nested in a sub`);
    const d = this.draft(id, at, size, o, true);
    this.inSub = true;
    this.parent = d;
    this.target = d.children;
    try {
      fill(this);
    } finally {
      this.target = this.roots;
      this.inSub = false;
      this.parent = undefined;
    }
    if (d.children.length === 0) throw new Error(`kit: sub ${id} has no children`);
    return this;
  }

  /**
   * A group whose children are the primitives of the `hw:` shape `hwId` built at `size` mm
   * (see `primitiveToKitPart` for what is mapped and dropped). Child ids are `<id>.<primitive>`.
   * `extra` adds more children to the group (same local frame, inside its envelope), for what a
   * `ScenePart` cannot draw from the shape itself, such as a rotor on a fan.
   */
  shape(
    id: string,
    hwId: string,
    at: Vec,
    size: Vec,
    o: KitPart,
    extra?: (k: ModelKit) => void,
  ): this {
    assertNoDecor("shape", id, o);
    const def = hwShapes.find((s) => s.id === hwId);
    if (def === undefined) throw new Error(`kit: unknown hw shape ${hwId}`);
    const geo = def.build(def.defaults, {
      size: { x: size[0], y: size[1], z: size[2] },
      units: "mm",
      axis: "z",
      tone: "base",
      state: this.req.state,
    });
    return this.sub(id, at, size, o, (k) => {
      for (const prim of geo.primitives) {
        const c = primitiveToKitPart(prim);
        if (c === undefined) continue;
        const cid = `${id}.${prim.id}`;
        const cat: Vec = [at[0] + c.at[0], at[1] + c.at[1], at[2] + c.at[2]];
        k.part(cid, cat, c.size, c.part);
        for (const f of c.features) {
          // The shape's front is the device's visible face: the rear when turned (turned
          // frame); its right side is the left when turned, u mirrored along the depth.
          const [u, v, w, h] = f.feature.rectMm;
          if (f.side === "front" && this.turned) {
            k.feature(cid, "rear", { ...f.feature, rectMm: [c.size[0] - u - w, v, w, h] });
          } else if (f.side === "right" && this.turned) {
            k.feature(cid, "left", { ...f.feature, rectMm: [c.size[1] - u - w, v, w, h] });
          } else k.feature(cid, f.side, f.feature);
        }
      }
      extra?.(k);
    });
  }

  /** The built parts, back to front. */
  done(): readonly ScenePart[] {
    return depthSort(this.roots.map((d) => this.toPart(d)));
  }

  private worldBox(at: Vec, size: Vec): ScenePart["box"] {
    const x = this.turned ? this.widthMm - at[0] - size[0] : at[0];
    const y = this.turned ? this.depthMm - at[1] - size[1] : at[1];
    const b = this.req.box;
    const clamp = (lo: number, len: number, bo: number, bl: number) => {
      const a = Math.max(bo, bo + lo);
      const e = Math.min(bo + bl, bo + lo + len);
      return { o: r9(a), s: r9(Math.max(0, e - a)) };
    };
    const cx = clamp(x * this.sx, size[0] * this.sx, b.origin.x, b.size.x);
    const cy = clamp(y * this.sy, size[1] * this.sy, b.origin.y, b.size.y);
    const cz = clamp(at[2] * this.sz, size[2] * this.sz, b.origin.z, b.size.z);
    return {
      origin: { x: cx.o, y: cy.o, z: cz.o },
      size: { x: cx.s, y: cy.s, z: cz.s },
    };
  }

  private toFeature(d: PartDraft, fd: FeatureDraft): FaceFeature | undefined {
    const turned = this.turned;
    const { side, f } = fd;
    let face: FaceName;
    let [u, v, w, h] = f.rectMm;
    if (f.kind === "screw" && (d.o.bevelMm ?? 0) > 0) {
      w = 0.5 * (d.o.bevelMm ?? 0);
      h = w;
    }
    if (turned) {
      if (side === "front" || side === "right") return undefined;
      if (side === "rear") face = "left";
      else if (side === "left") face = "right";
      else {
        face = "top";
        u = d.size[0] - u - w;
        v = d.size[1] - v - h;
      }
    } else {
      if (side === "rear" || side === "left") return undefined;
      face = side === "front" ? "left" : side;
    }
    const su = face === "right" ? this.sy : this.sx;
    const sv = face === "top" ? this.sy : this.sz;
    const { rectMm: _drop, ...rest } = f;
    void _drop;
    return {
      ...rest,
      face,
      rect: { u: r9(u * su), v: r9(v * sv), w: r9(w * su), h: r9(h * sv) },
    } as FaceFeature;
  }

  private toPart(d: PartDraft): ScenePart {
    const id = `${this.req.type}.${d.id}`;
    const box = this.worldBox(d.at, d.size);
    if (d.group) {
      return {
        id,
        primitive: "cube",
        tone: "base",
        box,
        children: depthSort(d.children.map((c) => this.toPart(c))),
        ...(d.o.group !== undefined ? { group: d.o.group } : {}),
        ...(d.o.shareKey !== undefined ? { shareKey: d.o.shareKey } : {}),
      };
    }
    const features = d.features
      .map((fd) => this.toFeature(d, fd))
      .filter((f): f is FaceFeature => f !== undefined);
    const o = d.o;
    const fins: FinSpec | undefined =
      o.fins === undefined
        ? undefined
        : {
            axis: o.fins.axis,
            count: o.fins.count,
            base: r9(o.fins.baseMm * this.sz),
            thickness: o.fins.thickness,
          };
    return {
      id,
      primitive: o.primitive ?? "cube",
      tone: o.tone ?? "base",
      box,
      ...(o.material !== undefined ? { material: o.material } : {}),
      ...(o.bevelMm !== undefined ? { bevel: r9(o.bevelMm * this.sx) } : {}),
      ...(features.length > 0 ? { features } : {}),
      ...(fins !== undefined ? { fins } : {}),
      ...(o.group !== undefined ? { group: o.group } : {}),
      ...(o.shareKey !== undefined ? { shareKey: o.shareKey } : {}),
    };
  }
}
