import type { FigureBuild } from "./contract.js";

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Card CSS, after the anatomy reference (gpu-node/build.mjs): rect, muted corners, text-coloured fig and readout. */
export const CARD_CSS = `.fig-card{fill:var(--anatomy-card);stroke:var(--anatomy-mid);stroke-width:1}
.fig-corner{fill:var(--anatomy-muted);font-family:var(--anatomy-mono);font-size:10.5px;letter-spacing:.06em}
.fig-corner[data-c="fig"],.fig-corner[data-c="readout"]{fill:var(--anatomy-text)}`;

/** The framed card drawn inside the SVG: a full-size rect and the four corner texts. */
export function cardSvg(
  b: Pick<FigureBuild, "width" | "height" | "fig" | "title" | "hint" | "readout">,
): string {
  const { width: W, height: H } = b;
  return [
    `<rect class="fig-card" x="0.5" y="0.5" width="${W - 1}" height="${H - 1}"/>`,
    `<text class="fig-corner" data-c="fig" x="20" y="28">${esc(b.fig)}</text>`,
    `<text class="fig-corner" data-c="title" x="${W - 20}" y="28" text-anchor="end">${esc(b.title.toUpperCase())}</text>`,
    `<text class="fig-corner" data-c="hint" x="20" y="${H - 18}">${esc(b.hint.toUpperCase())}</text>`,
    `<text class="fig-corner" data-c="readout" x="${W - 20}" y="${H - 18}" text-anchor="end">${esc(b.readout)}</text>`,
  ].join("");
}
