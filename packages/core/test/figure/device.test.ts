import { describe, expect, test } from "vitest";
import { validate } from "../../src/index.js";
import { DEVICE_COMPANIONS } from "../../src/figure/validate.js";
import { specSchema } from "../../src/render/index.js";
import { createRender, render } from "../../src/render/index.js";
import { createAnimator } from "../../src/anim/index.js";
import { emit } from "../../src/emit/index.js";
import { exportOutputs, rasterize } from "../../src/export/index.js";
import { optimize } from "../../src/optimize/index.js";
import { buildScene } from "../../src/scene/index.js";
import { ISO_CSS } from "../../src/figure/kit/iso-css.js";
import * as kit from "../../src/figure/kit/index.js";
import { esc } from "../../src/figure/esc.js";
import { ANATOMY_DARK, ANATOMY_LIGHT, themeVars } from "../../src/figure/theme.js";
import { themeRegistry } from "../../../themes/src/index.js";
import { validateSpec } from "../../src/schema/index.js";
import { fixtureTheme } from "../fixtures/theme.js";
import fixtures from "./kit-fixtures.json" with { type: "json" };
import type { DcPack, DeviceFigureBuild, DeviceFigureDef } from "../../src/contracts/index.js";
import { calls, deviceSpec, stubDef, stubPack } from "./stub.js";

/** A pack serving one stub-box variant, for tests that change what `build` returns. */
const packOf = (def: DeviceFigureDef): DcPack =>
  ({
    devices: { get: (t: string) => (t === def.type ? def : undefined), types: () => [def.type] },
  }) as unknown as DcPack;
const variant = (over: (b: DeviceFigureBuild) => Partial<DeviceFigureBuild>): DcPack =>
  packOf({ ...stubDef, build: (ctx) => ({ ...stubDef.build(ctx), ...over(stubDef.build(ctx)) }) });

const codes = (spec: unknown, dc: typeof stubPack | undefined = stubPack) =>
  validate(spec, dc ? { dc } : {}).diagnostics.map((d) => `${d.severity}:${d.code}@${d.path}`);

describe("device schema (1.4.0)", () => {
  test("a device spec is schema-valid", () => {
    expect(validateSpec(deviceSpec({ type: "gpu-node", pose: "open" })).valid).toBe(true);
    expect(validateSpec(deviceSpec({ type: "gpu-node" })).valid).toBe(true);
  });

  test("device with nodes is rejected with one diagnostic", () => {
    const r = validate(deviceSpec({ type: "stub-box" }, { nodes: [{ id: "a", type: "server" }] }), {
      dc: stubPack,
    });
    expect(r.valid).toBe(false);
    expect(r.diagnostics.map((d) => d.code)).toEqual(["device/exclusive"]);
    expect(r.diagnostics[0]!.message).toContain('"nodes"');
  });

  test("the schema itself rejects device beside other content, with one diagnostic", () => {
    const spec = deviceSpec({ type: "stub-box" }, { facility: {}, edges: [] });
    expect(validateSpec(spec).valid).toBe(false);
    const d = validate(spec).diagnostics;
    expect(d.map((x) => x.code)).toEqual(["device/exclusive"]);
    expect(d[0]!.message).toContain('"facility", "edges"');
    expect(d[0]!.message).not.toContain("canvas");
  });

  test("every top-level property is classified: companion or forbidden by the schema", () => {
    const props = Object.keys(specSchema.properties);
    const forbidden = (
      specSchema as unknown as {
        dependentSchemas: { device: { not: { anyOf: { required: string[] }[] } } };
      }
    ).dependentSchemas.device.not.anyOf.map((b) => b.required[0]);
    expect(props.filter((k) => !DEVICE_COMPANIONS.includes(k)).sort()).toEqual(
      [...forbidden].sort(),
    );
  });

  test("missing type and extra keys are rejected", () => {
    expect(validateSpec(deviceSpec({ pose: "open" })).valid).toBe(false);
    expect(validateSpec(deviceSpec({ type: "stub-box", extra: 1 })).valid).toBe(false);
    expect(validateSpec(deviceSpec({ type: "Not Kebab" })).valid).toBe(false);
    expect(validateSpec(deviceSpec({ type: "stub-box", pose: "A_B" })).valid).toBe(false);
  });
});

