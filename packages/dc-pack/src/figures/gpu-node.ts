/*! Ported from a figure built with the anatomy skill kit (MIT, Copyright (c) 2026 Ryan). See LICENSES/anatomy.txt. */
// A 4U 8-GPU AI server node, lid off and near side panel cut away.
// World units: 1 unit = 2.5 mm. x across the chassis (0 = far wall), y front-to-back
// (0 = rear panel, 340 = front face), z up.
/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck -- ported verbatim from untyped JavaScript; geometry and markup are pinned by test/figures/gpu-node.test.ts
import type { DeviceFigureBuild, DeviceFigureDef } from "@platformcosmo/core";
import { anatomyKit } from "@platformcosmo/core/internal";

type Any = any;
// The ported kit is loosely typed (structurally open records); the build calls it the way the original did.
const k: Any = anatomyKit.isoKit;
const G: Any = anatomyKit.lathe;
const A: Any = anatomyKit.audit;
const { tubePieces, tubeSvg }: Any = anatomyKit.tube;

const W = 820;
const H = 600;
const AZIMUTH = 40;
const ELEVATION = 36;

// ---- the model (true numbers drive the readout and the counts) ----
const SPEC = {
  gpus: 8,
  gpuWatts: 700,
  nvlinkGBs: 900,
  nvswitches: 4,
  cpus: 2,
  dimmsPerCpu: 12,
  fans: 10,
  psus: 6,
  psuWatts: 3000,
  bays: 12,
  nics: 4,
};

const CW = 180,
  CD = 340,
  CH = 70; // 447 x 850 x 176 mm
const PLATE = { x: -26, y: -20, w: 232, d: 404, r: 10 };
const PLATE_H = 8,
  FOOT_H = 5;
const FAN = { y0: 256, y1: 282, x0: 8, pitch: 34, n: 5, lift: 58, pulled: 1 };
const BAY = { x0: 6, pitch: 7.4, n: 12, z0: 36, z1: 66, pulled: 4, pull: 24 };

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [0, 256, 2 + 3.2 + FAN.lift + 63],
    [CW, 340, CH],
    [-9, 349, CH],
    [189, 349, CH],
  ],
  W,
  H,
  { pad: 46, azimuth: AZIMUTH, elevation: ELEVATION },
);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (points, style) => k.dotsSvg(points, style);
const path3 = (points, closed = false) => k.pathOf(points.map(at), closed);

// ---- lines on faces, projected point by point (no plane transforms) ----
const onY = (y, pts, closed) =>
  path3(
    pts.map(([x, z]) => [x, y, z]),
    closed,
  );
const onX = (x, pts, closed) =>
  path3(
    pts.map(([y, z]) => [x, y, z]),
    closed,
  );
const onZ = (z, pts, closed) =>
  path3(
    pts.map(([x, y]) => [x, y, z]),
    closed,
  );
const rr = (u0, v0, u1, v1, r, steps = 4) =>
  k.roundedPlan({ x: u0, y: v0, w: u1 - u0, d: v1 - v0, r }, steps);
const circle = (cu, cv, r, n = 40) =>
  Array.from({ length: n }, (_, i) => [
    cu + r * Math.cos((i / n) * 2 * Math.PI),
    cv + r * Math.sin((i / n) * 2 * Math.PI),
  ]);
// fin edges: lines that run edge to edge on the top and the front face of a fin stack
function finLines([x0, y0, z0], [x1, y1, z1], pitch, { side = true } = {}) {
  const top = [],
    front = [];
  for (let x = x0 + pitch; x < x1 - pitch * 0.5; x += pitch) {
    top.push(
      onZ(z1, [
        [x, y0 + 0.3],
        [x, y1],
      ]),
    );
    front.push(
      onY(y1, [
        [x, z0 + 0.3],
        [x, z1],
      ]),
    );
  }
  return Ln(top.join(""), { tone: "lo" }) + (side ? Ln(front.join(""), { tone: "lo" }) : "");
}

