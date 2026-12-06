import { describe, expect, it } from "vitest";
import { themeNames, themeRegistry } from "../src/index.js";

describe("ink and paper themes", () => {
  it("lists the six names in order", () => {
    expect(themeNames).toEqual(["light", "dark", "blueprint", "mono", "ink", "paper"]);
  });

  it("pairs a dark and a light scheme", () => {
    expect(themeRegistry.get("ink")!.colorScheme).toBe("dark");
    expect(themeRegistry.get("paper")!.colorScheme).toBe("light");
  });

  it("carries the mockup colours", () => {
    expect(themeRegistry.get("ink")!.flows.normal).toBe("#2ee6c8");
    expect(themeRegistry.get("paper")!.background).toBe("#f3f1ec");
  });

  it("uses the explicit hardware tokens", () => {
    expect(themeRegistry.get("ink")!.hardware).toEqual({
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
    });
    expect(themeRegistry.get("paper")!.hardware).toEqual({
      chassis: {
        top: "#ffffff",
        lit: "#ebe8e1",
        shade: "#d9d5cc",
        deep: "#4a4a4a",
        bevel: "#ffffff",
        ink: "#2b2b2b",
      },
      subject: { top: "#3b3b3b", front: "#1f1f1f", side: "#2a2a2a", deep: "#555555" },
      slot: "#f6f4ef",
      hole: "#cfcac0",
      screw: "#7a7a7a",
      rule: "#2b2b2b",
      ledOn: "#00897b",
      ledOff: "#8a8a8a",
    });
  });

  it.each(["ink", "paper"])("%s matches its snapshot", (id) =>
    expect(themeRegistry.get(id)).toMatchSnapshot(),
  );
});
