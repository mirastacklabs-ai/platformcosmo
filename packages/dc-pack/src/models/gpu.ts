/**
 * The 8-GPU node (`gpu-node`; architecture `gpu` and `inference-server`), in the kit's local
 * frame (mm; x width, y depth with the front at +y, z up; see kit.ts).
 *
 * - far: the generic far model.
 * - near (lid on): rack ears, a front of eight drive bays, a label and status LED, an intake
 *   vent and the fan wall (the subject, group `fan-wall`); the lid with its seams and vents on
 *   top, vents on the sides and, seen from the rear when turned, the PSUs and ports.
 * - open (lid off): a cut-away tray (only the two walls behind the contents), a fan wall, the
 *   GPU tray with eight shared modules (baseboard plus a fin block, group `gpu-modules`, the
 *   subject), four switch chips with small fin blocks, 16 DIMMs, two risers and two PSUs at the
 *   rear.
 *
 * Everything is a rectangular part with decor in mm; hidden faces of material parts carry a
 * `deep` inset so no visible face of the model is bare in either orientation. Each part sits
 * flush against the next, so top-level boxes touch but never overlap.
 */
import type { FaceFeature } from "@platformcosmo/core";
import { farBands, farModel } from "./far.js";
import type { KitFeature, ModelDef, ModelKit, Side } from "./kit.js";

type R = readonly [number, number, number, number];
type Role = FaceFeature["role"];

const slots = (
  rectMm: R,
  cols: number,
  rows: number,
  role: Role = "slot",
  nest = false,
): KitFeature => ({
  kind: "slots",
  cols,
  rows,
  round: false,
  role,
  rectMm,
  ...(nest ? { nest } : {}),
});
const inset = (rectMm: R, role: Role = "deep", nest = false): KitFeature => ({
  kind: "inset",
  role,
  rectMm,
  ...(nest ? { nest } : {}),
});
const seam = (rectMm: R, along: "u" | "v"): KitFeature => ({
  kind: "seam",
  along,
  role: "rule",
  rectMm,
});
const screw = (u: number, v: number, d = 8): KitFeature => ({
  kind: "screw",
  role: "screw",
  rectMm: [u, v, d, d],
});
const port = (kind: "rj45" | "qsfp" | "power", rectMm: R): KitFeature => ({
  kind: "port",
  port: kind,
  role: "hole",
  rectMm,
});

/** A full-face `deep` inset on a face nobody sees from the world, so the part has no bare face. */
function hide(k: ModelKit, id: string, side: Side, w: number, h: number): void {
  k.feature(id, side, inset([0, 0, w, h]));
}

const EAR = 28;
const FRONT_DEPTH = 30;
const REAR_DEPTH = 16;
const MARGIN = 4;
/** Fan size and spacing on the front. */
const FAN_W = 76;
const FAN_GAP = 4;

interface Dims {
  W: number;
  D: number;
  H: number;
  /** Inner x range of the front items and the open tray floor. */
  x0: number;
  x1: number;
  /** Top band (bays, label), fan band and the vent between them. */
  bayH: number;
  fanH: number;
}

function dims(k: ModelKit): Dims {
  const H = k.heightMm;
  return {
    W: k.widthMm,
    D: k.depthMm,
    H,
    x0: EAR + MARGIN,
    x1: k.widthMm - EAR - MARGIN,
    bayH: H * 0.27,
    fanH: H * 0.44,
  };
}

/** Rack ears at the front edges: a handle and two screws each. */
function ears(k: ModelKit, d: Dims): void {
  for (const [id, x] of [
    ["ear-l", 0],
    ["ear-r", d.W - EAR],
  ] as const) {
    k.part(id, [x, d.D - 4, 0], [EAR, 4, d.H], { material: "chassis" });
    k.feature(id, "front", {
      kind: "handle",
      role: "bevel",
      rectMm: [5, d.H * 0.4, 18, d.H * 0.22],
    });
    k.feature(id, "front", screw(10, d.H * 0.12));
    k.feature(id, "front", screw(10, d.H * 0.78));
  }
}

