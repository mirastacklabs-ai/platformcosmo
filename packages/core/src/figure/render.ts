import type {
  DcPack,
  Diagnostic,
  DeviceFigureBuild,
  FontMode,
  OutputKind,
  RenderOutput,
  RasterizeFn,
  RenderOptions,
  RenderResult,
  ThemeTokens,
} from "../contracts/index.js";
import type { PlatformCosmoSpec } from "../schema/types.gen.js";
import { countElements } from "../emit/index.js";
import { MAX_FRAME_BYTES } from "../export/index.js";
import { fontAssets, subsetWoff2Base64 } from "../text/index.js";
import { CARD_CSS, cardSvg } from "./card.js";
import { figureSvg } from "./kit/iso-kit.js";
import { ISO_CSS } from "./kit/iso-css.js";
import { esc } from "./esc.js";
import { scopeCss } from "./scope.js";
import { themeVars } from "./theme.js";
import { resolveDevice } from "./validate.js";

/** Outputs a figure serves: the SVG, with no motion yet (animated and static are the same bytes), and a PNG of it. */
const SERVED: ReadonlySet<OutputKind> = new Set(["animated", "static", "png"]);

const unesc = (s: string): string =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

/** The text of every `<text>` element, for the embedded mono subset. */
function textsOf(svg: string): string {
  let out = "";
  for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
    out += unesc((m[1] ?? "").replace(/<[^>]*>/g, ""));
  }
  return out;
}

