import type { DetailLod, Layer, SvgNode } from "../contracts/index.js";

/** Most SVG elements a diagram should draw before it gets a `budget/elements` warning. */
export const ELEMENT_BUDGET = 5000;

/**
 * Margin for what the emitter and animator add around the model layers (root, defs, style,
 * title, and the animation's own elements, which grow with flows and steps). The guard keeps
 * layers plus this margin within `ELEMENT_BUDGET`, so an accepted model stays under the budget
 * in the final SVG. Measured on the gallery the overhead is 34 to 90 elements, so 500 leaves
 * room for much larger animations; the later `budget/elements` check still reports any excess.
 */
export const EMIT_OVERHEAD = 500;

/**
 * Start tags in the model layers, counted as the emitter writes them: a shared def is one `<g>`
 * with its content, each `<use>` is one element.
 */
export function countLayerElements(layers: Readonly<Record<Layer, readonly SvgNode[]>>): number {
  let n = 0;
  const walk = (list: readonly SvgNode[]): void => {
    for (const x of list) {
      if (typeof x !== "object" || !("tag" in x)) continue;
      n++;
      walk(x.children ?? []);
    }
  };
  for (const nodes of Object.values(layers)) walk(nodes);
  return n;
}

/**
 * The ids of the objects still above `far`, in the order the guard lowers them: objects outside
 * every focus target first, then the smaller front (in tiles), then the id.
 */
export function stepDownOrder(
  objs: readonly { id: string; frontTiles: number; focus: boolean; lod: DetailLod }[],
): string[] {
  return objs
    .filter((o) => o.lod !== "far")
    .sort(
      (a, b) =>
        Number(a.focus) - Number(b.focus) ||
        a.frontTiles - b.frontTiles ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .map((o) => o.id);
}
