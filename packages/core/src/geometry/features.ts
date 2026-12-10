import type {
  Box3,
  FaceFeature,
  FaceRect,
  FeatureRole,
  Projection,
  Vec2,
} from "../contracts/index.js";
import { faceFrame, facePoint } from "./faces.js";
import type { FaceFrame } from "./faces.js";
import { fmt } from "./num.js";

/** One painted path of a feature. `line` paths are stroked, the rest filled. */
export interface FeaturePath {
  role: FeatureRole;
  d: string;
  line: boolean;
  fade?: boolean;
}

/** Bézier circle constant. */
const K = 0.5523;
const EPS = 1e-9;

type P = readonly [number, number];
/** A path command in face-frame (u, v) space; every curve is affine-mapped on output. */
type Cmd = readonly ["M" | "L", P] | readonly ["C", P, P, P] | readonly ["Z"];

class Mapper {
  constructor(
    readonly frame: FaceFrame,
    readonly projection: Projection,
  ) {}

  pt([u, v]: P): Vec2 {
    return this.projection.project(facePoint(this.frame, u, v));
  }

  xy(p: P): string {
    const s = this.pt(p);
    return `${fmt(s.x)} ${fmt(s.y)}`;
  }

  path(cmds: readonly Cmd[]): string {
    return cmds
      .map((c) =>
        c[0] === "Z"
          ? "Z"
          : `${c[0]}${c
              .slice(1)
              .map((p) => this.xy(p as P))
              .join(" ")}`,
      )
      .join("");
  }
}

const poly = (pts: readonly P[], close: boolean): Cmd[] => {
  const out: Cmd[] = pts.map((p, i) => [i === 0 ? "M" : "L", p] as const);
  if (close) out.push(["Z"]);
  return out;
};

const rectCmds = (r: FaceRect): Cmd[] =>
  poly(
    [
      [r.u, r.v],
      [r.u + r.w, r.v],
      [r.u + r.w, r.v + r.h],
      [r.u, r.v + r.h],
    ],
    true,
  );

/** A closed ellipse (a circle in face space) as four cubics, starting at the +u point. */
const circleCmds = (cu: number, cv: number, r: number): Cmd[] => [
  ["M", [cu + r, cv]],
  ["C", [cu + r, cv + K * r], [cu + K * r, cv + r], [cu, cv + r]],
  ["C", [cu - K * r, cv + r], [cu - r, cv + K * r], [cu - r, cv]],
  ["C", [cu - r, cv - K * r], [cu - K * r, cv - r], [cu, cv - r]],
  ["C", [cu + K * r, cv - r], [cu + r, cv - K * r], [cu + r, cv]],
  ["Z"],
];

/** A circle on a face as the affine image of the unit-circle Bézier, as SVG path data. */
export function ellipsePath(
  f: FaceFrame,
  cu: number,
  cv: number,
  r: number,
  projection: Projection,
): string {
  return new Mapper(f, projection).path(circleCmds(cu, cv, r));
}

/** A horizontal stadium (rounded ends) filling the rect. */
function stadiumCmds(r: FaceRect): Cmd[] {
  const rad = Math.min(r.w, r.h) / 2;
  const u0 = r.u;
  const u1 = r.u + r.w;
  const v0 = r.v;
  const v1 = r.v + r.h;
  if (r.w >= r.h) {
    const cv = (v0 + v1) / 2;
    return [
      ["M", [u0 + rad, v0]],
      ["L", [u1 - rad, v0]],
      ["C", [u1 - rad + K * rad, v0], [u1, cv - K * rad], [u1, cv]],
      ["C", [u1, cv + K * rad], [u1 - rad + K * rad, v1], [u1 - rad, v1]],
      ["L", [u0 + rad, v1]],
      ["C", [u0 + rad - K * rad, v1], [u0, cv + K * rad], [u0, cv]],
      ["C", [u0, cv - K * rad], [u0 + rad - K * rad, v0], [u0 + rad, v0]],
      ["Z"],
    ];
  }
  const cu = (u0 + u1) / 2;
  return [
    ["M", [u0, v0 + rad]],
    ["C", [u0, v0 + rad - K * rad], [cu - K * rad, v0], [cu, v0]],
    ["C", [cu + K * rad, v0], [u1, v0 + rad - K * rad], [u1, v0 + rad]],
    ["L", [u1, v1 - rad]],
    ["C", [u1, v1 - rad + K * rad], [cu + K * rad, v1], [cu, v1]],
    ["C", [cu - K * rad, v1], [u0, v1 - rad + K * rad], [u0, v1 - rad]],
    ["Z"],
  ];
}

