import { describe, expect, test } from "vitest";
import { themeRegistry } from "../../themes/src/index.js";
import type { ThemeTokens } from "../src/contracts/index.js";
import { render } from "../src/render/index.js";
import { darkPairOf } from "../src/render/theme-pair.js";

const theme = (id: string): ThemeTokens => themeRegistry.get(id) as ThemeTokens;
const spec = (t: string) => ({
  meta: { version: "1" },
  canvas: { theme: t },
  nodes: [{ id: "a", type: "server" }],
});
const svgOf = async (t: string, extra: Record<string, unknown> = {}): Promise<string> => {
  const r = await render(spec(t) as never, { themes: themeRegistry, font: "system", ...extra });
  const out = r.outputs.find((o) => o.path.endsWith(".svg"));
  if (!out) throw new Error(JSON.stringify(r.diagnostics));
  return out.data as string;
};
const darkBlocks = (svg: string): string[] =>
  svg.match(/@media \(prefers-color-scheme:dark\)\{[^@]*\}\}/g) ?? [];

describe("darkPairOf", () => {
  test("paper pairs with ink", () => expect(darkPairOf(theme("paper"))).toBe("ink"));
  test("other light themes pair with dark", () => {
    expect(darkPairOf(theme("light"))).toBe("dark");
    expect(darkPairOf(theme("mono"))).toBe("dark");
  });
  test("dark themes have no pair", () => {
    for (const id of ["dark", "ink", "blueprint"]) expect(darkPairOf(theme(id))).toBeUndefined();
  });
  test("a custom dark theme with the id paper has no pair", () => {
    const custom = { ...theme("ink"), id: "paper" } as ThemeTokens;
    expect(custom.colorScheme).toBe("dark");
    expect(darkPairOf(custom)).toBeUndefined();
  });
});

describe("prefers-color-scheme pairing in render", () => {
  test("paper gets one dark block with ink's background", async () => {
    const blocks = darkBlocks(await svgOf("paper"));
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toContain("--pc-background:#121212");
  });
  test("ink gets none", async () => {
    expect(darkBlocks(await svgOf("ink"))).toHaveLength(0);
  });
  test("an explicit darkTheme overrides the paper to ink pairing", async () => {
    const blocks = darkBlocks(await svgOf("paper", { darkTheme: theme("blueprint") }));
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).not.toContain("--pc-background:#121212");
    expect(blocks[0]).toContain(`--pc-background:${theme("blueprint").background}`);
  });
  test("light is byte-identical to an explicit dark pair", async () => {
    const implicit = await svgOf("light");
    const explicit = await svgOf("light", { darkTheme: theme("dark") });
    expect(implicit).toBe(explicit);
    expect(darkBlocks(implicit)).toHaveLength(1);
  });
});
