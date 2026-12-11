import type {
  Box3,
  DetailLod,
  FaceFeature,
  FaceName,
  FaceRect,
  ScenePart,
} from "../contracts/index.js";
import { faceFrame } from "./faces.js";
import { finHost, validFins } from "./fins.js";

export interface CraftIssue {
  part: string;
  rule:
    | "outside-face"
    | "overlap"
    | "loose-line"
    | "bare-face"
    | "subject-count"
    | "outside-envelope"
    | "group-decor";
  detail: string;
}

/** A visible face of a material part larger than this (tiles squared) needs a feature at `near`. */
export const BARE_FACE_MAX_TILES2 = 0.12;

/** Two coordinates closer than this (tiles) touch. */
const TOUCH_EPS = 1e-6;

const FACES: readonly FaceName[] = ["left", "right", "top"];

const right = (r: FaceRect) => r.u + r.w;
const top = (r: FaceRect) => r.v + r.h;

/** True when the rects share positive area. */
function overlaps(a: FaceRect, b: FaceRect): boolean {
  return (
    Math.min(right(a), right(b)) - Math.max(a.u, b.u) > TOUCH_EPS &&
    Math.min(top(a), top(b)) - Math.max(a.v, b.v) > TOUCH_EPS
  );
}

function inside(inner: FaceRect, outer: FaceRect): boolean {
  return (
    inner.u >= outer.u - TOUCH_EPS &&
    inner.v >= outer.v - TOUCH_EPS &&
    right(inner) <= right(outer) + TOUCH_EPS &&
    top(inner) <= top(outer) + TOUCH_EPS
  );
}

/** True when the rects intersect or abut, within the touch epsilon. */
function touches(a: FaceRect, b: FaceRect): boolean {
  return (
    Math.min(right(a), right(b)) - Math.max(a.u, b.u) >= -TOUCH_EPS &&
    Math.min(top(a), top(b)) - Math.max(a.v, b.v) >= -TOUCH_EPS
  );
}

const near = (a: number, b: number) => Math.abs(a - b) <= TOUCH_EPS;

function containsBox(outer: Box3, inner: Box3): boolean {
  return (["x", "y", "z"] as const).every(
    (k) =>
      inner.origin[k] >= outer.origin[k] - TOUCH_EPS &&
      inner.origin[k] + inner.size[k] <= outer.origin[k] + outer.size[k] + TOUCH_EPS,
  );
}

const fmt = (r: FaceRect) => `(${r.u}, ${r.v}, ${r.w}, ${r.h})`;

/** The box a part's decor sits on, as the renderer draws it: the fin base when fins draw. */
function hostOf(p: ScenePart): { box: Box3 | undefined; finned: boolean } {
  const finned =
    p.material !== undefined && p.primitive === "cube" && p.fins !== undefined && validFins(p.fins);
  return { box: finned && p.fins ? finHost(p.box, p.fins) : p.box, finned };
}

/** A top-level part with children draws nothing of its own (a child's own `children` are ignored). */
const isGroup = (p: ScenePart): boolean => (p.children?.length ?? 0) > 0;

