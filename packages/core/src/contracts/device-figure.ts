/**
 * Device figure contract (schema 1.4.0). A pack registers `DeviceFigureDef`s; core validates the
 * spec's `device`, calls `build`, and frames the result as one themed SVG card (figure/render.ts).
 */

/** One depth-sorted solid or cable, back to front. */
export interface DeviceFigureItem {
  readonly name: string;
  readonly svg: string;
}

export interface DeviceFigureBuild {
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
  readonly items: readonly DeviceFigureItem[];
  /** Figure-specific CSS (no `<style>` tag). */
  readonly css: string;
}

export interface DeviceFigureContext {
  readonly pose: string;
}

export interface DeviceFigureDef {
  readonly type: string;
  /** First is the default. */
  readonly poses: readonly string[];
  build(ctx: DeviceFigureContext): DeviceFigureBuild;
}

export interface DeviceFigureRegistry {
  get(type: string): DeviceFigureDef | undefined;
  types(): readonly string[];
}
