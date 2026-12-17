import type { DcPack, Diagnostic } from "../contracts/index.js";
import type { PlatformCosmoSpec } from "../schema/types.gen.js";
import { didYouMean, q } from "../schema/suggest.js";
import type { FigureDef } from "./contract.js";

const OTHERS = [
  "nodes",
  "racks",
  "equipment",
  "assemblies",
  "storyboards",
  "figures",
] as const satisfies readonly (keyof PlatformCosmoSpec)[];

const err = (
  code: string,
  path: string,
  message: string,
  suggestion?: string,
  params?: Record<string, unknown>,
): Diagnostic => ({
  severity: "error",
  code,
  path,
  message,
  ...(suggestion === undefined ? {} : { suggestion }),
  ...(params === undefined ? {} : { params }),
});

/**
 * Semantic checks of `spec.device` (schema 1.4.0), shared by `validate` and `render`. Without a DC
 * pack nothing is checked here: `render` reports `render/dc-pack-required` for the missing pack.
 */
export function deviceDiagnostics(spec: PlatformCosmoSpec, dc: DcPack | undefined): Diagnostic[] {
  const device = spec.device;
  if (device === undefined) return [];
  const others = OTHERS.filter((k) => spec[k] !== undefined);
  if (others.length > 0) {
    return [
      err(
        "device/exclusive",
        "/device",
        `"device" cannot be combined with ${others.map((k) => `"${k}"`).join(", ")}`,
        "A device spec draws one figure; remove one side, or use separate specs",
        { with: others },
      ),
    ];
  }
  if (dc === undefined) return [];
  const registry = dc.figures;
  const types = registry?.types() ?? [];
  const def = registry?.get(device.type);
  if (def === undefined) {
    return [
      err(
        "device/unknown-type",
        "/device/type",
        `Unknown device type ${q(device.type)}; registered types: ${types.length > 0 ? types.join(", ") : "none"}`,
        didYouMean(device.type, types),
        { type: device.type },
      ),
    ];
  }
  if (device.pose !== undefined && !def.poses.includes(device.pose)) {
    return [
      err(
        "device/unknown-pose",
        "/device/pose",
        `Unknown pose ${q(device.pose)} for ${def.type}; poses: ${def.poses.join(", ")}`,
        didYouMean(device.pose, def.poses),
        { type: def.type, pose: device.pose },
      ),
    ];
  }
  return [];
}

/** The figure a valid `device` resolves to, and its pose (the first one when omitted). */
export function resolveDevice(
  spec: PlatformCosmoSpec,
  dc: DcPack,
): { readonly def: FigureDef; readonly pose: string } | undefined {
  const device = spec.device;
  const def = device === undefined ? undefined : dc.figures?.get(device.type);
  if (device === undefined || def === undefined) return undefined;
  return { def, pose: device.pose ?? def.poses[0]! };
}
