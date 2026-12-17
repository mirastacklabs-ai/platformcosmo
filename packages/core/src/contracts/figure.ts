/**
 * Device figure contract (schema 1.4.0). A pack registers `FigureDef`s; core validates the
 * spec's `device`, calls `build`, and frames the result as one themed SVG card (figure/render.ts).
 */

/** One depth-sorted solid or cable, back to front. */
export interface FigureItem {
  readonly name: string;
  readonly svg: string;
}

export interface FigureBuild {
  /** SVG user units. */
  readonly width: number;
  readonly height: number;
  /** Accessible description (aria-label / desc). */
  readonly label: string;
  /** The card's four corners. */
  readonly fig: string;
  readonly title: string;
  readonly hint: string;
  readonly readout: string;
  /** SVG drawn behind the items (bench, halo); may be "". */
  readonly back: string;
  readonly items: readonly FigureItem[];
  /** Figure-specific CSS (no `<style>` tag). */
  readonly css: string;
}

export interface FigureContext {
  readonly pose: string;
}

export interface FigureDef {
  readonly type: string;
  /** First is the default. */
  readonly poses: readonly string[];
  build(ctx: FigureContext): FigureBuild;
}

export interface FigureRegistry {
  get(type: string): FigureDef | undefined;
  types(): readonly string[];
}
