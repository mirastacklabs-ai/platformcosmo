import type { DcPack, Diagnostic } from "../contracts/index.js";
import type { PlatformCosmoSpec } from "../schema/types.gen.js";
import { didYouMean, q } from "../schema/suggest.js";
import type { DeviceFigureDef } from "../contracts/index.js";

/** The only top-level keys that may appear beside `device` (schema 1.4.0). */
export const DEVICE_COMPANIONS: readonly string[] = ["$schema", "meta", "canvas", "device"];

/** Top-level keys of a spec that cannot appear beside `device`, in the spec's own order. */
export const deviceConflicts = (spec: object): string[] =>
  Object.keys(spec).filter((k) => !DEVICE_COMPANIONS.includes(k));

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

/** `device/exclusive`: one diagnostic, from the schema and from the semantic check alike. */
export const exclusiveDiagnostic = (others: readonly string[]): Diagnostic =>
  err(
    "device/exclusive",
    "/device",
    `"device" cannot be combined with ${others.map((k) => `"${k}"`).join(", ")}`,
    "A device spec draws one figure; remove one side, or use separate specs",
    { with: [...others] },
  );

/**
 * Semantic checks of `spec.device` (schema 1.4.0), shared by `validate` and `render`. Without a DC
 * pack nothing is checked here: `render` reports `render/dc-pack-required` for the missing pack.
 */
export function deviceDiagnostics(spec: PlatformCosmoSpec, dc: DcPack | undefined): Diagnostic[] {
  const device = spec.device;
  if (device === undefined) return [];
  const others = deviceConflicts(spec);
  if (others.length > 0) return [exclusiveDiagnostic(others)];
  if (dc === undefined) return [];
  const registry = dc.devices;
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
  if (def.poses.length === 0) {
    return [
      err(
        "device/no-poses",
        "/device/type",
        `Device type ${q(def.type)} registers no poses`,
        undefined,
        {
          type: def.type,
        },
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
): { readonly def: DeviceFigureDef; readonly pose: string } | undefined {
  const device = spec.device;
  const def = device === undefined ? undefined : dc.devices?.get(device.type);
  if (device === undefined || def === undefined) return undefined;
  return { def, pose: device.pose ?? def.poses[0]! };
}
