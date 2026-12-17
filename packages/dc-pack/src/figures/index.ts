import type { DeviceFigureDef, DeviceFigureRegistry } from "@platformcosmo/core";
import { gpuNodeFigure } from "./gpu-node.js";

/** Device figures (schema 1.4.0). */
const defs: readonly DeviceFigureDef[] = [gpuNodeFigure];

export const devices: DeviceFigureRegistry = {
  get: (type) => defs.find((d) => d.type === type),
  types: () => defs.map((d) => d.type),
};