describe("device validation", () => {
  test("valid type and pose give no diagnostics", () => {
    expect(codes(deviceSpec({ type: "stub-box", pose: "open" }))).toEqual([]);
  });

  test("unknown type lists the registered types", () => {
    const d = validate(deviceSpec({ type: "stub-bax" }), { dc: stubPack }).diagnostics;
    expect(d.map((x) => x.code)).toEqual(["device/unknown-type"]);
    expect(d[0]!.severity).toBe("error");
    expect(d[0]!.message).toContain("stub-box");
    expect(d[0]!.suggestion).toBe('Did you mean "stub-box"?');
  });

  test("unknown pose lists the poses", () => {
    const d = validate(deviceSpec({ type: "stub-box", pose: "opne" }), {
      dc: stubPack,
    }).diagnostics;
    expect(d.map((x) => x.code)).toEqual(["device/unknown-pose"]);
    expect(d[0]!.message).toContain("closed, open");
    expect(d[0]!.suggestion).toBe('Did you mean "open"?');
  });

  test("a figure with no poses is an error", () => {
    const none = {
      devices: { get: () => ({ type: "x", poses: [], build: () => ({}) }), types: () => ["x"] },
    } as never;
    expect(
      validate(deviceSpec({ type: "x" }), { dc: none }).diagnostics.map((d) => d.code),
    ).toEqual(["device/no-poses"]);
  });

  test("an empty registry says so", () => {
    const empty = { devices: { get: () => undefined, types: () => [] } } as never;
    const d = validate(deviceSpec(), { dc: empty }).diagnostics;
    expect(d[0]!.message).toContain("none");
  });

  test("without a DC pack render errors with render/dc-pack-required", async () => {
    const r = await render(deviceSpec(), { theme: fixtureTheme("dark", true), font: "system" });
    expect(r.outputs).toEqual([]);
    expect(r.diagnostics.map((d) => d.code)).toContain("render/dc-pack-required");
  });

  test("an omitted pose builds the first pose", async () => {
    calls.length = 0;
    const r = await render(deviceSpec(), {
      dc: stubPack,
      theme: fixtureTheme("dark", true),
      font: "system",
    });
    expect(r.diagnostics).toEqual([]);
    expect(calls).toEqual([{ pose: "closed" }]);
    calls.length = 0;
    await render(deviceSpec({ type: "stub-box", pose: "open" }), {
      dc: stubPack,
      theme: fixtureTheme("dark", true),
      font: "system",
    });
    expect(calls).toEqual([{ pose: "open" }]);
  });
});

