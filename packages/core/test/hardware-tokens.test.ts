import { describe, expect, test } from "vitest";
import type { AnimationLayer, HardwareTokens, ThemeTokens } from "../src/contracts/index.js";
import { emit } from "../src/emit/index.js";
import { themeVars, usesHardware } from "../src/emit/styles.js";
import { buildModel, defaultIdPrefix } from "../src/render/index.js";
import { loadBalancerScene } from "./fixtures/scene.js";
import { fixtureTheme } from "./fixtures/theme.js";

const HW: HardwareTokens = {
  chassis: {
    top: "#2b2b2b",
    lit: "#1f1f1f",
    shade: "#171717",
    deep: "#0c0c0c",
    bevel: "#3a3a3a",
    ink: "#8d8d8d",
  },
  subject: { top: "#e9e9e9", front: "#b9b9b9", side: "#5a5a5a", deep: "#7d7d7d" },
  slot: "#181818",
  hole: "#333333",
  screw: "#6a6a6a",
  rule: "#9a9a9a",
  ledOn: "#2ee6c8",
  ledOff: "#6b6b6b",
};

const noAnim: AnimationLayer = { css: "", defs: [], layers: {}, duration: 0 };
const SPEC = { meta: { version: "1" }, nodes: [{ id: "a", type: "server" }] };

function emitWith(theme: ThemeTokens, darkTheme?: ThemeTokens): string {
  const model = buildModel({
    scene: loadBalancerScene(),
    theme,
    ...(darkTheme ? { darkTheme } : {}),
    font: "system",
    prefix: "pc-test",
  });
  return emit(model, noAnim, { font: "system" });
}

describe("hardware tokens", () => {
  test("themeVars lists hardware vars (raster inlining needs them)", () => {
    const vars = themeVars({ ...fixtureTheme(), hardware: HW });
    expect(vars.get("--pc-hardware-chassis-top")).toBe("#2b2b2b");
    expect(vars.get("--pc-hardware-ledOn")).toBe("#2ee6c8");
  });

  test("an output without hardware classes is byte-identical with or without theme.hardware", () => {
    expect(emitWith({ ...fixtureTheme(), hardware: HW })).toBe(emitWith(fixtureTheme()));
    const dark = fixtureTheme("dark", true);
    expect(emitWith({ ...fixtureTheme(), hardware: HW }, { ...dark, hardware: HW })).toBe(
      emitWith(fixtureTheme(), dark),
    );
  });

  test("the id prefix ignores theme.hardware unless hashHardware", () => {
    const base = { font: "embed", speed: 1, optimize: true } as const;
    const a = defaultIdPrefix(SPEC, { ...base, theme: fixtureTheme() });
    expect(defaultIdPrefix(SPEC, { ...base, theme: { ...fixtureTheme(), hardware: HW } })).toBe(a);
    expect(
      defaultIdPrefix(SPEC, {
        ...base,
        theme: { ...fixtureTheme(), hardware: HW },
        hashHardware: true,
      }),
    ).not.toBe(a);
  });

  test("usesHardware matches only hardware class tokens", () => {
    expect(usesHardware("pc-x", new Set(["pc-x-face", "pc-x-p-base-top"]))).toBe(false);
    expect(usesHardware("pc-x", new Set(["pc-x-h-chassis-top"]))).toBe(true);
    expect(usesHardware("pc-x", new Set(["pc-x-hl-ink"]))).toBe(true);
    expect(usesHardware("pc-x", new Set(["pc-x-hf-slot"]))).toBe(true);
  });
});
