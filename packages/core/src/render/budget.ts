import type { DetailLod, Layer, SvgNode } from "../contracts/index.js";

/** Most SVG elements a diagram should draw before it gets a `budget/elements` warning. */
export const ELEMENT_BUDGET = 5000;

/**
 * The layer count is a lower bound of the final SVG's element count (the emitter adds the root,
 * defs, style and the animation's elements). A model whose layers stay at or under
 * `fastAcceptLimit` is accepted without measuring the real SVG. The margin is the fixed part of
 * that overhead (a gallery spec adds 34 to 90 in all); each flow adds about seven particle
 * elements, allowed here as 12.
 */
const FAST_ACCEPT_MARGIN = 500;
const PER_FLOW_ALLOWANCE = 12;
export const fastAcceptLimit = (scene: { readonly flows: readonly unknown[] }): number =>
  ELEMENT_BUDGET - FAST_ACCEPT_MARGIN - PER_FLOW_ALLOWANCE * scene.flows.length;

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