/** Prefix every `id` (and its `url(#…)` / `href="#…"` references) so inlined figures never collide. */
function prefixIds(svg: string, prefix: string): string {
  const ids = new Set<string>();
  for (const m of svg.matchAll(/\sid="([^"]+)"/g)) ids.add(m[1]!);
  if (ids.size === 0) return svg;
  const map = (id: string): string => `${prefix}-${id}`;
  return svg
    .replace(/(\sid=")([^"]+)(")/g, (_m, a: string, id: string, c: string) => `${a}${map(id)}${c}`)
    .replace(/url\(#([^)]+)\)/g, (m, id: string) => (ids.has(id) ? `url(#${map(id)})` : m))
    .replace(/((?:xlink:)?href="#)([^"]+)(")/g, (m, a: string, id: string, c: string) =>
      ids.has(id) ? `${a}${map(id)}${c}` : m,
    );
}

export interface DeviceRenderInput {
  readonly spec: PlatformCosmoSpec;
  readonly dc: DcPack;
  readonly theme: ThemeTokens;
  /** The paired dark theme for `prefers-color-scheme: dark` (SVG only; the raster uses `theme`). */
  readonly darkTheme?: ThemeTokens;
  readonly prefix: string;
  readonly font: FontMode;
  readonly name: string;
  readonly kinds: readonly OutputKind[];
  readonly diagnostics: readonly Diagnostic[];
  readonly sort: (d: readonly Diagnostic[]) => Diagnostic[];
  readonly rasterize: RasterizeFn;
  readonly png?: RenderOptions["png"];
}

/**
 * The raster target resolves custom properties itself: resvg does not, so every
 * `var(--anatomy-x[, fallback])` takes its value from the figure's own declaration list (a value
 * may itself reference another variable, or carry a fallback).
 */
export function inlineAnatomyVars(svg: string, declarations: string): string {
  const vars = new Map<string, string>();
  for (const decl of declarations.split(";")) {
    const at = decl.indexOf(":");
    if (at > 0) vars.set(decl.slice(0, at).trim(), decl.slice(at + 1).trim());
  }
  const re = /var\(\s*(--[A-Za-z0-9-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*?)\s*)?\)/g;
  let out = svg;
  for (let n = 0; n < 6 && out.includes("var("); n++) {
    out = out.replace(re, (_m, name: string, fallback: string | undefined) => {
      const v = vars.get(name) ?? fallback;
      if (v === undefined) throw new Error(`unknown figure variable ${name}`);
      return v;
    });
  }
  return out;
}

/** Build the figure once; every output of a render call is drawn from this one build. */
export function buildFigure(spec: PlatformCosmoSpec, dc: DcPack): DeviceFigureBuild {
  const resolved = resolveDevice(spec, dc);
  if (resolved === undefined) throw new Error("device: the figure is not registered");
  return resolved.def.build({ pose: resolved.pose });
}

/**
 * The figure SVG: card, stylesheet, back, then the items in order, themed and id-prefixed.
 * A `darkTheme` adds its `--anatomy-*` set under `@media (prefers-color-scheme: dark)`, scoped to the root id.
 */
export function figureDocument(
  b: DeviceFigureBuild,
  theme: ThemeTokens,
  prefix: string,
  font: FontMode,
  darkTheme?: ThemeTokens,
): string {
  const items = b.items
    .map((i) => `<g class="it" data-name="${esc(i.name)}">${i.svg}</g>`)
    .join("");
  const card = cardSvg(b);
  const scene = `${b.back}<g class="figure">${items}</g>`;

  const embedFamily = `${prefix}-mono`;
  const embed = font === "embed";
  const faces = embed
    ? `@font-face{font-family:"${embedFamily}";font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${subsetWoff2Base64(textsOf(card + scene), "regular", "mono")}) format("woff2")}`
    : "";
  const css = [
    faces,
    `#${prefix}{${themeVars(theme, embed ? embedFamily : undefined)}}`,
    darkTheme === undefined
      ? ""
      : `@media (prefers-color-scheme: dark){#${prefix}{${themeVars(darkTheme, embed ? embedFamily : undefined)}}}`,
    scopeCss([ISO_CSS.trim(), CARD_CSS, b.css].join("\n"), prefix),
  ]
    .filter((s) => s !== "")
    .join("\n");

  const svg = figureSvg({
    width: b.width,
    height: b.height,
    label: b.label,
    className: "iso",
    body: `${card}<style>${css}</style>${scene}`,
  });
  const prefixed = prefixIds(svg, prefix);
  return prefixed.replace("<svg ", `<svg id="${prefix}" `);
}

/** `render()` for a spec with `device`: the diagram pipeline is not entered. */
export async function renderDevice(i: DeviceRenderInput): Promise<RenderResult> {
  const fail = (d: readonly Diagnostic[]): RenderResult => ({
    outputs: [],
    diagnostics: i.sort(d),
    stats: { elements: 0, bytes: {} },
  });
  const unsupported = i.kinds.filter((k) => !SERVED.has(k));
  if (unsupported.length > 0) {
    return fail([
      ...i.diagnostics,
      ...unsupported.map((k): Diagnostic => ({
        severity: "error",
        code: "device/output-unsupported",
        path: "/device",
        message: `The "${k}" output is not available for a device figure`,
        suggestion:
          "A device figure renders as an SVG or PNG: use the animated, static or png output",
        params: { output: k },
      })),
    ]);
  }
  const build = buildFigure(i.spec, i.dc);
  const svg = figureDocument(build, i.theme, i.prefix, i.font, i.darkTheme);
  const diagnostics: Diagnostic[] = [...i.diagnostics];
  const outputs: RenderOutput[] = [];
  for (const kind of i.kinds) {
    if (kind === "png") {
      // A figure has one frame: step 0 or none is that frame, a later step is ignored with a warning.
      const step = i.png?.step;
      const time = i.png?.time;
      for (const [key, v] of [
        ["step", step],
        ["time", time],
      ] as const) {
        if (v !== undefined && v > 0) {
          diagnostics.push({
            severity: "warning",
            code: "device/png-step-ignored",
            path: `/png/${key}`,
            message: `png.${key} ${v} is ignored: a device figure has a single frame (png.step and png.time have no effect).`,
            suggestion: `Omit png.${key}.`,
          });
        }
      }
      const scale = i.png?.scale ?? 2;
      const w = Math.ceil(build.width * scale);
      const h = Math.ceil(build.height * scale);
      if (w * h * 4 > MAX_FRAME_BYTES) {
        diagnostics.push({
          severity: "error",
          code: "export/too-large",
          path: "",
          message: `png output frames would be ${w}x${h} pixels (${Math.ceil((w * h * 4) / 1024 ** 2)} MiB each), over the 256 MiB per-frame limit.`,
          suggestion: "Use a smaller --scale.",
          params: { kind: "png", frames: 1, width: w, height: h },
        });
        continue;
      }
      try {
        // Raster target: no web fonts, no custom properties (resvg resolves neither).
        const raster = inlineAnatomyVars(
          figureDocument(build, i.theme, i.prefix, "system"),
          themeVars(i.theme),
        );
        const left = [...new Set(raster.match(/var\(\s*--[A-Za-z0-9-]+/g) ?? [])].map((m) =>
          m.replace(/var\(\s*/, ""),
        );
        if (left.length > 0) {
          diagnostics.push({
            severity: "error",
            code: "device/raster-vars",
            path: "/device",
            message: `The png output could not resolve custom properties: ${left.join(", ")}.`,
            suggestion: "Flatten nested var() fallbacks in the figure's CSS.",
            params: { vars: left },
          });
          continue;
        }
        const data = await i.rasterize(raster, { scale, fonts: fontAssets() });
        outputs.push({ kind, path: `${i.name}.png`, mime: "image/png", data });
      } catch (e) {
        diagnostics.push({
          severity: "error",
          code: "export/raster-failed",
          path: "",
          message: `png rasterization failed: ${e instanceof Error ? e.message : String(e)}`,
        });
      }
      continue;
    }
    outputs.push({
      kind,
      path: kind === "static" ? `${i.name}.static.svg` : `${i.name}.svg`,
      mime: "image/svg+xml",
      data: svg,
    });
  }
  if (diagnostics.some((d) => d.severity === "error")) return fail(diagnostics);
  const bytes: Record<string, number> = {};
  for (const o of outputs) {
    bytes[o.path] =
      typeof o.data === "string" ? Buffer.byteLength(o.data, "utf8") : o.data.byteLength;
  }
  return {
    outputs,
    diagnostics: i.sort(diagnostics),
    stats: { elements: countElements(svg), bytes },
  };
}
