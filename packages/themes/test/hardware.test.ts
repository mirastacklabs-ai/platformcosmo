import { describe, expect, it } from "vitest";
import type { ThemeTokens } from "@platformcosmo/core";
import { contrastRatio, parseColor } from "../src/color.js";
import { themeNames, themeRegistry, validateTheme } from "../src/index.js";

type Mutable<T> = { -readonly [K in keyof T]: Mutable<T[K]> };

const ratio = (a: string, b: string): number => contrastRatio(parseColor(a)!, parseColor(b)!);

describe("derived hardware tokens", () => {
  it("derives light hardware from parts.metal and parts.accent", () => {
    const t = themeRegistry.get("light")!;
    expect(t.hardware!.chassis).toMatchObject({
      lit: "#dcdad3",
      top: t.parts.metal.top,
      shade: t.parts.metal.right,
      ink: t.parts.metal.stroke,
    });
    expect(t.hardware!.subject.front).toBe("#00695f");
    expect(t.hardware!.ledOn).toBe("#4ade80");
    expect(t.hardware!.rule).toBe("#5e5e5e");
  });

  it.each(["light", "dark", "blueprint", "mono"])("%s hardware matches its snapshot", (id) =>
    expect(themeRegistry.get(id)!.hardware).toMatchSnapshot(),
  );

  it.each(themeNames)(
    "%s: LEDs (ledOn, dc.led.*) read on slot (>= 3:1), ink lines on lit chassis (>= 1.5:1), chassis top lighter than shade",
    (id) => {
      const t = themeRegistry.get(id)!;
      const h = t.hardware!;
      for (const led of [h.ledOn, t.dc.led.ok, t.dc.led.warn, t.dc.led.fail]) {
        expect(ratio(led, h.slot), `${id} led ${led} on slot ${h.slot}`).toBeGreaterThanOrEqual(3);
      }
      expect(ratio(h.chassis.ink, h.chassis.lit), `${id} ink on lit`).toBeGreaterThanOrEqual(1.5);
      const sum = (c: string): number => {
        const p = parseColor(c)!;
        return p.r + p.g + p.b;
      };
      expect(sum(h.chassis.top)).toBeGreaterThan(sum(h.chassis.shade));
    },
  );

  it("a theme file without hardware still validates (pre-1.3.0 custom themes)", () => {
    const old: { hardware?: unknown } = structuredClone(themeRegistry.get("light")!);
    delete old.hardware;
    expect(validateTheme(old).diagnostics).toEqual([]);
  });

  it("a partial hardware block is rejected", () => {
    const t = structuredClone(themeRegistry.get("light")!) as Mutable<ThemeTokens>;
    delete (t.hardware as { slot?: unknown }).slot;
    expect(validateTheme(t).diagnostics[0]).toMatchObject({
      code: "theme/missing-key",
      path: "/hardware/slot",
    });
  });

  it("hardware is validated when present", () => {
    const t = structuredClone(themeRegistry.get("light")!) as Mutable<ThemeTokens>;
    t.hardware!.chassis.top = "url(x)";
    expect(validateTheme(t).diagnostics[0]).toMatchObject({
      code: "theme/invalid-color",
      path: "/hardware/chassis/top",
    });
  });
});