function clip(r: FaceRect, w: number, h: number): FaceRect | undefined {
  const u0 = Math.max(0, r.u);
  const v0 = Math.max(0, r.v);
  const u1 = Math.min(w, r.u + r.w);
  const v1 = Math.min(h, r.v + r.h);
  if (u1 - u0 <= EPS || v1 - v0 <= EPS) return undefined;
  return { u: u0, v: v0, w: u1 - u0, h: v1 - v0 };
}

/**
 * A seam is a line: clamp only the along-extent to the face and keep the cross position (the
 * rect's centre, which must lie on the face). Zero thickness across is valid.
 */
function clipSeam(r: FaceRect, along: "u" | "v", w: number, h: number): FaceRect | undefined {
  const [a, alen, amax, c, clen, cmax] =
    along === "u" ? [r.u, r.w, w, r.v, r.h, h] : [r.v, r.h, h, r.u, r.w, w];
  const a0 = Math.max(0, a);
  const a1 = Math.min(amax, a + alen);
  const mid = c + clen / 2;
  if (a1 - a0 <= EPS || mid < 0 || mid > cmax) return undefined;
  return along === "u"
    ? { u: a0, v: c, w: a1 - a0, h: clen }
    : { u: c, v: a0, w: clen, h: a1 - a0 };
}

const inset = (r: FaceRect, fx: number, fy: number): FaceRect => ({
  u: r.u + r.w * fx,
  v: r.v + r.h * fy,
  w: r.w * (1 - 2 * fx),
  h: r.h * (1 - 2 * fy),
});

/** Liang-Barsky: the part of segment a-b inside the rect, if any. */
function clipSegment(a: P, b: P, r: FaceRect): [P, P] | undefined {
  let t0 = 0;
  let t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  const checks: [number, number][] = [
    [-d[0]!, a[0] - r.u],
    [d[0]!, r.u + r.w - a[0]],
    [-d[1]!, a[1] - r.v],
    [d[1]!, r.v + r.h - a[1]],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < EPS) {
      if (q < 0) return undefined;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  if (t1 - t0 <= EPS) return undefined;
  return [
    [a[0] + t0 * d[0]!, a[1] + t0 * d[1]!],
    [a[0] + t1 * d[0]!, a[1] + t1 * d[1]!],
  ];
}

/** Pointy-top honeycomb of side `cell`, each edge once, clipped to the rect. */
function hexCmds(r: FaceRect, cell: number): Cmd[] {
  const cmds: Cmd[] = [];
  if (cell <= EPS) return cmds;
  const s3 = Math.sqrt(3);
  const dx = s3 * cell;
  const dy = 1.5 * cell;
  const seen = new Set<string>();
  const rows = Math.ceil(r.h / dy) + 2;
  const cols = Math.ceil(r.w / dx) + 2;
  for (let j = -1; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      const cu = r.u + i * dx + (j % 2 === 0 ? 0 : dx / 2);
      const cv = r.v + j * dy;
      const vs: P[] = [];
      for (let k = 0; k < 6; k++) {
        const ang = ((30 + 60 * k) * Math.PI) / 180;
        vs.push([cu + cell * Math.cos(ang), cv + cell * Math.sin(ang)]);
      }
      for (let k = 0; k < 6; k++) {
        const seg = clipSegment(vs[k]!, vs[(k + 1) % 6]!, r);
        if (!seg) continue;
        const a = `${fmt(seg[0][0])},${fmt(seg[0][1])}`;
        const b = `${fmt(seg[1][0])},${fmt(seg[1][1])}`;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (a === b || seen.has(key)) continue;
        seen.add(key);
        cmds.push(["M", seg[0]], ["L", seg[1]]);
      }
    }
  }
  return cmds;
}