describe("device render", () => {
  const dark = fixtureTheme("dark", true);
  const light = fixtureTheme("light", false);
  const svgOf = async (theme = dark, font: "system" | "embed" = "system", spec = deviceSpec()) => {
    const r = await render(spec, { dc: stubPack, theme, font, idPrefix: "pc-test" });
    expect(r.diagnostics).toEqual([]);
    return r.outputs[0]!.data as string;
  };

  test("the card carries the four corners; title and hint upper-cased", async () => {
    const svg = await svgOf();
    expect(svg).toContain('<rect class="fig-card" x="0.5" y="0.5" width="479" height="319"/>');
    expect(svg).toContain('data-c="fig" x="20" y="28">Fig 1<');
    expect(svg).toContain('data-c="title" x="460" y="28" text-anchor="end">STUB BOX PAIR<');
    expect(svg).toContain('data-c="hint" x="20" y="302">POSE CLOSED<');
    expect(svg).toContain('data-c="readout" x="460" y="302" text-anchor="end">2 boxes · 0 W<');
    expect(svg).toContain('aria-label="Two boxes, closed"');
    expect(svg).toMatch(/^<svg [^>]*class="iso-svg iso"/);
  });

  test("items are in order inside g.figure, after the back", async () => {
    const svg = await svgOf();
    const at = (s: string) => svg.indexOf(s);
    expect(at('<g class="figure">')).toBeGreaterThan(at('class="stub-bench"'));
    expect(at('<g class="it" data-name="box.0">')).toBeGreaterThan(at('<g class="figure">'));
    expect(at('data-name="box.1"')).toBeGreaterThan(at('data-name="box.0"'));
    expect(svg).toContain(".stub-bench{fill:none}");
  });

  test("--anatomy-card follows the theme background, dark and light", async () => {
    expect(await svgOf(dark)).toContain(`--anatomy-card:${dark.background};`);
    expect(await svgOf(light)).toContain(`--anatomy-card:${light.background};`);
    const d = themeVars(dark);
    const l = themeVars(light);
    expect(d).toContain("--anatomy-shade-0:#0f0f0f");
    expect(l).toContain("--anatomy-shade-0:#dcdcd9");
    expect(l).toContain(`--anatomy-text:${light.text.primary}`);
    expect(l).toContain(`--anatomy-muted:${light.text.secondary}`);
    expect(l).toContain(`--anatomy-mono:${light.font.mono}`);
    expect(l).toContain(`--anatomy-page:${light.background}`);
  });

  test("the five neutral themes keep anatomy's own set; blueprint carries its hue", () => {
    const own = (t: typeof dark): string => {
      const base = t.colorScheme === "dark" ? ANATOMY_DARK : ANATOMY_LIGHT;
      const v: Record<string, string> = {
        ...base,
        card: t.background,
        paper: t.background,
        page: t.background,
        text: t.text.primary,
        muted: t.text.secondary,
        mono: t.font.mono ?? t.font.family,
      };
      return Object.entries(v)
        .map(([k, x]) => `--anatomy-${k}:${x}`)
        .join(";");
    };
    for (const id of ["light", "dark", "mono", "ink", "paper"]) {
      const t = themeRegistry.get(id)!;
      expect(themeVars(t), id).toBe(own(t));
    }
    const bp = themeRegistry.get("blueprint")!;
    const vars = Object.fromEntries(
      themeVars(bp)
        .split(";")
        .map((d) => d.replace("--anatomy-", "").split(/:(.*)/s).slice(0, 2)),
    ) as Record<string, string>;
    const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    for (const k of ["face", "shade-0", "shade-3", "lo", "mid", "hi", "halo"]) {
      const [r, , b] = ch(vars[k]!);
      expect(b, k).toBeGreaterThan(r!); // blue-tinted, not neutral grey
    }
    expect(vars["hi"]).not.toBe(ANATOMY_DARK["hi"]);
    expect(vars["lit"]).toBe(ANATOMY_DARK["lit"]);
  });

  test("mono falls back to the display family when the theme has none", () => {
    const t = { ...dark, font: { ...dark.font, mono: undefined } };
    expect(themeVars(t)).toContain(`--anatomy-mono:${dark.font.family}`);
  });

  test("ids are prefixed, with their references", async () => {
    const svg = await svgOf();
    expect(svg).toContain('id="pc-test-bench"');
    expect(svg).toContain("url(#pc-test-bench)");
    expect(svg).not.toContain('id="bench"');
    expect(svg).toMatch(/^<svg id="pc-test" /);
  });

  test("the default prefix comes from the spec and options", async () => {
    const r = await render(deviceSpec(), { dc: stubPack, theme: dark, font: "system" });
    expect(r.outputs[0]!.data).toMatch(/^<svg id="pc-[0-9a-f]{8}" /);
  });

  test("every style rule is scoped under the figure's id; names are escaped", async () => {
    const svg = await svgOf(dark, "embed");
    const css = /<style>([\s\S]*?)<\/style>/.exec(svg)![1]!;
    // at-rules that carry no selectors of the page (font faces, keyframe steps) are not style rules
    const styled = css.replace(/@(?:font-face|keyframes)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, "");
    const rules = [...styled.matchAll(/(?:^|\})\s*([^{}@][^{}]*)\{/gm)]
      .map((m) => m[1]!.trim())
      .filter((r) => !r.startsWith("@"));
    expect(rules.length).toBeGreaterThan(40);
    for (const sel of rules)
      for (const part of sel.split(",")) expect(part.trim().startsWith("#pc-test")).toBe(true);
    expect(css).toContain("@media (prefers-reduced-motion:reduce){#pc-test");
    expect(css).toContain("#pc-test .stub-bench{fill:none}");
    expect(css).toContain("#pc-test{display:block");
    expect(esc('a"b<c')).toBe("a&quot;b&lt;c");
  });

  const svgOfWith = async (o: Record<string, unknown>) => {
    const r = await render(deviceSpec(), {
      dc: stubPack,
      font: "system",
      idPrefix: "pc-test",
      ...o,
    } as never);
    expect(r.diagnostics).toEqual([]);
    return r.outputs[0]!.data as string;
  };

  test("deterministic: same spec and options, same bytes", async () => {
    expect(await svgOf(dark, "embed")).toBe(await svgOf(dark, "embed"));
    expect(await svgOf(light)).toBe(await svgOf(light));
  });

  test("font embed adds a scoped mono face first in the mono list; system does not", async () => {
    const emb = await svgOf(dark, "embed");
    expect(emb).toContain('@font-face{font-family:"pc-test-mono"');
    expect(emb).toContain('--anatomy-mono:"pc-test-mono",');
    expect(await svgOf(dark, "system")).not.toContain("@font-face");
  });

  test("animated and static are the same bytes; other outputs are an error, not a crash", async () => {
    const both = await render(deviceSpec(), {
      dc: stubPack,
      theme: dark,
      font: "system",
      idPrefix: "pc-test",
      outputs: ["animated", "static"],
    });
    expect(both.outputs.map((o) => o.path)).toEqual(["diagram.svg", "diagram.static.svg"]);
    expect(both.outputs[0]!.data).toBe(both.outputs[1]!.data);
    for (const kind of ["steps", "interactive", "gif", "mp4"] as const) {
      const r = await render(deviceSpec(), {
        dc: stubPack,
        theme: dark,
        font: "system",
        outputs: [kind],
      });
      expect(r.outputs).toEqual([]);
      expect(r.diagnostics.map((d) => d.code)).toEqual(["device/output-unsupported"]);
      expect(r.diagnostics[0]!.message).toContain(`"${kind}"`);
      expect(r.diagnostics[0]!.suggestion).toContain("animated, static or png");
    }
  });

  test("dark pairing: a light spec carries the dark pair's set in a scoped media block", async () => {
    const pair = fixtureTheme("dark", true);
    const svg = await svgOfWith({ theme: light, darkTheme: pair });
    const m = /@media \(prefers-color-scheme: dark\)\{#pc-test\{([^}]*)\}\}/.exec(svg);
    expect(m).not.toBeNull();
    expect(m![1]).toContain(`--anatomy-card:${pair.background}`);
    // font embedding keeps the scoped mono face first in the dark set too
    const embedded = await svgOfWith({ theme: light, darkTheme: pair, font: "embed" });
    expect(embedded).toMatch(
      /prefers-color-scheme: dark\)\{#pc-test\{[^}]*--anatomy-mono:"pc-test-mono"/,
    );
  });

  test("dark pairing: darkTheme null, or a dark spec, has no media block; the registry pairs light with dark", async () => {
    expect(await svgOfWith({ theme: light, darkTheme: null })).not.toContain(
      "prefers-color-scheme",
    );
    expect(await svgOfWith({ theme: dark })).not.toContain("prefers-color-scheme");
    const themes = {
      get: (id: string) => (id === "dark" ? dark : id === "light" ? light : undefined),
      list: () => ["dark", "light"],
    };
    const paired = await svgOfWith({ theme: light, themes });
    expect(paired).toContain(`--anatomy-card:${dark.background}`);
    expect(paired).toContain("prefers-color-scheme: dark");
  });

  test("the default id prefix follows the dark pair: default pairing and darkTheme null differ", async () => {
    const themes = {
      get: (id: string) => (id === "dark" ? dark : id === "light" ? light : undefined),
      list: () => ["dark", "light"],
    };
    const idOf = async (o: Record<string, unknown>) => {
      const r = await render(deviceSpec(), {
        dc: stubPack,
        theme: light,
        font: "system",
        ...o,
      } as never);
      return /<svg id="([^"]+)"/.exec(r.outputs[0]!.data as string)![1];
    };
    const paired = await idOf({ themes });
    const optedOut = await idOf({ themes, darkTheme: null });
    expect(paired).toMatch(/^pc-/);
    expect(paired).not.toBe(optedOut);
  });

  test("png: a PNG of the right size; the SVG it rasterises has no custom properties", async () => {
    const seen: string[] = [];
    const r = await createRender({
      validate,
      buildScene,
      createAnimator,
      exportOutputs,
      rasterize: (svg, o) => {
        seen.push(svg);
        return rasterize(svg, o);
      },
      emit,
      optimize,
    })(deviceSpec(), { dc: stubPack, theme: dark, font: "embed", outputs: ["png"] });
    expect(r.diagnostics).toEqual([]);
    const png = r.outputs[0]!;
    expect([png.kind, png.path, png.mime]).toEqual(["png", "diagram.png", "image/png"]);
    const data = png.data as Uint8Array;
    expect(data.byteLength).toBeGreaterThan(1000);
    const view = new DataView(data.buffer, data.byteOffset);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([960, 640]);
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toContain("var(");
    expect(seen[0]).toContain(`fill:${dark.background}`);
    // the SVG outputs keep their variables
    expect(await svgOf()).toContain("var(--anatomy-");
  });

  test("png.step is ignored with a warning; png.scale is honoured", async () => {
    const r = await render(deviceSpec(), {
      dc: stubPack,
      theme: dark,
      font: "system",
      outputs: ["png"],
      png: { step: 2, scale: 1 },
    });
    expect(r.diagnostics.map((d) => `${d.severity}:${d.code}`)).toEqual([
      "warning:device/png-step-ignored",
    ]);
    const view = new DataView((r.outputs[0]!.data as Uint8Array).buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([480, 320]);
  });

  test("png.time is ignored with the same warning", async () => {
    const r = await render(deviceSpec(), {
      dc: stubPack,
      theme: dark,
      font: "system",
      outputs: ["png"],
      png: { time: 1.5 },
    });
    expect(r.diagnostics.map((d) => `${d.severity}:${d.code}@${d.path}`)).toEqual([
      "warning:device/png-step-ignored@/png/time",
    ]);
    expect(r.diagnostics[0]!.message).toContain("png.time");
  });

  test("png over the frame limit is export/too-large, with no rasterise", async () => {
    let rasterised = 0;
    const r = await createRender({
      validate,
      buildScene,
      createAnimator,
      exportOutputs,
      rasterize: (svg, o) => {
        rasterised++;
        return rasterize(svg, o);
      },
      emit,
      optimize,
    })(deviceSpec(), {
      dc: variant(() => ({ width: 20000, height: 20000 })),
      theme: dark,
      font: "system",
      outputs: ["png"],
    });
    expect(rasterised).toBe(0);
    expect(r.outputs).toEqual([]);
    expect(r.diagnostics.map((d) => d.code)).toEqual(["export/too-large"]);
  });

  test("a custom property that cannot be resolved for the raster is device/raster-vars", async () => {
    let chain = "red";
    for (let n = 8; n >= 1; n--) chain = `var(--nest${n},${chain})`;
    const r = await render(deviceSpec(), {
      dc: variant((b) => ({ css: `${b.css}\n.stub-bench{fill:${chain}}` })),
      theme: dark,
      font: "system",
      outputs: ["png"],
    });
    expect(r.outputs).toEqual([]);
    const d = r.diagnostics.find((x) => x.code === "device/raster-vars");
    expect(d?.severity).toBe("error");
    expect(d?.message).toContain("--nest");
  });

  test("the figure is built once per render, for svg and png alike", async () => {
    calls.length = 0;
    const r = await render(deviceSpec(), {
      dc: stubPack,
      theme: dark,
      font: "system",
      outputs: ["animated", "png"],
    });
    expect(r.diagnostics).toEqual([]);
    expect(r.outputs.map((o) => o.kind)).toEqual(["animated", "png"]);
    expect(calls).toHaveLength(1);
  });

  test("a light-theme png has no custom properties and the light background", async () => {
    const seen: string[] = [];
    const r = await createRender({
      validate,
      buildScene,
      createAnimator,
      exportOutputs,
      rasterize: (svg, o) => {
        seen.push(svg);
        return rasterize(svg, o);
      },
      emit,
      optimize,
    })(deviceSpec(), { dc: stubPack, theme: light, font: "embed", outputs: ["png"] });
    expect(r.diagnostics).toEqual([]);
    expect(seen[0]).not.toContain("var(");
    expect(seen[0]).toContain(`fill:${light.background}`);
    expect(seen[0]).not.toContain("prefers-color-scheme");
  });

  test("other canvas keys are ignored", async () => {
    const svg = await svgOf(
      dark,
      "system",
      deviceSpec(undefined, {
        canvas: { theme: "dark", grid: false, padding: 100, aspect: "16:9" },
      }) as never,
    );
    expect(svg).toContain('data-name="box.0"');
  });
});

