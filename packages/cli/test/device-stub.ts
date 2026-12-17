// A test-only figure registry: two boxes on a bench, drawn with the ported kit. No real device yet.
import type {
  DcPack,
  DeviceFigureBuild,
  DeviceFigureContext,
  DeviceFigureDef,
  DeviceFigureRegistry,
} from "@platformcosmo/core";
import { anatomyKit as kit } from "@platformcosmo/core/internal";

const { boxCorners, fitProjection, slabOf, solidSvg } = kit.isoKit;
const W = 480;
const H = 320;

export const calls: DeviceFigureContext[] = [];

export const stubDef: DeviceFigureDef = {
  type: "stub-box",
  poses: ["closed", "open"],
  build(ctx): DeviceFigureBuild {
    calls.push(ctx);
    const plans = [
      { x: 0, y: 0, w: 60, d: 40, r: 3 },
      { x: 70, y: 10, w: 30, d: 30, r: 2 },
    ];
    const P = fitProjection(
      plans.flatMap((p) => boxCorners(p, 0, 20)),
      W,
      H,
      { pad: 60 },
    );
    const items = plans.map((plan, i) => ({
      name: `box.${i}`,
      svg: solidSvg(slabOf(plan, 0, 20, P), { halo: i === 0 }),
    }));
    return {
      width: W,
      height: H,
      label: `Two boxes, ${ctx.pose}`,
      fig: "Fig 1",
      title: "Stub box pair",
      hint: `pose ${ctx.pose}`,
      readout: "2 boxes · 0 W",
      back: `<defs><clipPath id="bench"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><rect class="stub-bench" clip-path="url(#bench)" width="${W}" height="${H}"/>`,
      items,
      css: ".stub-bench{fill:none}",
    };
  },
};

export const stubRegistry: DeviceFigureRegistry = {
  get: (type) => (type === stubDef.type ? stubDef : undefined),
  types: () => [stubDef.type],
};

/** A DC pack with only the figure registry; the diagram pipeline is never entered for a device. */
export const stubPack = { devices: stubRegistry } as unknown as DcPack;

export const deviceSpec = (device: Record<string, unknown> = { type: "stub-box" }, extra = {}) => ({
  meta: { version: "1", title: "Stub" },
  canvas: { theme: "dark" },
  device,
  ...extra,
});