function portInner(r: FaceRect, port: "rj45" | "qsfp" | "power"): Cmd[] {
  if (port === "qsfp") return rectCmds(inset(r, 0.15, 0.25));
  if (port === "power") {
    const cv = r.v + r.h / 2;
    const rad = Math.min(r.w / 10, r.h / 4);
    return [0.25, 0.5, 0.75].flatMap((f) => circleCmds(r.u + r.w * f, cv, rad));
  }
  // rj45: a socket with a latch notch on its top edge
  const i = inset(r, 0.15, 0.2);
  const nu0 = i.u + i.w * 0.35;
  const nu1 = i.u + i.w * 0.65;
  const top = i.v + i.h;
  const nt = top + r.h * 0.12;
  return poly(
    [
      [i.u, i.v],
      [i.u + i.w, i.v],
      [i.u + i.w, top],
      [nu1, top],
      [nu1, nt],
      [nu0, nt],
      [nu0, top],
      [i.u, top],
    ],
    true,
  );
}

const finiteFeature = (f: FaceFeature): boolean =>
  Object.values(f.rect).every(Number.isFinite) &&
  Object.values(f).every((v) => typeof v !== "number" || Number.isFinite(v));

/**
 * The paths of one face feature, in paint order. Empty when the rect lies off the face, when the
 * rect or a numeric parameter is not finite, or when a path would have no data.
 */
export function featurePaths(host: Box3, f: FaceFeature, projection: Projection): FeaturePath[] {
  if (!finiteFeature(f)) return [];
  const paths = pathsOf(host, f, projection);
  return paths.some((p) => p.d === "") ? [] : paths;
}

