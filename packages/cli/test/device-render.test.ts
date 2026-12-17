// A device spec through the CLI with a stub figure pack injected (Task 2 of the anatomy port).
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { defaultDeps, run } from "../src/index.js";
import { deviceSpec, stubPack } from "../../core/test/figure/stub.js";
import { tmp } from "./helpers.js";

describe("device spec", () => {
  test("build writes the figure SVG", async () => {
    const dir = await tmp();
    const file = join(dir, "node.cosmo.json");
    await writeFile(file, JSON.stringify(deviceSpec()));
    const r = await run(["build", file, "--font", "system", "--packs-dir", dir], {
      ...defaultDeps(),
      env: {},
      dcPack: stubPack,
    });
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0);
    const svg = await readFile(join(dir, "node.svg"), "utf8");
    expect(svg).toContain('class="iso-svg iso"');
    expect(svg).toContain('data-name="box.1"');
    expect(svg).toContain("STUB BOX PAIR");
  });

  test("validate reports an unknown type", async () => {
    const dir = await tmp();
    const file = join(dir, "bad.cosmo.json");
    await writeFile(file, JSON.stringify(deviceSpec({ type: "nope" })));
    const r = await run(["validate", file, "--packs-dir", dir], {
      ...defaultDeps(),
      env: {},
      dcPack: stubPack,
    });
    expect(r.code).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toContain("device/unknown-type");
  });
});
