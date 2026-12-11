/** `dcPack.hardware`: hardware models for DC slots, equipment and the nodes that map to them. */
import type {
  DetailLod,
  HardwareEnvelope,
  HardwareModels,
  HardwareRequest,
  ScenePart,
} from "@platformcosmo/core";
import { DEVICE_WIDTH_MM, deviceDefs, deviceDepthMm } from "../components/devices.js";
import { equipmentDefs } from "../components/equipment.js";
import { U_MM } from "../units.js";
import { farBands, farModel } from "./far.js";
import { gpuNode } from "./gpu.js";
import { ModelKit, type ModelDef } from "./kit.js";

export { ModelKit, farModel };
export type { ModelDef };

/** Architecture node types drawn as a DC device, and the DC type whose envelope they take. */
const NODE_DC: Readonly<Record<string, string>> = {
  server: "server-2u",
  gpu: "gpu-node",
  "inference-server": "gpu-node",
  switch: "switch-tor",
  storage: "storage-shelf",
};

const allDcTypes: readonly string[] = [...deviceDefs, ...equipmentDefs].map((d) => d.type);

const LOD_ORDER: readonly DetailLod[] = ["far", "near", "open"];

/** The highest level the model has at or below `want`, else its lowest. */
function effectiveLod(have: readonly DetailLod[], want: DetailLod): DetailLod | undefined {
  const wi = LOD_ORDER.indexOf(want);
  const ok = LOD_ORDER.filter((l) => have.includes(l));
  return [...ok].reverse().find((l) => LOD_ORDER.indexOf(l) <= wi) ?? ok[0];
}

const defs: readonly ModelDef[] = [
  gpuNode,
  {
    dcTypes: allDcTypes,
    nodeTypes: Object.keys(NODE_DC),
    lods: ["far"],
    build: (k) => farModel(k, { bands: farBands(k) }),
  },
];

const dcTypeOf = (type: string): string => NODE_DC[type] ?? type;

function envelope(type: string): HardwareEnvelope | undefined {
  const t = dcTypeOf(type);
  const dev = deviceDefs.find((d) => d.type === t);
  if (dev !== undefined && dev.heightU !== undefined) {
    const depth = deviceDepthMm[t];
    if (depth === undefined) return undefined;
    return { widthMm: DEVICE_WIDTH_MM, depthMm: depth, heightMm: dev.heightU * U_MM };
  }
  const eq = equipmentDefs.find((d) => d.type === t)?.footprintMm;
  if (eq !== undefined) {
    return { widthMm: eq.width, depthMm: eq.depth, heightMm: eq.height };
  }
  return undefined;
}

function build(req: HardwareRequest): readonly ScenePart[] | undefined {
  const env = envelope(req.type);
  if (env === undefined) return undefined;
  const t = dcTypeOf(req.type);
  const def = defs.find((d) => d.dcTypes.includes(t));
  if (def === undefined) return undefined;
  const lod = effectiveLod(def.lods, req.lod);
  if (lod === undefined) return undefined;
  const k = new ModelKit(req, env);
  def.build(k, lod, req.type);
  return k.done();
}

/** Node types whose model has a `near` level; the others stay icon cubes until theirs lands. */
const nodeTypes: readonly string[] = defs
  .filter((d) => d.lods.includes("near"))
  .flatMap((d) => d.nodeTypes ?? [])
  .filter((t) => t in NODE_DC);

/**
 * DC types drawn as their model: only those whose model has a `near` level (as `nodeTypes`);
 * the others keep the 1.1 drawing until their near model lands. Far models stay registered for
 * the level fallback.
 */
const dcTypes: readonly string[] = defs
  .filter((d) => d.lods.includes("near"))
  .flatMap((d) => d.dcTypes);

export const hardwareModels: HardwareModels = {
  nodeTypes,
  dcTypes,
  envelope,
  build,
};
