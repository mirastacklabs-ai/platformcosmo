import type { FigureDef, FigureRegistry } from "@platformcosmo/core";
import { gpuNodeFigure } from "./gpu-node.js";

/** Device figures (schema 1.4.0). */
const defs: readonly FigureDef[] = [gpuNodeFigure];

export const figures: FigureRegistry = {
  get: (type) => defs.find((d) => d.type === type),
  types: () => defs.map((d) => d.type),
};