describe("stylesheet parity", () => {
  // every class the kit emits, from the recorded fixtures plus the ctors the fixtures skip
  const emitted = (): string[] => {
    const strings: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === "string") strings.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(fixtures);
    const { isoKit, tube } = kit;
    const P = isoKit.fitProjection(
      [
        [0, 0, 0],
        [50, 50, 10],
      ],
      200,
      200,
    );
    const paths = isoKit.slabOf({ x: 0, y: 0, w: 40, d: 30, r: 2 }, 0, 10, P);
    strings.push(
      isoKit.solidSvg(paths, { halo: true, lit: true }),
      isoKit.lineSvg("M0 0L1 1", { tone: "hi", dotted: true }),
      isoKit.dotsSvg([[1, 1]], { pulse: true }),
      isoKit.wireSvg([0, 0], [5, 5], { tone: "mid" }),
      isoKit.faceTextSvg("", "x"),
      isoKit.fadedSvg([["M0 0L1 1", 0.5]]),
    );
    const pieces = tube.tubePieces(
      [
        [0, 0, 0],
        [30, 0, 0],
        [30, 30, 0],
      ],
      2,
      P,
    );
    for (const p of pieces) strings.push(tube.tubeSvg(p));
    return strings;
  };

  test("every element the kit emits has a class with a rule in the ported stylesheet", () => {
    const elements = new Set<string>();
    for (const s of emitted()) for (const m of s.matchAll(/class="([^"]+)"/g)) elements.add(m[1]!);
    // svg root and the card/figure classes are styled elsewhere
    const rooted = [...elements].filter((e) => e !== "iso-svg iso");
    expect(rooted.length).toBeGreaterThan(8);
    const missing = rooted.filter(
      (list) => !list.split(" ").some((c) => ISO_CSS.includes(`.${c}`)),
    );
    expect(missing).toEqual([]);
  });

  test("the dropped HTML rules are gone, the SVG rules kept", () => {
    expect(ISO_CSS).not.toContain(".iso-plate");
    expect(ISO_CSS).not.toContain(".iso-legend");
    expect(ISO_CSS).not.toContain(".iso-swatch");
    expect(ISO_CSS).toContain(".iso-shade[data-shade=");
    expect(ISO_CSS).toContain(".tb-ring");
  });
});
