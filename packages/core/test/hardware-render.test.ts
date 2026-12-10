import { describe, expect, test } from "vitest";
import type {
  AnimationLayer,
  FaceFeature,
  SceneGraph,
  ThemeTokens,
} from "../src/contracts/index.js";
import { emit } from "../src/emit/index.js";
import { ruleFor } from "../src/emit/styles.js";
import { rasterize } from "../src/export/index.js";
import { buildModel } from "../src/render/index.js";
import { buildModelWithDiagnostics } from "../src/render/model.js";
import { themeRegistry, validateTheme } from "../../themes/src/index.js";
import { loadBalancerScene } from "./fixtures/scene.js";

const P = "pc-test";
const noAnim: AnimationLayer = { css: "", defs: [], layers: {}, duration: 0 };
const box = { origin: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 1 } };
const rect = { u: 0.2, v: 0.2, w: 0.3, h: 0.2 };

const features: FaceFeature[] = [
  {
    face: "left",
    rect: { u: 0.1, v: 0.5, w: 1.8, h: 0.1 },
    role: "rule",
    kind: "seam",
    along: "u",
  },
  { face: "left", rect, role: "slot", kind: "slots", cols: 2, rows: 1, round: false },
  {
    face: "left",
    rect: { ...rect, u: 0.8 },
    role: "slot",
    kind: "slots",
    cols: 2,
    rows: 1,
    round: false,
  },
  { face: "left", rect: { u: 1.5, v: 0.2, w: 0.1, h: 0.1 }, role: "led", kind: "led" },
];

function scene(state: "healthy" | "down" = "healthy", material = true): SceneGraph {
  const base = loadBalancerScene();
  const part = {
    id: "chassis",
    primitive: "cube" as const,
    tone: "metal" as const,
    box,
    ...(material ? { material: "chassis" as const, bevel: 0.02, features } : {}),
  };
  const objects = base.objects.map((o, i) => (i === 0 ? { ...o, state, parts: [part] } : o));
  return { ...base, objects };
}

function render(
  s: SceneGraph,
  theme: ThemeTokens,
  darkTheme?: ThemeTokens,
  target?: "raster",
): string {
  const model = buildModel({
    scene: s,
    theme,
    ...(darkTheme ? { darkTheme } : {}),
    font: "system",
    prefix: P,
  });
  return emit(model, noAnim, { font: "system", ...(target ? { target } : {}) });
}

const light = themeRegistry.get("light") as ThemeTokens;
const dark = themeRegistry.get("dark") as ThemeTokens;
const withoutHardware = (t: ThemeTokens): ThemeTokens => {
  const c: { hardware?: unknown } = structuredClone(t);
  delete c.hardware;
  return c as ThemeTokens;
};

