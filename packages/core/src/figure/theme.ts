import type { ThemeTokens } from "../contracts/index.js";

/** The anatomy kit's own dark set (iso-kit.mjs, `.iso`). */
const DARK: Readonly<Record<string, string>> = {
  page: "#0b0b0b",
  card: "#131313",
  text: "#a3a3a3",
  strong: "#e6e6e6",
  muted: "#6e6e6e",
  paper: "#131313",
  face: "#1b1b1b",
  top: "#1c1c1c",
  "shade-0": "#0f0f0f",
  "shade-1": "#121212",
  "shade-2": "#151515",
  "shade-3": "#181818",
  "lit-top": "#262626",
  "lit-shade": "#1d1d1d",
  hi: "#d4d4d4",
  mid: "#6a6a6a",
  lo: "#3e3e3e",
  faint: "#2a2a2a",
  lit: "#ffffff",
  halo: "#050505",
  "halo-opacity": ".9",
  dot: "#e6e6e6",
  red: "#ff6b6b",
  green: "#6be0a0",
  blue: "#6b9bff",
  weight: ".6px",
  ease: "cubic-bezier(.32,.72,0,1)",
  mono: 'ui-monospace,"SF Mono",Menlo,Consolas,monospace',
  lift: "inset 0 1px 0 0 #ffffff0a,inset 0 0 0 1px #ffffff06,0 0 0 1px #00000026,0 1px 1px -.5px #00000014,0 3px 3px -1.5px #00000014,0 6px 6px -3px #00000014,0 12px 12px -6px #00000014",
};

/** The anatomy kit's light set (`.iso[data-theme="light"]`): overrides on top of the dark set. */
const LIGHT: Readonly<Record<string, string>> = {
  ...DARK,
  page: "#f2f2ef",
  card: "#fbfbfa",
  text: "#57575a",
  strong: "#18181a",
  muted: "#8c8c90",
  paper: "#fbfbfa",
  face: "#ffffff",
  top: "#ffffff",
  "shade-0": "#dcdcd9",
  "shade-1": "#e5e5e2",
  "shade-2": "#ededea",
  "shade-3": "#f4f4f1",
  "lit-top": "#ffffff",
  "lit-shade": "#eeeeeb",
  hi: "#26262a",
  mid: "#8a8a8f",
  lo: "#b4b4b8",
  faint: "#d4d4d6",
  lit: "#000000",
  halo: "#8a8a80",
  "halo-opacity": ".32",
  dot: "#3a3a3e",
  red: "#e5484d",
  green: "#30a46c",
  blue: "#3e63dd",
  lift: "inset 0 1px 0 0 #ffffff,0 0 0 1px #0000000f,0 1px 1px -.5px #0000000a,0 3px 3px -1.5px #0000000a,0 6px 6px -3px #0000000a,0 12px 12px -6px #0000000a",
};

/**
 * The one place the PlatformCosmo theme drives the figure: anatomy variable (without the
 * `--anatomy-` prefix) to the theme token it takes. Everything else keeps anatomy's own value.
 * `paper` follows `card` so lit faces and wire ends sit on the card.
 */
const MAPPING: readonly (readonly [string, (t: ThemeTokens) => string])[] = [
  ["card", (t) => t.background],
  ["paper", (t) => t.background],
  ["page", (t) => t.background],
  ["text", (t) => t.text.primary],
  ["muted", (t) => t.text.secondary],
  ["mono", (t) => t.font.mono ?? t.font.family],
];

/** `--anatomy-*` custom properties for one figure, as a CSS declaration list (no braces). */
export function themeVars(theme: ThemeTokens, monoFirst?: string): string {
  const vars: Record<string, string> = { ...(theme.colorScheme === "dark" ? DARK : LIGHT) };
  for (const [name, from] of MAPPING) vars[name] = from(theme);
  if (monoFirst !== undefined) vars.mono = `"${monoFirst}",${vars.mono}`;
  return Object.entries(vars)
    .map(([k, v]) => `--anatomy-${k}:${v}`)
    .join(";");
}