function pathsOf(host: Box3, f: FaceFeature, projection: Projection): FeaturePath[] {
  const frame = faceFrame(host, f.face);
  const r =
    f.kind === "seam"
      ? clipSeam(f.rect, f.along, frame.width, frame.height)
      : clip(f.rect, frame.width, frame.height);
  if (!r) return [];
  const m = new Mapper(frame, projection);
  const fill = (role: FeatureRole, cmds: readonly Cmd[]): FeaturePath => ({
    role,
    d: m.path(cmds),
    line: false,
  });
  const line = (role: FeatureRole, cmds: readonly Cmd[], fade?: boolean): FeaturePath => ({
    role,
    d: m.path(cmds),
    line: true,
    ...(fade ? { fade: true } : {}),
  });
  const u0 = r.u;
  const u1 = r.u + r.w;
  const v0 = r.v;
  const v1 = r.v + r.h;
  const cu = r.u + r.w / 2;
  const cv = r.v + r.h / 2;
  const rad = Math.min(r.w, r.h) / 2;

  switch (f.kind) {
    case "inset":
      return [
        fill(f.role, rectCmds(r)),
        line(
          "deep",
          poly(
            [
              [u0, v0],
              [u0, v1],
              [u1, v1],
            ],
            false,
          ),
        ),
        line(
          "bevel",
          poly(
            [
              [u0, v0],
              [u1, v0],
              [u1, v1],
            ],
            false,
          ),
        ),
      ];
    case "slots": {
      const cols = Math.max(1, Math.floor(f.cols));
      const rows = Math.max(1, Math.floor(f.rows));
      const pw = r.w / cols;
      const ph = r.h / rows;
      const cmds: Cmd[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const cell = inset({ u: r.u + i * pw, v: r.v + j * ph, w: pw, h: ph }, 0.15, 0.15);
          cmds.push(...(f.round ? stadiumCmds(cell) : rectCmds(cell)));
        }
      }
      return [fill(f.role, cmds)];
    }
    case "grille-round": {
      const rings = Math.min(6, Math.max(1, Math.floor(f.rings)));
      const cmds: Cmd[] = [];
      for (let i = 1; i <= rings; i++)
        cmds.push(...circleCmds(cu, cv, rad * (0.25 + (0.75 * i) / rings)));
      return [line("ink", cmds), fill("hole", circleCmds(cu, cv, rad * 0.12))];
    }
    case "grille-hex": {
      const cmds = hexCmds(r, f.cell);
      return cmds.length > 0 ? [line("ink", cmds)] : [];
    }
    case "bay": {
      const lv = v0 + r.h * 0.18;
      return [
        fill("slot", rectCmds(inset(r, 0.06, 0.1))),
        line("ink", [
          ...rectCmds(r),
          ...poly(
            [
              [u0 + r.w * 0.3, lv],
              [u0 + r.w * 0.7, lv],
            ],
            false,
          ),
        ]),
        fill(f.role, circleCmds(u1 - r.w * 0.12, lv, Math.min(r.w, r.h) * 0.06)),
      ];
    }
    case "screw":
      return [fill("screw", circleCmds(cu, cv, rad * 0.55)), line("ink", circleCmds(cu, cv, rad))];
    case "led":
      return [fill(f.role, circleCmds(cu, cv, rad))];
    case "plate": {
      const cmds: Cmd[] = [];
      for (let i = 1; i <= f.lines; i++) {
        const lv = v0 + (r.h * i) / (f.lines + 1);
        cmds.push(
          ...poly(
            [
              [u0 + r.w * 0.15, lv],
              [u1 - r.w * 0.15, lv],
            ],
            false,
          ),
        );
      }
      return [fill(f.role, rectCmds(r)), line("rule", cmds)];
    }
    case "seam": {
      const at = (a: number, b: number): P[] =>
        f.along === "u"
          ? [
              [a, cv],
              [b, cv],
            ]
          : [
              [cu, a],
              [cu, b],
            ];
      const [a0, a1] = f.along === "u" ? [u0, u1] : [v0, v1];
      if (!f.fadeEnd) return [line("ink", poly(at(a0, a1), false))];
      const split = a0 + (a1 - a0) * 0.75;
      return [
        line("ink", poly(at(a0, split), false)),
        line("ink", poly(at(split, a1), false), true),
      ];
    }
    case "ticks": {
      const cmds: Cmd[] = [];
      const step = Math.max(f.minor, 0.01);
      const every = Math.max(1, Math.floor(f.majorEvery));
      for (let k = 0; k * step <= r.w + EPS; k++) {
        const u = u0 + k * step;
        const len = k % every === 0 ? r.h : r.h * 0.5;
        cmds.push(
          ...poly(
            [
              [u, v1],
              [u, v1 - len],
            ],
            false,
          ),
        );
      }
      return [line("rule", cmds)];
    }
    case "handle": {
      const strip = r.h * 0.25;
      return [
        fill("bevel", rectCmds({ u: u0, v: v1 - strip, w: r.w, h: strip })),
        fill(f.role, rectCmds({ u: u0, v: v0, w: r.w, h: r.h - strip })),
      ];
    }
    case "port":
      return [fill("hole", rectCmds(r)), fill("slot", portInner(r, f.port))];
  }
}

/** The band across the top of the `left` face, `bevel` tall, full width, as a closed 4-point path. */
export function bevelPath(host: Box3, bevel: number, projection: Projection): string {
  const frame = faceFrame(host, "left");
  const m = new Mapper(frame, projection);
  const b = Math.min(bevel, frame.height);
  return m.path(
    poly(
      [
        [0, frame.height - b],
        [frame.width, frame.height - b],
        [frame.width, frame.height],
        [0, frame.height],
      ],
      true,
    ),
  );
}