describe("hardware parts", () => {
  test("a material part draws four-tone faces, a bevel and merged feature runs", () => {
    const svg = render(scene(), light);
    expect(svg).toContain(`${P}-h-chassis-top`);
    expect(svg).toContain(`${P}-h-chassis-lit`);
    expect(svg).toContain(`${P}-h-chassis-shade`);
    expect(svg).toContain(`${P}-hf-bevel`);
    expect(svg).not.toMatch(/id="[^"]*-f_[^"]*chassis/);
    expect(svg.match(new RegExp(`class="${P}-hf-slot"`, "g"))).toHaveLength(1);
    expect(svg).toMatch(new RegExp(`class="${P}-hf-led ${P}-led"`));
  });

  test("a led part follows the object state", () => {
    const svg = render(scene("down"), light);
    expect(svg).toContain(`.${P}-s-down .${P}-led{fill:var(--pc-dc-led-fail)}`);
  });

  test("the hardware vars appear only when a material part is drawn", () => {
    expect(render(scene(), light)).toContain("--pc-hardware-chassis-top");
    expect(render(scene("healthy", false), light)).not.toContain("--pc-hardware-chassis-top");
  });

  test("ruleFor maps h-chassis-top with fallbacks", () => {
    expect(ruleFor("h-chassis-top")).toBe(
      "fill:var(--pc-hardware-chassis-top,var(--pc-parts-metal-top));stroke:var(--pc-hardware-chassis-ink,var(--pc-parts-metal-stroke))",
    );
    expect(ruleFor("hl-fade")).toBe("stroke-opacity:0.35");
    expect(ruleFor("hf-led")).toBe("fill:var(--pc-dc-led-ok);stroke:none");
  });

  test("a faded seam never merges with the solid part", () => {
    const fade: FaceFeature = {
      face: "left",
      rect: { u: 0.1, v: 0.5, w: 1.8, h: 0.1 },
      role: "rule",
      kind: "seam",
      along: "u",
      fadeEnd: true,
    };
    const s = scene();
    const o0 = s.objects[0]!;
    const part = { ...o0.parts![0]!, features: [fade] };
    const svg = render({ ...s, objects: [{ ...o0, parts: [part] }, ...s.objects.slice(1)] }, light);
    expect(svg).toContain(`class="${P}-hl-ink ${P}-hl-fade"`);
    expect(svg).toContain(`class="${P}-hl-ink"`);
  });

  test.each([
    { name: "h:0 along u", rect: { u: 0.1, v: 0.5, w: 1.5, h: 0 }, along: "u" as const },
    { name: "w:0 along v", rect: { u: 1, v: 0.1, w: 0, h: 0.6 }, along: "v" as const },
  ])("a zero-thickness seam ($name) draws a line", ({ rect: r, along }) => {
    for (const fadeEnd of [false, true]) {
      const seam: FaceFeature = {
        face: "left",
        rect: r,
        role: "ink",
        kind: "seam",
        along,
        fadeEnd,
      };
      const s = scene();
      const o0 = s.objects[0]!;
      const part = { ...o0.parts![0]!, features: [seam] };
      const svg = render(
        { ...s, objects: [{ ...o0, parts: [part] }, ...s.objects.slice(1)] },
        light,
      );
      const m = new RegExp(`<path[^>]*class="${P}-hl-ink"[^>]*d="(M[^"]+)"`).exec(svg);
      expect(m?.[1]).toMatch(/^M[\d. -]+L[\d. -]+/);
      if (fadeEnd) expect(svg).toContain(`${P}-hl-ink ${P}-hl-fade`);
    }
  });

  test.each(["cylinder", "hex-prism"] as const)(
    "a %s part with material renders as without it",
    (primitive) => {
      const withMat = (material: boolean): string => {
        const s = scene();
        const o0 = s.objects[0]!;
        const base = { ...o0.parts![0]!, primitive };
        const part = material
          ? base
          : (({ material: _m, bevel: _b, features: _f, ...rest }) => rest)(base);
        return render({ ...s, objects: [{ ...o0, parts: [part] }, ...s.objects.slice(1)] }, light);
      };
      const plain = withMat(false);
      expect(plain).not.toContain(`${P}-h-chassis`);
      expect(withMat(true)).toBe(plain);
    },
  );

  test("custom theme without hardware still renders hardware (SVG and PNG)", async () => {
    const theme = validateTheme(withoutHardware(light)).theme as ThemeTokens;
    expect(theme.hardware).toBeUndefined();
    const built = buildModelWithDiagnostics({ scene: scene(), theme, font: "system", prefix: P });
    expect(built.diagnostics).toEqual([]);
    const model = built.model;
    expect(emit(model, noAnim, { font: "system" })).toContain(`${P}-h-chassis-top`);
    const raster = emit(model, noAnim, { font: "system", target: "raster" });
    expect(raster).not.toContain("var(");
    const png = await rasterize(raster, { scale: 1, fonts: [] });
    expect(png.length).toBeGreaterThan(100);
  });

  test("raster inlines a nested hardware fallback whose theme value is a functional colour", () => {
    const c = structuredClone(withoutHardware(light)) as ThemeTokens;
    const tones = (c.parts as unknown as Record<string, Record<string, string>>)["metal"]!;
    tones["top"] = "rgb(10, 20, 30)";
    tones["left"] = "rgba(40, 50, 60, 0.9)";
    const raster = render(scene(), c, undefined, "raster");
    expect(raster).not.toContain("var(");
    expect(raster).toContain("rgb(10, 20, 30)");
    expect(raster).toContain("rgba(40, 50, 60, 0.9)");
  });

  test("raster output for light does not depend on the dark theme", () => {
    expect(render(scene(), light, withoutHardware(dark), "raster")).toBe(
      render(scene(), light, undefined, "raster"),
    );
  });

  test("a dark theme with hardware resets nothing", () => {
    expect(render(scene(), light, dark)).not.toContain(":initial");
  });

  test("the dark block resets hardware vars the dark theme lacks", () => {
    const customDark = withoutHardware(dark);
    const svg = render(scene(), light, customDark);
    const m = /@media \(prefers-color-scheme:dark\)\{[^}]*\}/.exec(svg);
    expect(m?.[0]).toContain("--pc-hardware-chassis-top:initial");
    // raster inlines vars and carries no media block
    expect(render(scene(), light, customDark, "raster")).not.toContain("initial");
  });
});
