// Generates kit-fixtures.json from the ORIGINAL anatomy skill kit (MIT, Copyright (c) 2026 Ryan).
// It needs a copy of that kit (iso-kit.mjs, lathe.mjs, tube.mjs, audit.mjs) and is NOT run by CI;
// the committed JSON is what kit-parity.test.ts replays through the TypeScript port.
//   scripts/pc exec node packages/core/test/figure/kit-fixtures.gen.mjs <kit directory>
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = resolve(process.argv[2] ?? "");
const load = (f) => import(pathToFileURL(join(dir, f)).href);
const mods = {
  "iso-kit": await load("iso-kit.mjs"),
  lathe: await load("lathe.mjs"),
  tube: await load("tube.mjs"),
  audit: await load("audit.mjs"),
};
const G = mods.lathe;
const A = mods.audit;

// Exact serialisation: NaN, +-Infinity, -0 and undefined are tagged so a JSON round trip cannot hide them.
// kit-parity.test.ts uses the same replacer.
const tagged = (key, v) => {
  if (v === undefined) return { $undef: true };
  if (typeof v === "number") {
    if (Number.isNaN(v)) return { $num: "NaN" };
    if (v === Infinity) return { $num: "Infinity" };
    if (v === -Infinity) return { $num: "-Infinity" };
    if (Object.is(v, -0)) return { $num: "-0" };
  }
  return v;
};
const exact = (value) => JSON.parse(JSON.stringify(value, tagged));
// Inverse of `tagged`, used to rebuild the exact input values before calling the original kit.
const revive = (value) =>
  JSON.parse(JSON.stringify(value), (key, v) => {
    if (v && typeof v === "object" && "$num" in v) return Number(v.$num);
    if (v && typeof v === "object" && "$undef" in v) return undefined;
    return v;
  });
const cases = [];
const call = (mod, fn, ...args) => {
  const input = exact(args);
  const out = exact(mods[mod][fn](...revive(input)));
  cases.push({ mod, fn, args: input, out });
  return revive(out);
};

// ---- iso-kit ----
const W = 820,
  H = 600;
