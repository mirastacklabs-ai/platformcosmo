import type { FigureDef, FigureRegistry } from "@platformcosmo/core";

/** Device figures (schema 1.4.0). Empty for now; figures register here. */
const defs: readonly FigureDef[] = [];

export const figures: FigureRegistry = {
  get: (type) => defs.find((d) => d.type === type),
  types: () => defs.map((d) => d.type),
};