function buildNode() {
  const R = A.recorder(P, {
    ground: (s) => A.grounded(s) || (s.meta?.name ?? s.name ?? "").startsWith("lifted."),
  });
  const record = R.solid;
  const COUNT = {};
  function put(name, ref, svg, shapes = [], { bias = 0, ...rest } = {}) {
    return R.put({ name: R.nameFor(name), at: ref, bias, svg, shapes, piece: "node", ...rest });
  }
  function addTo(host, svg) {
    const item = R.items.find((it) => it.name === host);
    if (!item) throw new Error("no host " + host);
    item.svg += svg;
  }
  function box(
    name,
    [x0, y0, z0],
    [x1, y1, z1],
    style = {},
    { r = 0.4, steps = 2, bevel = 0, extra = "", inner = "", bias = 0 } = {},
  ) {
    const plan = { x: x0, y: y0, w: x1 - x0, d: y1 - y0, r };
    const shape = record(A.slab(plan, z0, z1 - z0, { name }, steps));
    COUNT[name.split(".")[0]] = (COUNT[name.split(".")[0]] ?? 0) + 1;
    put(
      name,
      [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      S(k.slabOf(plan, z0, z1 - z0, P, steps, bevel), { tone: "mid", ...style, inner }) + extra,
      [shape],
      { bias },
    );
    return shape;
  }
  function turned(name, F, profile, style = {}, { extra = "", inner = "", bias = 0, owner } = {}) {
    const paths = G.solidOf(profile, F, P, {});
    const mid = (profile[0][0] + profile[profile.length - 1][0]) / 2;
    const shape = record(A.solid(F, profile, { name, owner }));
    put(
      name,
      G.add3(F.o, G.mul3(F.a, mid)),
      S(paths, { tone: "mid", ...style, inner }) + extra,
      [shape],
      { bias },
    );
    return shape;
  }

  let clipId = 0;
  // an opening in a +y face: dark back, the visible inner walls (floor and the x0 wall), clipped to the opening
  function openingY(y, x0, z0, x1, z1, depth, back = "") {
    const id = `gn-clip-${clipId++}`;
    const hole = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    return [
      `<clipPath id="${id}"><path d="${onY(y, hole, true)}"/></clipPath><g clip-path="url(#${id})">`,
      `<path class="gn-dark" d="${onY(y - depth, hole, true)}"/>`,
      `<path class="iso-shade" data-shade="2" d="${path3(
        [
          [x0, y, z0],
          [x0, y, z1],
          [x0, y - depth, z1],
          [x0, y - depth, z0],
        ],
        true,
      )}"/>`,
      `<path class="iso-top" d="${path3(
        [
          [x0, y, z0],
          [x1, y, z0],
          [x1, y - depth, z0],
          [x0, y - depth, z0],
        ],
        true,
      )}"/>`,
      back,
      Ln(onY(y - depth, hole, true), { tone: "faint" }),
      `</g>`,
      Ln(onY(y, hole, true), { tone: "lo" }),
    ].join("");
  }

  // ---- cables, the arcade-cabinet helper: filleted route, gapped connector shells, chunks by depth ----
  const CABLES = [];
  function cable(
    name,
    points,
    r,
    { tone = "mid", bend = 3, shells = [true, true], maxLength = 14, bundle, rings } = {},
  ) {
    const route = G.fillet(points, Math.max(bend, r * 2.6), 10, { P, tube: r });
    const total = G.pathLength(route);
    const SHELL = Math.max(1.8, r * 2.4);
    const gaps = [
      ...(shells[0] ? [[0, SHELL]] : []),
      ...(shells[1] ? [[total - SHELL, total]] : []),
    ];
    R.route(name, route, r, {
      gaps,
      limp: true,
      bundle,
      rims: shells.map((on) => (on ? r * 1.7 : r)),
      piece: "node",
    });
    CABLES.push(name);
    tubePieces(route, r, P, {
      maxLength,
      spacing: Math.max(0.6, Math.min(1.6, r)),
      gaps,
      ...(rings ? { rings } : {}),
    }).forEach((piece, index) =>
      put(
        `${name}:${index}`,
        piece.mid,
        tubeSvg(piece, { tone }),
        [A.tube(piece.points, piece.radii)],
        { bias: 0.05 },
      ),
    );
    [0, 1].forEach((index) => {
      if (!shells[index]) return;
      const end = index ? route[route.length - 1] : route[0];
      const tangent = G.tangentAlong(route, index ? total : 0);
      const F = G.frameAlong(end, tangent);
      const [s0, s1] = index ? [-SHELL, 0] : [0, SHELL];
      const shape = record(
        A.disc(F, s0, s1, r * 1.7, { name: `${name}.shell${index}`, owner: name, bundle }),
      );
      put(
        `${name}.shell${index}`,
        G.add3(end, G.mul3(tangent, (s0 + s1) / 2)),
        S(G.disc(s0, s1, r * 1.7, F, P, { steps: 20, bevel: 0.2 }), { tone: "mid" }),
        [shape],
        { bias: 0.15 },
      );
    });
    return route;
  }

  // ================= the bench =================
  const back = [];
  back.push(`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`);
  const byDepth = (points) =>
    [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    back.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    back.push(
      S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }),
    );
  }
  back.push(
    S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), {
      tone: "mid",
      inner: Ln(k.sideSeam(PLATE, -3.5, P, 8), { tone: "faint" }),
    }),
  );
  back.push(Ln(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const plateScrews = k.corners(PLATE, 10);
  back.push(Ln(plateScrews.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  back.push(
    Dots(
      plateScrews.map(([x, y]) => at([x, y, 0])),
      { size: 0.5 },
    ),
  );
  record(A.slab(PLATE, -PLATE_H, PLATE_H, { name: "stand.plate", ground: true }, 8));
  // ruler strip: 1 tick = 4 units = 10 mm, a major every 50 mm
  const STRIP = { x: PLATE.x + 16, y: PLATE.y + PLATE.d - 14, w: PLATE.w - 32, d: 6, r: 1 };
  back.push(S(k.slabOf(STRIP, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(STRIP.x + 4, STRIP.x + STRIP.w - 4, 4, 5, STRIP.y, 0.6, [1.8, 3.4], P);
  back.push(Ln(ticks.minor, { tone: "lo" }), Ln(ticks.major, { tone: "mid" }));
  // label plate, three rule lines that stand for print
  const LABEL = { x: PLATE.x + PLATE.w - 54, y: PLATE.y + PLATE.d - 40, w: 40, d: 16, r: 1.2 };
  back.push(S(k.slabOf(LABEL, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  back.push(Ln(k.planOutline(k.insetPlan(LABEL, 1.4), 0.8, P, 3), { tone: "faint" }));
  back.push(
    Ln(
      [26, 18, 22]
        .map((w, i) =>
          k.lineOnTop(
            [LABEL.x + 4, LABEL.y + 4 + i * 3.6],
            [LABEL.x + 4 + w, LABEL.y + 4 + i * 3.6],
            0.8,
            P,
          ),
        )
        .join(""),
      { tone: "lo", free: true },
    ),
  );
  back.push(
    Dots(
      [
        at([LABEL.x + LABEL.w - 3, LABEL.y + 3, 0.8]),
        at([LABEL.x + LABEL.w - 3, LABEL.y + LABEL.d - 3, 0.8]),
      ],
      { size: 0.45 },
    ),
  );
  back.push(
    `<path class="iso-halo" d="${k.haloOf({ x: -8, y: 0, w: CW + 16, d: CD + 10, r: 4 }, 0, 6, P)}"/>`,
  );

  // ================= chassis =================
  box(
    "chassis.floor",
    [0, 0, 0],
    [CW, CD, 2],
    { tone: "lo" },
    {
      extra: Dots(
        [
          [8, 300],
          [172, 300],
          [172, 90],
          [8, 90],
        ].map(([x, y]) => at([x, y, 2])),
        { size: 0.45, tone: "lo" },
      ),
    },
  );
  box(
    "chassis.rear",
    [0, 0, 2],
    [CW, 3, CH],
    {},
    { inner: Ln(k.sideSeam({ x: 0, y: 0, w: CW, d: 3, r: 0.4 }, CH - 3, P, 2), { tone: "faint" }) },
  );
  box(
    "chassis.farwall",
    [0, 3, 2],
    [1.6, 336, CH],
    {},
    {
      extra: Ln(
        onX(1.6, [
          [150, 2],
          [150, CH],
        ]) +
          onX(1.6, [
            [290, 2],
            [290, CH],
          ]),
        { tone: "faint" },
      ),
    },
  );
  box(
    "chassis.lidrail",
    [1.6, 3, 64],
    [5, 284, 66.4],
    { tone: "lo" },
    {
      r: 0.3,
      extra: Dots(
        Array.from({ length: 11 }, (_, i) => at([3.3, 14 + i * 25, 66.4])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  box(
    "chassis.reartrim",
    [5, 3, 64],
    [178.4, 6.4, 66.4],
    { tone: "lo" },
    {
      r: 0.3,
      extra: Dots(
        Array.from({ length: 6 }, (_, i) => at([18 + i * 30, 4.7, 66.4])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  addTo(
    "chassis.rear",
    Ln(
      Array.from({ length: 14 }, (_, i) =>
        onY(3, rr(8 + i * 6.2, 50, 10.6 + i * 6.2, 61, 1.3, 3), true),
      ).join(""),
      { tone: "faint" },
    ),
  );
  addTo(
    "chassis.farwall",
    Dots(
      Array.from({ length: 24 }, (_, i) => at([1.6, 12 + Math.floor(i / 2) * 27, i % 2 ? 10 : 56])),
      { size: 0.45, tone: "lo" },
    ),
  );
  // the near side panel is cut away down to 8 units, leaving the bottom flange and the inner slide rail
  box(
    "chassis.nearcut",
    [178.4, 3, 2],
    [CW, 336, 8],
    {},
    {
      inner: Ln(
        onX(CW, [
          [3, 5],
          [336, 5],
        ]),
        { tone: "faint" },
      ),
    },
  );
  box(
    "rail.inner",
    [CW, 14, 3],
    [CW + 1.6, 322, 7.4],
    { tone: "lo" },
    {
      extra: Dots(
        Array.from({ length: 13 }, (_, i) => at([CW + 1.6, 24 + i * 24, 5.2])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );

  // front panel and rack ears
  const FRONT = CD;
  box("front.panel", [0, 336, 2], [CW, FRONT, CH], {}, { bevel: 0 });
  for (const [x0, x1] of [
    [-8, 0],
    [CW, CW + 8],
  ]) {
    const hx = (x0 + x1) / 2;
    box(
      "ear",
      [x0, 337, 2],
      [x1, FRONT, CH],
      {},
      {
        extra:
          Ln(
            onY(FRONT, rr(hx - 1.4, 4, hx + 1.4, 8.6, 1.4)) +
              onY(FRONT, rr(hx - 1.4, 30, hx + 1.4, 34.6, 1.4)),
            { tone: "lo" },
          ) + "",
      },
    );
    // handle: two standoffs and a grip bar, separate solids
    box("ear.post", [hx - 2, FRONT, 15], [hx + 2, FRONT + 6, 19], {}, { r: 1, steps: 3 });
    box("ear.post", [hx - 2, FRONT, 47], [hx + 2, FRONT + 6, 51], {}, { r: 1, steps: 3 });
    box(
      "ear.grip",
      [hx - 2.4, FRONT + 6, 13],
      [hx + 2.4, FRONT + 9.4, 53],
      {},
      {
        r: 1.6,
        steps: 4,
        bevel: 0.4,
        inner: Ln(
          onY(FRONT + 9.4, [
            [hx, 17],
            [hx, 49],
          ]),
          { tone: "faint" },
        ),
      },
    );
    // captive thumbscrew turned along +y, knurled head
    const F = G.frameOf([hx, FRONT, 61], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    const knurl = G.ribsOf(F, 2.4, 5.6, 2.7, 24, P, { fade: [0.1, 0.55], seams: true });
    turned(
      "ear.screw",
      F,
      [
        [0, 3.2],
        [1.2, 3.2],
        [1.2, 1.8],
        [2.4, 1.8],
        [2.4, 2.7],
        [5.6, 2.7],
        [6.2, 2.2],
      ],
      {},
      { extra: k.fadedSvg(knurl, { tone: "lo" }) },
    );
  }

  // drive bays: 12 U.2 carriers, one pulled half out
  const CAR = [];
  for (let i = 0; i < BAY.n; i++) {
    const x0 = BAY.x0 + i * BAY.pitch,
      x1 = x0 + BAY.pitch - 0.6;
    if (i === BAY.pulled) continue;
    CAR.push(i);
    const slots = Array.from({ length: 5 }, (_, j) =>
      onY(FRONT + 1.4, rr(x0 + 1.4, 39 + j * 3.4, x1 - 1.4, 40.4 + j * 3.4, 0.7), true),
    ).join("");
    box(
      "bay.carrier",
      [x0, FRONT, BAY.z0],
      [x1, FRONT + 1.4, BAY.z1],
      {},
      {
        extra:
          Ln(slots, { tone: "lo" }) +
          Dots([at([x0 + 2, FRONT + 1.4, 58.6]), at([x1 - 2, FRONT + 1.4, 58.6])], {
            size: 0.6,
            tone: i % 3 === 1 ? "hi" : "mid",
          }),
      },
    );
    box(
      "bay.latch",
      [x0 + 1, FRONT + 1.4, 61],
      [x1 - 1, FRONT + 2.4, 64.6],
      { tone: "mid" },
      { r: 0.4 },
    );
  }
  // the empty bay and the pulled carrier with its drive
  {
    const x0 = BAY.x0 + BAY.pulled * BAY.pitch,
      x1 = x0 + BAY.pitch - 0.6;
    // the bay opening is drawn on the panel face as an item just in front of the panel
    addTo(
      "front.panel",
      openingY(
        FRONT,
        x0,
        BAY.z0,
        x1,
        BAY.z1,
        8,
        Ln(
          onY(FRONT - 8, [
            [x0 + 2, 40],
            [x1 - 2, 40],
          ]),
          { tone: "lo" },
        ),
      ),
    );
    const y0 = FRONT,
      y1 = FRONT + BAY.pull;
    const sledTop = Ln(onZ(BAY.z1 - 0.4, rr(x0 + 1.2, y0 + 2, x1 - 1.2, y1 - 2, 0.6)), {
      tone: "faint",
    });
    box(
      "bay.sled",
      [x0 + 0.2, y0, BAY.z0 + 0.4],
      [x1 - 0.2, y1, BAY.z1 - 0.4],
      { tone: "mid" },
      {
        extra:
          sledTop +
          Ln(
            onX(x1 - 0.2, [
              [y0, 44],
              [y1, 44],
            ]) +
              onX(x1 - 0.2, [
                [y0, 58],
                [y1, 58],
              ]),
            { tone: "faint" },
          ) +
          Dots([at([x1 - 0.2, y0 + 5, 51]), at([x1 - 0.2, y1 - 5, 51])], {
            size: 0.5,
            tone: "mid",
          }),
      },
    );
    const slots = Array.from({ length: 5 }, (_, j) =>
      onY(y1 + 1.4, rr(x0 + 1.4, 39 + j * 3.4, x1 - 1.4, 40.4 + j * 3.4, 0.7), true),
    ).join("");
    box(
      "bay.carrier",
      [x0, y1, BAY.z0],
      [x1, y1 + 1.4, BAY.z1],
      { lit: false },
      {
        extra:
          Ln(slots, { tone: "lo" }) +
          Dots([at([x0 + 2, y1 + 1.4, 58.6]), at([x1 - 2, y1 + 1.4, 58.6])], {
            size: 0.6,
            tone: "hi",
          }),
      },
    );
    box("bay.latch", [x0 + 1, y1 + 1.4, 61], [x1 - 1, y1 + 2.4, 64.6], { tone: "mid" }, { r: 0.4 });
  }
  // bay frame rails on the panel face, a closed outline round the bay block
  addTo(
    "front.panel",
    Ln(
      onY(
        FRONT,
        rr(BAY.x0 - 1.4, BAY.z0 - 1.4, BAY.x0 + BAY.n * BAY.pitch + 0.8, BAY.z1 + 1.4, 1.2),
        true,
      ),
      { tone: "lo" },
    ),
  );

  // control strip: power button (turned), LEDs, a USB port, ID button
  {
    const cx = 104;
    addTo(
      "front.panel",
      Ln(onY(FRONT, rr(98, 36, 118, 66, 1.6), true), { tone: "lo" }) +
        openingY(FRONT, 107.5, 39, 114.5, 42.4, 3) +
        Dots(
          [
            [112, 56],
            [112, 52],
            [112, 48],
          ].map(([x, z]) => at([x, FRONT, z])),
          { size: 0.7, tone: "hi" },
        ) +
        k.faceTextSvg(k.sideMatrix([99.6, FRONT], 61.6, P, "left"), "8×GPU", {
          size: 2.4,
          tone: "mid",
        }),
    );
    const F = G.frameOf([cx, FRONT, 52], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    turned(
      "front.power",
      F,
      [
        [0, 3.2],
        [0.8, 3.2],
        [0.8, 2.6],
        [2, 2.6],
        [2.4, 2.2],
      ],
      { tone: "mid" },
      { inner: Ln(G.arcOf(F, 0.8, 3.2, P), { tone: "faint" }) },
    );
    const F2 = G.frameOf([cx, FRONT, 44], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    turned(
      "front.idbtn",
      F2,
      [
        [0, 1.8],
        [1.2, 1.8],
        [1.6, 1.4],
      ],
      { tone: "mid" },
    );
  }
  // perforated intake grilles: hex dot perforation inside a framed field, upper right and full-width lower
  function grille(name, x0, z0, x1, z1, pitch) {
    const dots = [];
    for (let row = 0, z = z0 + 2.2; z < z1 - 1.6; row++, z += pitch * 0.866) {
      for (let x = x0 + 2.2 + (row % 2) * pitch * 0.5; x < x1 - 1.6; x += pitch)
        dots.push(at([x, FRONT, z]));
    }
    addTo(
      "front.panel",
      Ln(onY(FRONT, rr(x0, z0, x1, z1, 1.6), true), { tone: "lo" }) +
        Ln(onY(FRONT, rr(x0 + 0.9, z0 + 0.9, x1 - 0.9, z1 - 0.9, 1), true), { tone: "faint" }) +
        `<g class="gn-perf">${Dots(dots, { size: 0.62, tone: "lo" })}</g>`,
    );
  }
  grille("front.grille", 122, 36, 175, 66, 2.6);
  grille("front.intake", 4, 6, 176, 32, 2.7);

  // ================= behind the panel: drive cage and backplane =================
  box(
    "cage",
    [2, 296, 34],
    [96, 336, 66],
    {},
    {
      extra:
        Ln(
          Array.from({ length: 10 }, (_, i) =>
            onZ(66, rr(8 + i * 8.4, 302, 12.4 + i * 8.4, 330, 0.8, 3), true),
          ).join(""),
          { tone: "faint" },
        ) +
        Ln(
          Array.from({ length: 6 }, (_, i) =>
            onX(96, rr(300 + i * 5.6, 40, 302.6 + i * 5.6, 60, 1.3, 3), true),
          ).join(""),
          { tone: "faint" },
        ) +
        Dots(
          [
            [5, 299],
            [93, 299],
            [93, 333],
            [5, 333],
          ].map(([x, y]) => at([x, y, 66])),
          { size: 0.5 },
        ),
    },
  );
  box(
    "backplane",
    [2, 294, 32],
    [96, 296, 68],
    { tone: "lo" },
    {
      extra: Dots(
        [10, 30, 50, 70, 88].map((x) => at([x, 296, 66])),
        { size: 0.45, tone: "mid" },
      ),
    },
  );
  box(
    "backplane.conn",
    [6, 290, 54],
    [22, 294, 64],
    {},
    { r: 0.6, extra: Ln(onZ(64, rr(7.4, 290.8, 20.6, 293.2, 0.4)), { tone: "faint" }) },
  );
  // front I/O board behind the control strip
  box(
    "ioboard",
    [98, 334.4, 34],
    [120, 336, 66],
    { tone: "lo" },
    { extra: Dots([at([118, 336, 62]), at([100, 336, 38])], { size: 0.45 }) },
  );

  // ================= fan wall: 5 hot-swap modules, 2 fans each =================
  box("fanboard", [FAN.x0 - 0.6, FAN.y0, 2], [FAN.x0 + FAN.n * FAN.pitch + 0.6, FAN.y1, 3.2], {
    tone: "lo",
  });
  for (let i = 0; i <= FAN.n; i++) {
    const x = FAN.x0 + i * FAN.pitch;
    box(
      "fan.divider",
      [x - 0.6, FAN.y0, 3.2],
      [x + 0.6, FAN.y1, 66],
      { tone: "lo" },
      {
        inner: Ln(
          onY(FAN.y1, [
            [x, 3.2],
            [x, 66],
          ]),
          { tone: "faint" },
        ),
      },
    );
  }
  function fanModule(i, lift) {
    const x0 = FAN.x0 + i * FAN.pitch + 0.6,
      x1 = x0 + FAN.pitch - 1.2;
    const z0 = 3.2 + lift,
      z1 = 66 + lift;
    const cx = (x0 + x1) / 2;
    const pre = lift ? "lifted." : "";
    const topSlots = [x0 + 3, x1 - 9]
      .map((sx) =>
        Array.from({ length: 4 }, (_, j) =>
          onZ(z1, rr(sx, FAN.y0 + 3 + j * 5.4, sx + 6, FAN.y0 + 4.4 + j * 5.4, 0.7, 3), true),
        ).join(""),
      )
      .join("");
    let face = "";
    {
      // the intake face: two 80 mm fans behind finger guards, drawn in the plane of the face
      const y = FAN.y1;
      face += Ln(onY(y, rr(x0 + 1, z0 + 1, x1 - 1, z1 - 1, 1.6), true), { tone: "faint" });
      for (const zc of [z0 + 16.4, z0 + 46.4]) {
        const ring = (r) => onY(y, circle(cx, zc, r, 56), true);
        face += `<path class="gn-dark" d="${ring(14.2)}"/>`;
        const blades = [];
        for (let b = 0; b < 7; b++) {
          const a0 = (b / 7) * 2 * Math.PI + 0.3;
          const pts = [];
          for (let t = 0; t <= 1.0001; t += 0.125)
            pts.push([
              cx + (5 + 8.6 * t) * Math.cos(a0 + 0.55 * t),
              zc + (5 + 8.6 * t) * Math.sin(a0 + 0.55 * t),
            ]);
          for (let t = 1; t >= -0.0001; t -= 0.125)
            pts.push([
              cx + (5 + 8.6 * t) * Math.cos(a0 + 0.55 * t + 0.42 - 0.12 * t),
              zc + (5 + 8.6 * t) * Math.sin(a0 + 0.55 * t + 0.42 - 0.12 * t),
            ]);
          blades.push(onY(y - 3, pts, true));
        }
        face +=
          `<path class="iso-shade" data-shade="2" d="${blades.join("")}"/>` +
          Ln(blades.join(""), { tone: "lo" });
        face +=
          `<path class="iso-top" d="${onY(y - 2, circle(cx, zc, 5, 32), true)}"/>` +
          Ln(onY(y - 2, circle(cx, zc, 5, 32), true) + onY(y - 2, circle(cx, zc, 2.2, 20), true), {
            tone: "lo",
          });
        // finger guard: three rings and four spokes that end on the rings
        const spokes = [0, 1, 2, 3]
          .map((q) => {
            const a = (q * Math.PI) / 2 + Math.PI / 4;
            return onY(y, [
              [cx + 2.4 * Math.cos(a), zc + 2.4 * Math.sin(a)],
              [cx + 14.2 * Math.cos(a), zc + 14.2 * Math.sin(a)],
            ]);
          })
          .join("");
        face += Ln(ring(14.2) + ring(10.4) + ring(6.6) + ring(2.4) + spokes, { tone: "mid" });
        face += Dots(
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([sx, sz]) => at([cx + sx * 15.2, y, zc + sz * 13.2])),
          { size: 0.5, tone: "mid" },
        );
      }
    }
    box(
      `${pre}fan.module`,
      [x0, FAN.y0, z0],
      [x1, FAN.y1, z1],
      { lit: false },
      {
        bevel: 0.6,
        extra:
          Ln(topSlots, { tone: "faint" }) +
          face +
          Ln(
            Array.from({ length: 3 }, (_, j) =>
              onX(
                x1,
                rr(FAN.y0 + 4 + j * 6.4, z0 + 8, FAN.y0 + 6.4 + j * 6.4, z1 - 8, 1.2, 3),
                true,
              ),
            ).join(""),
            { tone: "faint" },
          ) +
          Dots([at([x0 + 2.4, FAN.y1 - 2.4, z1])], { size: 0.7, tone: lift ? "hi" : "mid" }),
      },
    );
    // pull handle: two posts and a bar along y, and a latch tab
    box(
      `${pre}fan.post`,
      [cx - 1.6, FAN.y0 + 4, z1],
      [cx + 1.6, FAN.y0 + 7, z1 + 2.6],
      {},
      { r: 0.6 },
    );
    box(
      `${pre}fan.post`,
      [cx - 1.6, FAN.y1 - 7, z1],
      [cx + 1.6, FAN.y1 - 4, z1 + 2.6],
      {},
      { r: 0.6 },
    );
    box(
      `${pre}fan.handle`,
      [cx - 1.8, FAN.y0 + 3, z1 + 2.6],
      [cx + 1.8, FAN.y1 - 3, z1 + 4],
      {},
      { r: 0.9, steps: 3, bevel: 0.3 },
    );
    box(
      `${pre}fan.latch`,
      [x1 - 7, FAN.y1 - 0.2, z1 - 5],
      [x1 - 2, FAN.y1 + 1.2, z1 - 0.6],
      { tone: "lo" },
      { r: 0.3 },
    );
  }
  for (let i = 0; i < FAN.n; i++) fanModule(i, i === FAN.pulled ? FAN.lift : 0);
  {
    // the empty slot shows the fan board's blind-mate connector
    const x0 = FAN.x0 + FAN.pulled * FAN.pitch;
    box(
      "fan.connector",
      [x0 + 11, FAN.y0 + 8, 3.2],
      [x0 + 23, FAN.y0 + 16, 7],
      {},
      {
        r: 0.5,
        extra: Ln(onZ(7, rr(x0 + 12.2, FAN.y0 + 9.2, x0 + 21.8, FAN.y0 + 14.8, 0.4)), {
          tone: "faint",
        }),
      },
    );
  }

  // ================= HGX baseboard: 8 GPUs, 4 NVSwitches =================
  box(
    "hgx.board",
    [6, 144, 2],
    [178, 252, 4.5],
    { tone: "lo" },
    {
      extra: Dots(
        [
          [9, 147],
          [175, 147],
          [175, 249],
          [9, 249],
          [92, 147],
          [92, 249],
        ].map(([x, y]) => at([x, y, 4.5])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  const GPU_X = (i) => 10 + 41.5 * i;
  const GPU_Y = [148, 208];
  const LIT_GPU = 7;
  let gpuIndex = 0;
  for (const y0 of GPU_Y) {
    for (let i = 0; i < 4; i++) {
      const x0 = GPU_X(i);
      const lit = gpuIndex === LIT_GPU;
      box(
        "gpu.sxm",
        [x0, y0, 4.5],
        [x0 + 38, y0 + 40, 5.5],
        { tone: "lo" },
        {
          extra: Ln(onZ(5.5, rr(x0 + 1.4, y0 + 1.4, x0 + 36.6, y0 + 38.6, 0.8)), { tone: "faint" }),
        },
      );
      box(
        "gpu.base",
        [x0 + 1, y0 + 1, 5.5],
        [x0 + 37, y0 + 39, 9],
        { tone: "mid" },
        { r: 0.8, bevel: 0.4 },
      );
      for (const [sx, sy] of [
        [x0 + 2.8, y0 + 4],
        [x0 + 2.8, y0 + 36],
        [x0 + 35.2, y0 + 4],
        [x0 + 35.2, y0 + 36],
      ]) {
        const shape = record(A.cylinder(sx, sy, 1.3, 9, 2.6, { name: "gpu.screw" }));
        put(
          "gpu.screw",
          [sx, sy, 10],
          S(k.cylinder(sx, sy, 1.3, 9, 2.6, P, 16), { tone: "mid" }) +
            Ln(k.ring(sx, sy, 0.6, 11.6, P, 10), { tone: "lo" }),
          [shape],
        );
      }
      const FINS = [
        [x0 + 5, y0 + 1, 9],
        [x0 + 33, y0 + 39, 58],
      ];
      // heat-pipe ends showing through the outer fin, two rows of four
      const pipes = [];
      for (const z of [20, 30])
        for (let j = 0; j < 4; j++)
          pipes.push(onX(x0 + 33, circle(y0 + 7 + j * 8.4, z, 1.5, 16), true));
      box(
        "gpu.fins",
        FINS[0],
        FINS[1],
        { tone: "hi", lit },
        {
          r: 0.3,
          bevel: 0.5,
          inner:
            finLines(FINS[0], FINS[1], 1.4) +
            Ln(pipes.join(""), { tone: "mid" }) +
            Ln(onX(x0 + 33, rr(y0 + 3, 40, y0 + 37, 52, 1.2), true), { tone: "faint" }) +
            Ln(
              [0, 1, 2]
                .map((j) =>
                  onX(x0 + 33, [
                    [y0 + 6, 43 + j * 3.4],
                    [y0 + 6 + [22, 16, 19][j], 43 + j * 3.4],
                  ]),
                )
                .join(""),
              { tone: "faint", free: true },
            ),
        },
      );
      box(
        "gpu.bar",
        [x0 + 4, y0 + 18, 58],
        [x0 + 34, y0 + 22, 59.4],
        { tone: "mid" },
        {
          r: 0.5,
          extra: Dots([at([x0 + 6, y0 + 20, 59.4]), at([x0 + 32, y0 + 20, 59.4])], {
            size: 0.5,
            tone: "hi",
          }),
        },
      );
      gpuIndex++;
    }
  }
  for (let i = 0; i < SPEC.nvswitches; i++) {
    const x0 = 14 + 41.5 * i;
    box("nvswitch.base", [x0, 191, 4.5], [x0 + 30, 205, 7.5], { tone: "lo" }, { r: 0.6 });
    const F0 = [x0 + 2, 191.5, 7.5],
      F1 = [x0 + 28, 204.5, 20];
    box(
      "nvswitch.fins",
      F0,
      F1,
      { tone: "mid" },
      { r: 0.3, bevel: 0.4, inner: finLines(F0, F1, 1.3) },
    );
  }
  box(
    "hgx.power",
    [163, 144, 4.5],
    [177, 147.6, 11],
    {},
    { r: 0.6, extra: Ln(onZ(11, rr(164.2, 144.8, 175.8, 146.8, 0.5), true), { tone: "faint" }) },
  );

  // ================= motherboard: 2 CPUs, 24 DIMMs =================
  box(
    "mobo",
    [6, 6, 2],
    [98, 142, 4],
    { tone: "lo" },
    {
      extra: Dots(
        [
          [9, 9],
          [95, 9],
          [9, 139],
          [95, 139],
        ].map(([x, y]) => at([x, y, 4])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  box(
    "mobo",
    [98, 82, 2],
    [178, 142, 4],
    { tone: "lo" },
    {
      extra: Dots(
        [
          [175, 85],
          [175, 139],
        ].map(([x, y]) => at([x, y, 4])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  for (const cx of [44, 125]) {
    box("cpu.socket", [cx - 17, 92, 4], [cx + 17, 134, 6], { tone: "lo" }, { r: 0.8 });
    const F0 = [cx - 15, 94, 6],
      F1 = [cx + 15, 132, 30];
    box("cpu.fins", F0, F1, { tone: "mid" }, { r: 0.3, bevel: 0.4, inner: finLines(F0, F1, 1.5) });
    for (const side of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const x = side < 0 ? cx - 36 + j * 3 : cx + 19.6 + j * 3;
        const chips = Array.from({ length: 8 }, (_, c) =>
          onX(x + 1.3, rr(91 + c * 5.8, 9, 95.4 + c * 5.8, 13.4, 0.3, 2), true),
        ).join("");
        const shapes = [
          record(A.slab({ x, y: 87, w: 1.6, d: 52, r: 0.2 }, 4, 1.6, { name: "dimm.socket" }, 2)),
          record(
            A.slab(
              { x: x + 0.3, y: 88.5, w: 1, d: 49, r: 0.2 },
              5.6,
              11.4,
              { name: "dimm.board" },
              2,
            ),
          ),
          record(A.slab({ x, y: 84.6, w: 1.6, d: 2.4, r: 0.2 }, 4, 8, { name: "dimm.latch" }, 2)),
          record(A.slab({ x, y: 139, w: 1.6, d: 2.4, r: 0.2 }, 4, 8, { name: "dimm.latch" }, 2)),
        ];
        const svg =
          S(k.slabOf({ x, y: 84.6, w: 1.6, d: 2.4, r: 0.2 }, 4, 8, P, 2), { tone: "mid" }) +
          S(k.slabOf({ x, y: 87, w: 1.6, d: 52, r: 0.2 }, 4, 1.6, P, 2), { tone: "lo" }) +
          S(k.slabOf({ x: x + 0.3, y: 88.5, w: 1, d: 49, r: 0.2 }, 5.6, 11.4, P, 2), {
            tone: "mid",
            inner: Ln(chips, { tone: "faint" }),
          }) +
          S(k.slabOf({ x, y: 139, w: 1.6, d: 2.4, r: 0.2 }, 4, 8, P, 2), { tone: "mid" });
        COUNT.dimm = (COUNT.dimm ?? 0) + 1;
        put("dimm", [x + 0.8, 113, 10], svg, shapes);
      }
    }
  }
  // small board parts: BMC, coin cell (turned), M.2 boot drive
  box("mobo.bmc", [84, 26, 4], [94, 36, 5.4], { tone: "mid" }, { r: 0.4 });
  turned(
    "mobo.cell",
    G.frameOf([90, 50, 4], [0, 0, 1], [1, 0, 0], [0, 1, 0]),
    [
      [0, 3],
      [1.4, 3],
      [1.4, 2.6],
      [1.8, 2.6],
    ],
    { tone: "mid" },
  );
  box(
    "mobo.m2",
    [86, 58, 4],
    [94, 80, 5],
    { tone: "mid" },
    { r: 0.3, extra: Ln(onZ(5, rr(87, 60, 93, 70, 0.3, 2), true), { tone: "faint" }) },
  );

  // ================= PCIe NICs on the rear left =================
  for (const x of [16, 36, 56, 76]) {
    box("nic.slot", [x - 0.4, 22, 4], [x + 1.6, 70, 7.4], { tone: "lo" }, { r: 0.3 });
    box(
      "nic.bracket",
      [x - 1, 3, 4],
      [x + 1.6, 5.6, 46],
      { tone: "mid" },
      { r: 0.2, extra: Dots([at([x + 1.6, 4.3, 43])], { size: 0.5 }) },
    );
    box(
      "nic.pcb",
      [x, 5.6, 7.4],
      [x + 1.2, 76, 40],
      { tone: "lo" },
      { r: 0.2, extra: Ln(onX(x + 1.2, rr(26, 9, 36, 13, 0.4, 2), true), { tone: "faint" }) },
    );
    const F0 = [x + 1.2, 40, 14],
      F1 = [x + 6.4, 62, 32];
    box("nic.sink", F0, F1, { tone: "mid" }, { r: 0.3, inner: finLines(F0, F1, 1.3) });
    if (x === 16)
      box(
        "nic.retainer",
        [1.6, 44, 40],
        [84, 50, 42.4],
        { tone: "lo" },
        {
          r: 0.4,
          bevel: 0.3,
          extra: Dots([at([4, 47, 42.4]), at([82, 47, 42.4])], { size: 0.5, tone: "mid" }),
        },
      );
    box(
      "nic.qsfp",
      [x + 1.2, 6, 20],
      [x + 5.4, 22, 36],
      { tone: "mid" },
      {
        r: 0.3,
        extra: Ln(
          onX(x + 5.4, [
            [6, 28],
            [22, 28],
          ]),
          { tone: "faint" },
        ),
      },
    );
  }

  // ================= PSUs and the power distribution board =================
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 3; i++) {
      const x0 = 101.6 + 25.6 * i,
        x1 = x0 + 25.4;
      const z0 = 2 + row * 16,
        z1 = z0 + 16;
      let extra = "";
      if (row === 1) {
        const vents = [];
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 8; c++)
            vents.push(at([x0 + 3 + c * 2.8 + (r % 2) * 1.4, 52 + r * 2.4, z1]));
        extra =
          Dots(vents, { size: 0.55, tone: "lo" }) +
          Ln(onZ(z1, rr(x0 + 3, 10, x1 - 3, 26, 0.8)), { tone: "faint" }) +
          Ln(
            [14, 10, 12]
              .map((w, j) =>
                onZ(z1, [
                  [x0 + 5, 13.5 + j * 3.6],
                  [x0 + 5 + w, 13.5 + j * 3.6],
                ]),
              )
              .join(""),
            { tone: "lo", free: true },
          );
      }
      box(
        "psu",
        [x0, 3, z0],
        [x1, 76, z1],
        { tone: "mid" },
        {
          r: 0.6,
          bevel: row ? 0.5 : 0,
          inner: Ln(k.sideSeam({ x: x0, y: 3, w: x1 - x0, d: 73, r: 0.6 }, z0 + 4, P, 2), {
            tone: "faint",
          }),
          extra:
            extra +
            Dots([at([x1, 70, z0 + 10]), at([x1, 10, z0 + 10])], { size: 0.45, tone: "mid" }),
        },
      );
    }
  }
  box(
    "pdb",
    [100, 76, 2],
    [178.2, 78, 42],
    { tone: "lo" },
    {
      extra: Dots(
        [
          [103, 39],
          [175, 39],
          [103, 6],
          [175, 6],
        ].map(([x, z]) => at([x, 78, z])),
        { size: 0.5, tone: "mid" },
      ),
    },
  );
  box(
    "pdb.busbar",
    [106, 78, 8],
    [150, 80.4, 12],
    { tone: "mid" },
    {
      r: 0.3,
      extra: Dots(
        [112, 128, 144].map((x) => at([x, 80.4, 10])),
        { size: 0.55, tone: "hi" },
      ),
    },
  );
  for (const x of [110, 120, 130, 140]) {
    const F = G.frameOf([x, 78, 24], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    turned(
      "pdb.cap",
      F,
      [
        [0, 3.6],
        [8.6, 3.6, 1],
        [9.4, 3.2, 1],
        [9.8, 2.2, 1],
      ],
      { tone: "mid" },
      { inner: Ln(G.arcOf(F, 1.4, 3.6, P), { tone: "faint" }) },
    );
  }
  box("pdb.conn", [163, 78, 26], [177, 83, 36], {}, { r: 0.6 });

  // ================= cables, routed by tube.mjs =================
  // three 12 V feeds from the PDB down the cut-away side to the HGX power header
  [167, 170.8, 174.6].forEach((x, i) => {
    cable(
      `cable.power${i}`,
      [
        [x, 83, 31],
        [x, 88, 31],
        [x, 92, 9 - i * 0.0],
        [x, 136, 9 - i * 0.0],
        [x, 140, 9 - i * 0.0],
      ].map((p, j) => (j === 4 ? [x, 144, 7.5] : j >= 2 ? [x, p[1], 7.5] : p)),
      1.1,
      { bundle: "power", tone: "mid" },
    );
  });
  // two slimline cables from the backplane along the far-wall channel to the HGX host connector
  box(
    "hgx.hostconn",
    [6.5, 190, 4.5],
    [12.5, 206, 9.5],
    {},
    { r: 0.5, extra: Ln(onZ(9.5, rr(7.4, 191, 11.6, 205, 0.4)), { tone: "faint" }) },
  );
  [
    [10, 4.2, 60, 194],
    [17, 5.6, 57, 202],
  ].forEach(([x, lane, z, yEnd], i) => {
    cable(
      `cable.nvme${i}`,
      [
        [x, 290, z],
        [x, 285, z],
        [lane, 285, z],
        [lane, yEnd, z],
        [9.5, yEnd, z],
        [9.5, yEnd, 9.5],
      ],
      0.8,
      { bundle: "nvme", tone: "mid", bend: 2.4, maxLength: 6 },
    );
  });

  A.settle(R, P);
  R.items.sort((a: Any, b: Any) => a.key - b.key);

  const READOUT = `${SPEC.gpus} GPU · ${SPEC.nvswitches} NVSwitch · ${SPEC.cpus * SPEC.dimmsPerCpu} DIMM · ${SPEC.fans} fans · ${SPEC.psus}×${SPEC.psuWatts / 1000} kW`;
  return { R, back, READOUT, CABLES, COUNT };
}

const LABEL_TEXT =
  "A 4U eight-GPU server node on a bench plate, lid off and its near side panel cut away: twelve U.2 drive carriers (one pulled out) and perforated intakes behind rack ears with handles and thumbscrews, a wall of five hot-swap fan modules (one lifted to show its two fans), eight SXM GPU modules with tall finned heat sinks around four NVSwitch heat sinks, two CPU heat sinks with 24 DIMMs, four PCIe NICs, six power supplies behind a power distribution board, and cables to the GPU board and the drive backplane.";

const CSS = `.gn-dark{fill:var(--anatomy-shade-0);stroke:none}`;

/** The recorded scene and projection, for the audit test. */
export const gpuNodeScene = () => ({ ...buildNode(), P });

export const gpuNodeFigure: DeviceFigureDef = {
  type: "gpu-node",
  poses: ["open"],
  build(): DeviceFigureBuild {
    const { R, back, READOUT } = buildNode();
    return {
      width: W,
      height: H,
      label: LABEL_TEXT,
      fig: "Fig 1",
      title: "4U 8-GPU server node",
      hint: "Lid off · near side cut away",
      readout: READOUT,
      back: back.join(""),
      items: R.items.map((it: Any) => ({ name: it.name, svg: it.svg })),
      css: CSS,
    };
  },
};