const PLATE = { x: -26, y: -20, w: 232, d: 404, r: 10 };
const corners3 = call("iso-kit", "boxCorners", PLATE, -13, 0);
const P = call(
  "iso-kit",
  "fitProjection",
  [...corners3, [0, 256, 124], [180, 340, 70], [-9, 349, 70], [189, 349, 70]],
  W,
  H,
  { pad: 46, azimuth: 40, elevation: 36 },
);
call("iso-kit", "fitProjection", corners3, W, H);
call("iso-kit", "fitProjection", corners3, W, H, {
  pad: 12,
  headroom: 20,
  azimuth: 30,
  elevation: 28,
});
const plan = { x: 10, y: 20, w: 60, d: 90, r: 4 };
const plans = [plan, { x: 0, y: 0, w: 30, d: 12, r: 0 }, { x: 5, y: 5, w: 20, d: 20, r: 10 }];
for (const pl of plans) {
  call("iso-kit", "roundedPlan", pl);
  call("iso-kit", "roundedPlan", pl, 3);
  call("iso-kit", "insetPlan", pl, 1.5);
  call("iso-kit", "corners", pl);
  call("iso-kit", "corners", pl, 2);
  call("iso-kit", "boxCorners", pl, 0, 8);
  call("iso-kit", "planOutline", pl, 6, P);
  call("iso-kit", "planOutline", pl, 6, P, 2);
  call("iso-kit", "sideSeam", pl, 4, P);
  call("iso-kit", "sideSeam", pl, 4, P, 3);
  call("iso-kit", "haloOf", pl, 0, 12, P);
  call("iso-kit", "slabOf", pl, 0, 12, P);
  call("iso-kit", "slabOf", pl, 2, 6, P, 2, 0.6);
  call("iso-kit", "slabOf", pl, -3, 20, P, 4, 1);
}
call("iso-kit", "cylinder", 40, 50, 14, 0, 9, P);
call("iso-kit", "cylinder", 40, 50, 14, 3, 9, P, 16, 0.5);
call("iso-kit", "ring", 40, 50, 14, 9, P);
call("iso-kit", "ring", 40, 50, 6, 2, P, 12);
call("iso-kit", "depthOf", [10, 20, 30], P);
call("iso-kit", "depthOf", [-4, 300, 0], P);
call("iso-kit", "iso", [0, 0, 0], P);
call("iso-kit", "iso", [12.5, -7, 33], P);
call("iso-kit", "pathOf", [
  [0, 0],
  [10.04, 5.05],
  [3, 9],
]);
call(
  "iso-kit",
  "pathOf",
  [
    [0, 0],
    [10.04, 5.05],
    [3, 9],
  ],
  true,
);
call("iso-kit", "pathOf", []);
call("iso-kit", "topTicks", 0, 100, 5, 5, 10, 8, [1.5, 3], P);
call("iso-kit", "topTicks", 3, 60, 4, 2, 0, 8, [1, 2.5], P, "y");
call("iso-kit", "sideMatrix", [10, 20], 5, P, "left");
call("iso-kit", "sideMatrix", [10, 20], 5, P, "right");
const paths = call("iso-kit", "slabOf", plan, 0, 12, P, 4, 0.4);
for (const style of [
  undefined,
  { tone: "mid" },
  { tone: "lo", crease: "lo", halo: true },
  { lit: true, className: "x", inner: "<g/>" },
  { flat: true },
]) {
  call("iso-kit", "solidSvg", paths, ...(style ? [style] : []));
}
call("iso-kit", "lineSvg", "M0 0L5 5");
call("iso-kit", "lineSvg", "M0 0L5 5", { tone: "red", dotted: true, className: "c" });
call("iso-kit", "lineSvg", "M0 0L5 5", { dashed: true, flow: true, free: "start" });
call("iso-kit", "lineSvg", "M0 0L5 5", { free: true });
call("iso-kit", "lineSvg", "");
call("iso-kit", "lineOnTop", [0, 0], [30, 10], 6, P);
call(
  "iso-kit",
  "fadedSvg",
  [["M0 0L3 3", 1], ["M1 1L4 4", 0.5], { d: "M2 2L9 9", alpha: 0.33 }, ["M5 5L6 6", 0.01]],
  { tone: "mid" },
);
call("iso-kit", "faceTextSvg", "matrix(1 0 0 1 4 4)", 'GPU <0> & "x"');
call("iso-kit", "faceTextSvg", "matrix(1 0 0 1 4 4)", "NVLink", {
  size: 2,
  tone: "lo",
  anchor: "middle",
});
call("iso-kit", "dotsSvg", [
  [1, 2],
  [3.33, 4.44, 0.5],
  [5, 6, 1],
]);
call(
  "iso-kit",
  "dotsSvg",
  [
    [1, 2],
    [3.33, 4.44, 0.5],
  ],
  { size: 0.8, tone: "lo", pulse: true },
);
call("iso-kit", "figureSvg", {
  width: 820,
  height: 600,
  label: "A <GPU> node",
  body: ["<g/>", "<g/>"],
  className: "fig",
});
call("iso-kit", "figureSvg", { width: 100, height: 50, label: "x", body: "<g/>" });

