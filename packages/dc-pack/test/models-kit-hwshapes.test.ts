import { describe, expect, it } from "vitest";
import { hwShapes } from "@platformcosmo/parts-base";
import { dcPack } from "../src/index.js";
import { ModelKit } from "../src/models/kit.js";
import { ctxBox, request } from "./model-helpers.js";

describe("kit.shape() over every hw shape", () => {
  for (const def of hwShapes) {
    for (const turned of [false, true]) {
      it(`${def.id} builds at its default size, turned=${turned}`, () => {
        const k = new ModelKit(
          request("gpu-node", ctxBox(2, 2, 0.9), { turned }),
          dcPack.hardware!.envelope("gpu")!,
        );
        const s = def.defaultSize;
        expect(() => k.shape("s", def.id, [10, 10, 5], [s.x, s.y, s.z], {})).not.toThrow();
        expect(k.done()).toHaveLength(1);
      });
    }
  }
});
