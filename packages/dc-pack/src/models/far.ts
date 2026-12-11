/** The far model: a bevelled chassis with horizontal seams on the front and one status LED. */
import type { ModelKit } from "./kit.js";

/** Seams across the front of a far model: two on a tall device, one on a flat one. */
export const farBands = (k: ModelKit): 1 | 2 => (k.u >= 2 || k.heightMm > 100 ? 2 : 1);

/**
 * One chassis part (`chassis` material, 2 mm bevel; `subject` with `group` when `subjectGroup`
 * is given), `bands` seams across the front and one status LED on a slot recess in the top
 * band. The LED sits on the visible face: the front, or the rear when the device is turned.
 */
export function farModel(k: ModelKit, o: { bands: 1 | 2; subjectGroup?: string }): void {
  const W = k.widthMm;
  const D = k.depthMm;
  const H = k.heightMm;
  k.part("chassis", [0, 0, 0], [W, D, H], {
    material: o.subjectGroup === undefined ? "chassis" : "subject",
    bevelMm: 2,
    ...(o.subjectGroup === undefined ? {} : { group: o.subjectGroup }),
  });
  const side = k.turned ? "rear" : "front";
  for (let i = 1; i <= o.bands; i++) {
    k.feature("chassis", side, {
      kind: "seam",
      along: "u",
      role: "rule",
      rectMm: [0, (H * i) / (o.bands + 1), W, 0],
    });
  }
  const rw = Math.min(24, W * 0.1);
  const rh = Math.min(8, H * 0.14);
  const ru = W * 0.05;
  const rv = H * 0.9 - rh;
  k.feature("chassis", side, { kind: "inset", role: "slot", rectMm: [ru, rv, rw, rh] });
  const d = rh * 0.5;
  k.feature("chassis", side, {
    kind: "led",
    role: "led",
    nest: true,
    rectMm: [ru + rw * 0.15, rv + (rh - d) / 2, d, d],
  });
}
