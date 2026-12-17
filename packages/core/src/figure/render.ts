import type {
  DcPack,
  Diagnostic,
  FontMode,
  OutputKind,
  RenderOutput,
  RenderResult,
  ThemeTokens,
} from "../contracts/index.js";
import type { PlatformCosmoSpec } from "../schema/types.gen.js";
import { countElements } from "../emit/index.js";
import { subsetWoff2Base64 } from "../text/index.js";
import { CARD_CSS, cardSvg } from "./card.js";
import { figureSvg } from "./kit/iso-kit.js";
import { ISO_CSS } from "./kit/iso-css.js";
import { esc } from "./esc.js";
import { scopeCss } from "./scope.js";
import { themeVars } from "./theme.js";
import { resolveDevice } from "./validate.js";

/** Outputs a figure serves: the SVG, with no motion yet (animated and static are the same bytes). */
const SERVED: ReadonlySet<OutputKind> = new Set(["animated", "static"]);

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
  readonly prefix: string;
  readonly font: FontMode;
  readonly name: string;
  readonly kinds: readonly OutputKind[];
  readonly diagnostics: readonly Diagnostic[];
  readonly sort: (d: readonly Diagnostic[]) => Diagnostic[];
}

/** The figure SVG: card, stylesheet, back, then the items in order, themed and id-prefixed. */
export function figureDocument(
  spec: PlatformCosmoSpec,
  dc: DcPack,
  theme: ThemeTokens,
  prefix: string,
  font: FontMode,
): string {
  const resolved = resolveDevice(spec, dc);
  if (resolved === undefined) throw new Error("device: the figure is not registered");
  const b = resolved.def.build({ pose: resolved.pose });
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
export function renderDevice(i: DeviceRenderInput): RenderResult {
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
        suggestion: "A device figure renders as an SVG: use the animated or static output",
        params: { output: k },
      })),
    ]);
  }
  const svg = figureDocument(i.spec, i.dc, i.theme, i.prefix, i.font);
  const outputs: RenderOutput[] = i.kinds.map((kind) => ({
    kind,
    path: kind === "static" ? `${i.name}.static.svg` : `${i.name}.svg`,
    mime: "image/svg+xml",
    data: svg,
  }));
  const bytes: Record<string, number> = {};
  for (const o of outputs) bytes[o.path] = Buffer.byteLength(o.data as string, "utf8");
  return {
    outputs,
    diagnostics: i.sort(i.diagnostics),
    stats: { elements: countElements(svg), bytes },
  };
}