// ---- lathe ----
const F0 = G.frameAlong([40, 60, 10], [0, 0, 1]);
const F1 = G.frameAlong([10, 20, 30], [1, 0.2, 0]);
call("lathe", "frameAlong", [40, 60, 10], [0, 0, 1]);
call("lathe", "frameAlong", [10, 20, 30], [1, 0.2, 0]);
call("lathe", "frameOf", [0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
call("lathe", "viewOf", P);
call("lathe", "scaleOf", P);
call("lathe", "mul3", [1, 2, 3], 2.5);
call("lathe", "add3", [1, 2, 3], [0.1, 0.2, 0.3]);
const profile = [
  [0, 6],
  [3, 6],
  [3, 9],
  [8, 9],
  [10, 4],
];
call("lathe", "solidOf", profile, F0, P);
call("lathe", "solidOf", profile, F1, P, { bevel: 0.3 });
call(
  "lathe",
  "solidOf",
  [
    [0, 4, 1],
    [5, 7, 1],
    [9, 3],
  ],
  F0,
  P,
);
call("lathe", "disc", 0, 4, 12, F0, P);
call("lathe", "disc", -3, 0, 5, F1, P, { steps: 20, bevel: 0.2 });
call("lathe", "arcOf", F0, 4, 8, P);
call("lathe", "arcOf", F0, 4, 8, P, { from: 0.5, to: 4, slope: 0.1 });
call("lathe", "ribsOf", F0, 0, 10, 8, 12, P);
call("lathe", "ribsOf", F1, 1, 9, 5, 8, P, {
  phase: 0.3,
  twist: 0.2,
  fade: [0.1, 0.5],
  seams: true,
});
const pts5 = [
  [0, 0, 5],
  [40, 0, 5],
  [40, 30, 5],
  [70, 30, 20],
  [70, 60, 20],
];
call("lathe", "pathLength", pts5);
const filleted = call("lathe", "fillet", pts5, 6, 8);
call("lathe", "fillet", pts5, 6, 10, { P, tube: 2 });
call("lathe", "fillet", pts5.slice(0, 2), 6);
const total = G.pathLength(filleted);
call("lathe", "pathLength", filleted);
call("lathe", "tangentAlong", filleted, 0);
call("lathe", "tangentAlong", filleted, total / 2);
call("lathe", "tangentAlong", filleted, total);

// ---- tube ----
const route = filleted;
const gaps = [
  [0, 2.4],
  [total - 2.4, total],
];
const pieces = call("tube", "tubePieces", route, 1.4, P, { maxLength: 14, spacing: 1.2, gaps });
call("tube", "tubePieces", route, 1.4, P);
call("tube", "tubePieces", route, 0.6, P, {
  maxLength: 30,
  spacing: 1.6,
  rings: { pitch: 3 },
  caps: false,
});
for (const piece of pieces.slice(0, 4)) {
  call("tube", "tubeSvg", piece);
  call("tube", "tubeSvg", piece, { tone: "lo" });
}

// ---- audit: shapes ----
call("audit", "slab", plan, 0, 12, { name: "slab" });
call("audit", "slab", plan, 2, 6, { name: "round" }, 3);
call("audit", "cylinder", 40, 50, 14, 0, 9, { name: "cyl" });
call("audit", "disc", F0, 0, 4, 12, { name: "disc" });
call("audit", "solid", F0, profile, { name: "turned" });
call("audit", "tube", route.slice(0, 8), [1.4, 1.4, 1.2, 1.2, 1, 1, 1, 1], { name: "wire" });
call("audit", "grounded", { name: "stand.foot" });
call("audit", "grounded", { name: "plate", ground: true });
call("audit", "grounded", { name: "lid" });

// ---- audit: a small recorder, settle, audit ----
// ops are replayed in order; `shapes` in a put name earlier solid/tube shapes by index.
const sceneOps = [
  {
    op: "solid",
    ctor: "slab",
    args: [{ x: 0, y: 0, w: 100, d: 80, r: 4 }, 0, 6, { name: "stand.plate" }, 2],
  },
  {
    op: "put",
    name: "stand.plate",
    at: [50, 40, 3],
    bias: 0,
    svg: "<g/>",
    shapes: [0],
    piece: "node",
  },
  {
    op: "solid",
    ctor: "slab",
    args: [{ x: 10, y: 10, w: 40, d: 30, r: 2 }, 6, 14, { name: "board" }, 2],
  },
  { op: "put", name: "board", at: [30, 25, 13], bias: 0, svg: "<g/>", shapes: [1], piece: "node" },
  {
    op: "solid",
    ctor: "disc",
    args: [{ o: [75, 40, 6], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, 0, 10, 8, { name: "fan" }],
  },
  { op: "put", name: "fan", at: [75, 40, 11], bias: 0.1, svg: "<g/>", shapes: [2], piece: "node" },
  {
    op: "route",
    name: "cable",
    points: [
      [30, 25, 14],
      [30, 25, 24],
      [60, 25, 24],
      [75, 40, 16],
    ],
    r: 1.2,
    opts: { limp: true, piece: "node" },
  },
];
const scene = { P, ops: sceneOps };
const R = A.recorder(P);
const made = [];
for (const o of revive(exact(sceneOps))) {
  if (o.op === "solid") made.push(R.solid(A[o.ctor](...o.args)));
  else if (o.op === "put")
    R.put({
      name: R.nameFor(o.name),
      at: o.at,
      bias: o.bias,
      svg: o.svg,
      shapes: o.shapes.map((i) => made[i]),
      piece: o.piece,
    });
  else if (o.op === "route") R.route(o.name, o.points, o.r, o.opts);
}
const settled = A.settle(R, P);
const result = A.audit(R, P);
scene.out = exact({
  items: R.items,
  solids: R.solids,
  tubes: R.tubes,
  routes: R.routes,
  names: [R.nameFor("probe"), R.nameFor("probe")],
  settled: {
    states: settled.states,
    keys: settled.solved.keys,
    rules: settled.solved.rules,
    pairs: settled.overlaps.pairs.length,
  },
  audit: result,
  report: A.report(result),
  failures: A.failures(result),
});

const text = JSON.stringify({ projection: exact(P), cases, scene });
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "kit-fixtures.json"), text + "\n");
console.log(`wrote ${cases.length} cases, ${(text.length / 1024).toFixed(0)} KiB`);
