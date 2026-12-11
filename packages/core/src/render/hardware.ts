import type {
  Box3,
  SceneAssemblyNode,
  SceneGraph,
  ScenePart,
  FaceFeature,
  HardwareMaterial,
  Projection,
  SvgNode,
} from "../contracts/index.js";
import { h } from "../emit/xml.js";
import type { FourTone } from "../geometry/index.js";
import { bevelPath, featurePaths } from "../geometry/index.js";
import type { FinPaths } from "../geometry/index.js";

/**
 * Class of a hardware face: the material's tone. Scene-part hardware faces carry no face `id`
 * (Task 7 brief); assembly hardware faces keep theirs, because assembly faces are addressed by id.
 */
export function hardwareFaceClass(P: string, material: HardwareMaterial, tone: FourTone): string {
  return `${P}-hface ${P}-h-${material}-${tone}`;
}

/**
 * The fin paths of a finned hardware box, after its base faces: the occluded faces (no stroke,
 * the far face along the spread axis), then the ends, then the tops. Axis x hides `shade` faces
 * and shows `lit` ends; axis y the reverse.
 */
export function hardwareFins(
  P: string,
  material: HardwareMaterial,
  axis: "x" | "y",
  paths: FinPaths,
): SvgNode[] {
  const [hidden, end] = axis === "x" ? (["shade", "lit"] as const) : (["lit", "shade"] as const);
  const out: SvgNode[] = [];
  if (paths.occluded !== "") {
    out.push(
      h("path", {
        class: `${hardwareFaceClass(P, material, hidden)} ${P}-hface-nostroke`,
        d: paths.occluded,
      }),
    );
  }
  if (paths.ends !== "") {
    out.push(h("path", { class: hardwareFaceClass(P, material, end), d: paths.ends }));
  }
  if (paths.tops !== "") {
    out.push(h("path", { class: hardwareFaceClass(P, material, "top"), d: paths.tops }));
  }
  return out;
}

/**
 * What a hardware box draws after its faces: the bevel band, then the feature paths in order.
 * Consecutive paths with the same role, line flag and fade merge into one element.
 */
export function hardwareDecor(
  box: Box3,
  bevel: number | undefined,
  features: readonly FaceFeature[] | undefined,
  projection: Projection,
  P: string,
  ledClass: string,
): SvgNode[] {
  const out: SvgNode[] = [];
  if (bevel !== undefined && bevel > 0) {
    out.push(h("path", { class: `${P}-hf-bevel`, d: bevelPath(box, bevel, projection) }));
  }
  const runs: { cls: string; d: string[] }[] = [];
  let last = "";
  for (const f of features ?? []) {
    for (const fp of featurePaths(box, f, projection)) {
      const key = `${fp.role}|${fp.line}|${fp.fade === true}`;
      const cls = [`${P}-${fp.line ? "hl" : "hf"}-${fp.role}`];
      if (fp.fade) cls.push(`${P}-hl-fade`);
      if (fp.role === "led" && !fp.line) cls.push(ledClass);
      if (key === last) runs[runs.length - 1]!.d.push(fp.d);
      else runs.push({ cls: cls.join(" "), d: [fp.d] });
      last = key;
    }
  }
  for (const r of runs) out.push(h("path", { class: r.cls, d: r.d.join(" ") }));
  return out;
}

/**
 * True when the scene holds any content that can draw a hardware class (`-h-`, `-hf-`, `-hl-`):
 * an object with `hardware`, a scene part (or child) with `material`, or an assembly primitive
 * with `material`. It decides whether `theme.hardware` enters the id prefix hash, so it must be
 * a superset of what the emit stage's `usesHardware` finds in the drawn classes: under-hashing
 * lets two pages share an id prefix while their hardware tones differ; over-hashing only
 * changes an id.
 * @internal
 */
export function mayDrawHardware(scene: SceneGraph): boolean {
  const hasMaterial = (p: ScenePart): boolean =>
    p.material !== undefined || (p.children ?? []).some((c) => c.material !== undefined);
  if (scene.objects.some((o) => o.hardware !== undefined || (o.parts ?? []).some(hasMaterial))) {
    return true;
  }
  const walk = (n: SceneAssemblyNode): boolean =>
    (n.geometry?.primitives ?? []).some((p) => p.material !== undefined) || n.children.some(walk);
  // Close-up instances are not in `assemblies` (contracts/assembly.ts); `views` only re-rotate them.
  const all = [
    ...(scene.assemblies?.assemblies ?? []),
    ...(scene.assemblies?.levels ?? []).flatMap((l) => (l.assembly ? [l.assembly] : [])),
  ];
  return all.some((a) => walk(a.root));
}