function lintPart(p: ScenePart, lod: DetailLod, out: CraftIssue[]): void {
  const features = p.features ?? [];
  const host = hostOf(p);
  for (const face of FACES) {
    if (host.box === undefined) {
      // Fins on no base: there is nothing to put a feature on.
      for (const f of features.filter((x) => x.face === face)) {
        out.push({
          part: p.id,
          rule: "outside-face",
          detail: `${f.kind} ${fmt(f.rect)} on the ${face} face: the fins have no base`,
        });
      }
      continue;
    }
    const frame = faceFrame(host.box, face);
    const here = features.filter((f) => f.face === face);
    const others = (f: FaceFeature) => here.filter((o) => o !== f);

    here.forEach((f, i) => {
      const r = f.rect;
      if (
        r.u < -TOUCH_EPS ||
        r.v < -TOUCH_EPS ||
        right(r) > frame.width + TOUCH_EPS ||
        top(r) > frame.height + TOUCH_EPS
      ) {
        out.push({
          part: p.id,
          rule: "outside-face",
          detail: `${f.kind} ${fmt(r)} leaves the ${face} face (${frame.width} x ${frame.height})`,
        });
      }
      for (const earlier of here.slice(0, i)) {
        if (overlaps(earlier.rect, r) && !(f.nest === true && inside(r, earlier.rect))) {
          out.push({
            part: p.id,
            rule: "overlap",
            detail: `${f.kind} ${fmt(r)} overlaps ${earlier.kind} ${fmt(earlier.rect)} on ${face}`,
          });
        }
      }
      if (f.kind === "seam" && !f.fadeEnd) {
        // The end cap of a seam is the edge of its rect across the seam's direction.
        const caps: FaceRect[] =
          f.along === "u"
            ? [
                { u: r.u, v: r.v, w: 0, h: r.h },
                { u: right(r), v: r.v, w: 0, h: r.h },
              ]
            : [
                { u: r.u, v: r.v, w: r.w, h: 0 },
                { u: r.u, v: top(r), w: r.w, h: 0 },
              ];
        const limit = f.along === "u" ? frame.width : frame.height;
        caps.forEach((cap, end) => {
          const at = f.along === "u" ? cap.u : cap.v;
          const onEdge = near(at, 0) || near(at, limit);
          if (!onEdge && !others(f).some((o) => touches(cap, o.rect))) {
            out.push({
              part: p.id,
              rule: "loose-line",
              detail: `seam ${fmt(r)} ${end === 0 ? "start" : "end"} touches nothing on ${face}`,
            });
          }
        });
      }
      if (f.kind === "ticks") {
        const cap: FaceRect = { u: r.u, v: top(r), w: r.w, h: 0 };
        if (!near(cap.v, frame.height) && !others(f).some((o) => touches(cap, o.rect))) {
          out.push({
            part: p.id,
            rule: "loose-line",
            detail: `ticks ${fmt(r)} top edge touches nothing on ${face}`,
          });
        }
      }
    });

    if (
      lod === "near" &&
      !host.finned &&
      (p.children?.length ?? 0) === 0 && // a group draws only its children
      p.material !== undefined &&
      frame.width * frame.height > BARE_FACE_MAX_TILES2 &&
      here.length === 0
    ) {
      out.push({
        part: p.id,
        rule: "bare-face",
        detail: `${face} face (${frame.width} x ${frame.height}) has no feature`,
      });
    }
  }
}

/** Craft checks for a hardware model's parts; issues are sorted by (part, rule, detail). */
export function craftLint(parts: readonly ScenePart[], lod: DetailLod): CraftIssue[] {
  const out: CraftIssue[] = [];
  // One level: a child's own `children` are ignored (contracts/scene.ts).
  const flat: ScenePart[] = [];
  for (const p of parts) {
    if (isGroup(p)) {
      if (p.material !== undefined || (p.features?.length ?? 0) > 0 || p.fins !== undefined) {
        out.push({
          part: p.id,
          rule: "group-decor",
          detail: "a group draws only its children: it carries material, features or fins",
        });
      }
    } else {
      lintPart(p, lod, out);
      flat.push(p);
    }
    for (const c of p.children ?? []) {
      lintPart(c, lod, out);
      flat.push(c);
      if (!containsBox(p.box, c.box)) {
        out.push({
          part: c.id,
          rule: "outside-envelope",
          detail: `box leaves the envelope of ${p.id}`,
        });
      }
    }
  }

  // A group parent draws nothing, so it is no subject.
  const subjects = flat.filter((p) => p.material === "subject");
  const groups = [...new Set(subjects.map((p) => p.group ?? p.id))].sort();
  const bad = lod === "far" ? groups.length > 1 : groups.length !== 1;
  if (bad) {
    const first = subjects.find((p) => (p.group ?? p.id) === groups[1]) ?? subjects[0];
    out.push({
      part: first?.id ?? "(model)",
      rule: "subject-count",
      detail: `${groups.length} subject groups at ${lod} (${groups.join(", ")})`,
    });
  }

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return out.sort((a, b) => cmp(a.part, b.part) || cmp(a.rule, b.rule) || cmp(a.detail, b.detail));
}