/** Eight shared drive bays in a row along the top of the front. */
function bays(k: ModelKit, d: Dims, key: string): void {
  const y = d.D - FRONT_DEPTH;
  for (let i = 0; i < 8; i++) {
    const id = `bay-${i}`;
    const at: [number, number, number] = [d.x0 + i * 51, y, d.H - d.bayH];
    const size: [number, number, number] = [48, FRONT_DEPTH, d.bayH];
    k.sub(id, at, size, { shareKey: key }, (s) => {
      s.part(`${id}.face`, at, size, { material: "chassis" });
      s.feature(`${id}.face`, "front", {
        kind: "bay",
        role: "led-on",
        rectMm: [2, 2, 44, d.bayH - 4],
      });
    });
  }
}

/** The label plate and the status LED at the end of the bay row. */
function label(k: ModelKit, d: Dims): void {
  const x = d.x0 + 8 * 51 + 2;
  const w = d.x1 - x;
  k.part("label", [x, d.D - FRONT_DEPTH, d.H - d.bayH], [w, FRONT_DEPTH, d.bayH], {
    material: "chassis",
    bevelMm: 1,
  });
  k.feature("label", "front", {
    kind: "plate",
    lines: 2,
    role: "bevel",
    rectMm: [4, 6, w - 22, d.bayH - 12],
  });
  k.feature("label", "front", {
    kind: "led",
    role: "led",
    rectMm: [w - 14, (d.bayH - 8) / 2, 8, 8],
  });
}

function near(k: ModelKit): void {
  const d = dims(k);
  const { W, D, H } = d;
  const fy = D - FRONT_DEPTH;
  ears(k, d);
  bays(k, d, "gpu-node.near.bay");
  label(k, d);

  // The fan wall: six grilles in a row along the bottom of the front.
  for (let i = 0; i < 6; i++) {
    const id = `fan-${i}`;
    k.part(id, [d.x0 + i * (FAN_W + FAN_GAP), fy, 0], [FAN_W, FRONT_DEPTH, d.fanH], {
      material: "subject",
      group: "fan-wall",
      bevelMm: 1.5,
    });
    const c = FAN_W - 6;
    k.feature(id, "front", inset([3, 3, c, d.fanH - 6], "deep"));
    k.feature(id, "front", {
      kind: "grille-round",
      rings: 4,
      role: "ink",
      nest: true,
      rectMm: [3, (d.fanH - c) / 2, c, c],
    });
    hide(k, id, "rear", FAN_W, d.fanH);
  }

  // The intake vent between the fans and the bays.
  const vy = d.fanH + 2;
  const vh = H - d.bayH - 2 - vy;
  const vw = d.x1 - d.x0;
  k.part("intake", [d.x0, fy, vy], [vw, FRONT_DEPTH, vh], { material: "chassis", bevelMm: 1 });
  k.feature("intake", "front", slots([6, 4, vw - 12, vh - 8], 32, 2));
  k.feature("intake", "top", slots([6, 4, vw - 12, FRONT_DEPTH - 8], 32, 1));
  hide(k, "intake", "rear", vw, vh);

  // The lid and walls: one body between the front and the rear panel.
  const bw = W - 2 * EAR;
  const bd = D - FRONT_DEPTH - REAR_DEPTH;
  k.part("body", [EAR, REAR_DEPTH, 0], [bw, bd, H], { material: "chassis", bevelMm: 2 });
  hide(k, "body", "front", bw, H);
  hide(k, "body", "rear", bw, H);
  k.feature("body", "top", seam([0, 24, bw, 0], "u"));
  k.feature("body", "top", seam([0, bd - 24, bw, 0], "u"));
  k.feature("body", "top", slots([30, 60, bw - 60, 150], 18, 3));
  k.feature("body", "top", slots([30, bd - 24 - 36 - 190, bw - 60, 190], 18, 4));
  for (const side of ["right", "left"] as const) {
    k.feature("body", side, slots([80, H * 0.3, 320, H * 0.4], 22, 3));
    k.feature("body", side, {
      kind: "plate",
      lines: 3,
      role: "bevel",
      rectMm: [bd - 190, H * 0.3, 130, H * 0.4],
    });
  }

  // The rear panel: two PSU bays and the port field (seen when turned).
  k.part("rear", [EAR, 0, 0], [bw, REAR_DEPTH, H], { material: "chassis", bevelMm: 2 });
  hide(k, "rear", "front", bw, H);
  const ph = H - 28;
  for (const u of [14, 174]) {
    k.feature("rear", "rear", inset([u, 14, 150, ph], "slot"));
    k.feature("rear", "rear", slots([u + 8, 14 + ph * 0.08, 134, ph * 0.45], 12, 4, "hole", true));
    k.feature("rear", "rear", {
      kind: "handle",
      role: "bevel",
      nest: true,
      rectMm: [u + 16, 14 + ph * 0.6, 118, ph * 0.28],
    });
  }
  const row = H * 0.13;
  k.feature("rear", "rear", {
    kind: "plate",
    lines: 1,
    role: "bevel",
    rectMm: [346, H * 0.12, 90, row],
  });
  k.feature("rear", "rear", {
    kind: "led",
    role: "led",
    rectMm: [446, H * 0.12 + row / 2 - 4, 8, 8],
  });
  k.feature("rear", "rear", port("rj45", [346, H * 0.36, 34, row]));
  k.feature("rear", "rear", port("rj45", [388, H * 0.36, 34, row]));
  k.feature("rear", "rear", port("power", [430, H * 0.36, 40, row]));
  for (let i = 0; i < 4; i++)
    k.feature("rear", "rear", port("qsfp", [346 + i * 31, H * 0.6, 28, row]));
  k.feature("rear", "rear", screw(348, H * 0.82, 6));
  k.feature("rear", "rear", screw(462, H * 0.82, 6));
}

function open(k: ModelKit): void {
  const d = dims(k);
  const { W, D, H } = d;
  const turned = k.turned;
  const fw = d.x1 - d.x0;
  const floorZ = 3;
  ears(k, d);
  bays(k, d, "gpu-node.open.bay");
  label(k, d);

  // The tray: a floor and the two walls behind the contents (the near walls are cut away).
  const y0 = turned ? 0 : 4;
  k.part("floor", [d.x0, y0, 0], [fw, D - y0, floorZ], { material: "chassis" });
  k.feature("floor", "top", inset([3, 3, fw - 6, D - y0 - 6], "deep"));
  // A service label between the DIMM banks: top-face v runs from the front edge back.
  k.feature("floor", "top", {
    kind: "plate",
    lines: 2,
    role: "bevel",
    nest: true,
    rectMm: [200 - d.x0, D - 245, 130, 30],
  });
  const wallX = turned ? W - EAR - MARGIN : EAR;
  const wall = turned ? "wall-r" : "wall-l";
  k.part(wall, [wallX, 0, 0], [MARGIN, D, H], { material: "chassis" });
  k.feature(wall, turned ? "left" : "right", slots([80, H * 0.3, 280, H * 0.4], 14, 3));
  k.feature(wall, turned ? "left" : "right", seam([0, H * 0.18, D, 0], "u"));
  if (!turned) {
    k.part("wall-rear", [d.x0, 0, 0], [fw, 4, H], { material: "chassis" });
    k.feature("wall-rear", "front", slots([40, H * 0.2, 150, H * 0.5], 10, 4));
    k.feature("wall-rear", "front", slots([fw - 190, H * 0.2, 150, H * 0.5], 10, 4));
  }

  // The fan wall: six chassis fans, each with a rotor guard drawn as a round grille.
  const fanZ = floorZ;
  for (let i = 0; i < 6; i++) {
    const id = `fan-${i}`;
    const at: [number, number, number] = [d.x0 + i * (FAN_W + FAN_GAP), D - 56, fanZ];
    const size: [number, number, number] = [FAN_W, 56, d.fanH];
    k.shape(id, "fan", at, size, { shareKey: "gpu-node.open.fan" }, (s) => {
      const c = Math.min(FAN_W - 6, d.fanH - 6);
      const gid = `${id}.guard`;
      s.part(gid, [at[0] + 3, at[1] + 54.5, fanZ + 3], [FAN_W - 6, 1.5, d.fanH - 6], {
        material: "chassis",
      });
      const rect: R = [(FAN_W - 6 - c) / 2, (d.fanH - 6 - c) / 2, c, c];
      s.feature(gid, "front", { kind: "grille-round", rings: 4, role: "ink", rectMm: rect });
      s.feature(gid, "rear", { kind: "grille-round", rings: 4, role: "ink", rectMm: rect });
    });
  }

  // The GPU tray: two rows of four shared modules, a baseboard under a fin block each.
  const mod = 110;
  const gap = (fw - 4 * mod) / 5;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c;
      const id = `gpu-${i}`;
      const x = d.x0 + gap + c * (mod + gap);
      const y = r === 0 ? 490 : 622;
      k.sub(id, [x, y, floorZ], [mod, mod, 60], { shareKey: "gpu-node.open.gpu-module" }, (s) => {
        s.part(`${id}.board`, [x, y, floorZ], [mod, mod, 4], {
          material: "subject",
          group: "gpu-modules",
          bevelMm: 1,
        });
        s.part(`${id}.fins`, [x + 4, y + 4, floorZ + 4], [mod - 8, mod - 8, 56], {
          material: "subject",
          group: "gpu-modules",
          fins: { axis: "x", count: 18, baseMm: 4, thickness: 0.5 },
        });
      });
    }
  }

  // Four switch chips behind the GPU tray: a die under a small fin block.
  for (let c = 0; c < 4; c++) {
    const id = `switch-${c}`;
    const x = d.x0 + gap + c * (mod + gap) + (mod - 60) / 2;
    k.sub(id, [x, 420, floorZ], [60, 44, 22], { shareKey: "gpu-node.open.switch-chip" }, (s) => {
      s.part(`${id}.die`, [x, 420, floorZ], [60, 44, 6], { tone: "muted" });
      s.part(`${id}.fins`, [x + 6, 424, floorZ + 6], [48, 36, 16], {
        material: "chassis",
        fins: { axis: "y", count: 8, baseMm: 2, thickness: 0.5 },
      });
    });
  }

  // Memory: two banks of eight DIMMs flanking the middle of the board.
  for (const bank of [0, 1]) {
    const x = bank === 0 ? d.x0 + 4 : d.x1 - 4 - 133.35;
    for (let j = 0; j < 8; j++) {
      k.shape(`dimm-${bank * 8 + j}`, "dimm", [x, 240 + j * 14, floorZ], [133.35, 4, 38], {
        shareKey: "gpu-node.open.dimm",
      });
    }
  }

  // Two risers standing in the rear-right.
  for (let j = 0; j < 2; j++) {
    k.shape(`riser-${j}`, "riser", [250, 130 + j * 30, floorZ], [130, 12, 100], {
      shareKey: "gpu-node.open.riser",
    });
  }

  // Two PSUs at the rear.
  for (let j = 0; j < 2; j++) {
    k.shape(`psu-${j}`, "psu", [d.x0 + 8 + j * 100, y0 + 4, floorZ], [92, 185, 60], {
      shareKey: "gpu-node.open.psu",
    });
  }
}

export const gpuNode: ModelDef = {
  dcTypes: ["gpu-node"],
  nodeTypes: ["gpu", "inference-server"],
  lods: ["far", "near", "open"],
  build(k, lod) {
    if (lod === "near") near(k);
    else if (lod === "open") open(k);
    else farModel(k, { bands: farBands(k) });
  },
};
