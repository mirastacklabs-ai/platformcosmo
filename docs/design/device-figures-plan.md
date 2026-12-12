# Device Figures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One device drawn as the whole picture at anatomy's level of craft (lid off, hundreds of real solids, turned parts, routed cables, a framed card, spinning fans), data-driven from dc-pack models, starting with the GPU node, while every diagram output stays byte-identical.

**Architecture:** Core's assembly path grows: exact ray-cast depth order for non-box leaves, leaves split into several depth items (`pieces`), `<use>` sharing of identical leaves, a leaf craft audit, a figure budget class, three engine-internal part kinds (`turned`, `tube`, `fan`) and CSS spin/pulse. dc-pack's model kit gains a figure target that emits an assembly tree per pose; core places it as a `device` assembly (schema 1.4.0), adds a bench and a framed card, and steps its detail down under the figure budget.

**Tech Stack:** TypeScript 6 pnpm monorepo, vitest, JSON Schema 2020-12 + `json-schema-to-typescript`, SVGO, resvg-wasm (raster), containers via `scripts/pc`.

**Spec:** docs/design/device-figures.md (approved 2026-12-12). Engine map: `.superpowers/sdd/device-figures-recon.md` (git-ignored).

Scope of this revision: PR A, PR B and PR C in full; PR D, PR E+ and PR Z as an outline, to be detailed in a plan revision after the owner accepts the GPU node figure (Task 26), because that verdict may reshape them.

## Global Constraints

- Output must be byte-identical for the same input (D5). There is no JS in the SVG; CSS and SMIL animation only.
- The schema is the source of truth and changes additively: revision **1.4.0** for the new fields. Generated files are regenerated, never hand-edited: `types.gen.ts` (`scripts/pc gen:types`), `pack.gen.ts` (gen-pack), `examples.gen.ts` (`scripts/pc run gen:examples`), `plugin/bin/pcosmo.mjs` (`scripts/pc run bundle:plugin`).
- Everything runs in containers, through `scripts/pc`; never host node/pnpm/npx/tsc/vitest (a hook blocks them). dc-pack owns the hardware models; core owns geometry, depth, render and emit.
- Budgets: a spec containing a device figure, standalone or as a close-up level, is in the **figure budget class**: at most **1 MB** and **8,000 elements**. Diagram specs keep 150 KB and 300 KB (DC), with 5,000 elements.
- Diagram nodes keep today's look and budgets.
- Bundling or porting anatomy's code is an anti-goal: anatomy is MIT and third-party; we reimplement its ideas (owner decision, 2026-12-06). Never copy its code or its coordinate tables; the reference build is read for the parts list and the pose.
- A device figure must audit to zero in every pose and theme, and the z-buffer depth proof must be clean in every pose and theme.
- Every handle, latch, screw, fan and heat sink is a solid that sits on another solid; no detail painted on box faces passed off as parts.
- `turned`, `tube` and `fan` are engine-internal in 1.4.0: dc-pack models use them; they are not spec-level `part.shape` values.
- Conventional Commits with DCO sign-off: `git commit -s`. Stage files by name, never `git add .` or `-A`.
- No third-party artwork, documents or trademarks in repo, packs, tests or gallery (D65). The anatomy reference under `.superpowers/sdd/anatomy-ref/` is never committed.
- Visual goldens and gallery files move only in the task that moves them, reviewed by eye, never refreshed blind. PR A and PR B leave the gallery byte-identical; if `check:gallery` moves in either, stop and report to the controller.
- At most one background waiter per long run; its loop also exits on any failure marker (`FAIL|ERROR|Traceback|exit [1-9]`) or when the job dies. Never rerun tests on code that already passed.
- Commands below: targeted test = `scripts/pc build && scripts/pc exec vitest run <path>`; PR end = the PR gate.

## Review Focus

Failure modes the spec implies that no task's happy-path tests reach, most likely first. Each has a pinning test in the owning task.

1. **Non-box parts moving during an explode or build step** (a fan module lifting past cables, a drive sliding out past turned screws): the ray-cast order is exact only where the pair's relative displacement is constant. Expected: the GPU example's steps render with no `assembly/depth-approx` or `assembly/depth-ambiguous`, and the z-buffer is clean at mid-move samples. Pin: Task 2 `a turned part sliding past a cylinder`, Task 25 `example steps are exact`.
2. **Quarter-turned new kinds** (D's close-ups turn templates to the host front; mirrored rows): `worldLeaves` must turn a profile axis, a tube route and a fan face like it turns cylinder axes. Expected: the same part at 0/90/180/270 renders a clean z-buffer with the fan blades on the turned face. Pin: Tasks 12, 13, 14 `quarter turns`.
3. **Raster, GIF and MP4 of spinning fans and pulsing LEDs, and reduced motion:** resvg ignores CSS animation, so frames must come from `frameAt` overrides. Expected: PNG deterministic, GIF frames differ only in blade and LED pixels, reduced motion stills both. Pin: Task 15.
4. **A custom theme file written before 1.4.0** (no figure tones) rendering a device. Expected: SVG and PNG render through fallbacks to the hardware tones, no `var(` left in the raster input. Pin: Task 22 `custom theme without figure tones`.
5. **Bad step targets on a device spec** (a part path or program the model lacks, a typo in `device.type`). Expected: a diagnostic with did-you-mean and the JSON pointer, never a throw. Pin: Task 20 `device step targets are checked`.

## Spec coverage

| Spec section                                              | Tasks                                  |
| --------------------------------------------------------- | -------------------------------------- |
| §6.1 one model, figure target, poses                      | 19, 20, 24, 25                         |
| §6.2 `device` spec, close-up shape, path contract         | 17, 20, 25 (rendering of close-ups: D) |
| §6.3 `turned`, `tube`, `fan`, small solids                | 11, 12, 13, 14                         |
| §6.4 non-box depth, ambiguity, proof                      | 1, 2, 3, 11–14, 24, 25                 |
| §6.5 figure card, bench, readout                          | 20, 21                                 |
| §6.6 spin, pulse, reduced motion, exports                 | 15                                     |
| §6.7 craft audit                                          | 5, 22, 24, 25                          |
| §6.8 budget class, guard ladder, `<use>` sharing          | 4, 6, 23                               |
| §6.9 tone hierarchy, lit accent, stroke scale, six themes | 22                                     |
| §7 GPU node acceptance, owner side by side                | 16, 24, 25, 26                         |
| §8 folded scope: 1.4.0 `switch`/`storage`/`detailLevel`   | 18                                     |
| §8 folded scope: PR4 carries and old minors               | 7, 8, 9, 10                            |

---

# PR A — Depth, sharing, audit, budget class, PR4 carries

Branch `feat/device-figures-a` from main. Ends green with: exact order for overlapping non-box leaves, shared assembly leaves, the leaf audit, the figure budget class, every PR4 carry, and a byte-identical gallery.

### Task 1: True shapes and the exact ray cast

**Files:**

- Create: `packages/core/src/depth/shapes.ts`
- Test: `packages/core/test/depth-shapes.test.ts` (create)

**Interfaces:**

- Consumes: `viewDir(projection)` (`geometry/parts.ts:131`), `Box3`, `Axis`, `QuarterTurn`, `PartPrimitive`.
- Produces:
  - `type DepthShape = { kind: "box"; box: Box3 } | { kind: "wedge"; box: Box3; rotate: QuarterTurn } | { kind: "cyl"; axis: Axis; box: Box3 } | { kind: "union"; parts: readonly DepthShape[] }` (world, rest pose; Tasks 12 and 13 add `frustum` and `capsules`)
  - `hitDepth(s: DepthShape, p0: Vec3, dir: Vec3): number | undefined` — the largest `t` with `p0 + t·dir` on the surface (the point the viewer sees), `undefined` on a miss
  - `insideShape(s: DepthShape, p: Vec3): boolean` (boundary counts as outside)
  - `shapeOrder(a: DepthShape, b: DepthShape, projection: Projection): "a-behind" | "b-behind" | "disjoint" | "ambiguous"`
  - `leafShape(prims: readonly PartPrimitive[]): DepthShape | undefined` — box/plate/card → `box`, wedge → `wedge`, cylinder/shaft/stud → `cyl`, several → `union`; any `prism`, `ring`, `tray` or `sprite` → `undefined` (today's rules apply)

`shapeOrder` casts rays along `viewDir` through a deterministic grid over the intersection of the two shapes' screen bounding rects; only rays that hit both count; the nearer hit decides each sample (ties within 1e-9 skipped). All samples one way → that order; none → `disjoint`; mixed → `ambiguous`. Grid density is the builder's (§9); the z-buffer proof (Task 3) judges it.

- [ ] **Step 1: Write failing tests:** `hitDepth` of a unit box at the origin from `p0 = (0.5, 0.5, -10)` along `(1, 1, 1)` hits the visible face; a miss returns `undefined`; a `cyl` on `x` of radius 0.5 misses a ray that hits its box corner; `insideShape` of a `cyl` is false at a box corner and true at the axis; `shapeOrder`: a cylinder on `y` lying in front of a tall box (boxes overlap, not separable) → `a-behind` for (box, cyl); two disjoint-on-screen boxes → `disjoint`; a cylinder passing through a box (interpenetrating) → `ambiguous`; `leafShape` of `[box, stud]` is a `union`, of `[ring]` is `undefined`; two calls give deep-equal results.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/depth-shapes.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the four functions with closed-form ray/box, ray/wedge (slab planes), ray/cylinder intersections.
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/depth/shapes.ts packages/core/test/depth-shapes.test.ts` then `git commit -s -m "feat(core): true depth shapes and an exact ray-cast pair order"`

### Task 2: Epochs order overlapping non-box pairs by the ray cast

**Files:**

- Modify: `packages/core/src/depth/epochs.ts` (`DepthItemInput` :146–:189; the per-pair certification of the header's step 3, :80; diagnostics near :2806)
- Modify: `packages/core/src/render/assembly/world.ts` (`depthItems` :220)
- Modify: `DECISIONS.md` (row D90)
- Test: `packages/core/test/depth-shapes-epochs.test.ts` (create)

**Interfaces:**

- Consumes: `DepthShape`, `shapeOrder`, `leafShape` (Task 1).
- Produces:
  - `DepthItemInput.shape?: DepthShape` — set by `depthItems` on every unsplit leaf that does not `fills` and whose `leafShape` is defined
  - For a pair whose screen rects overlap, whose boxes have no separating axis, and that is not decided by today's fill rules: when the pair's relative displacement is constant over the phase (both static, or moved only by a common ancestor), `shapeOrder` of the displaced shapes gives a **certified** edge (`disjoint` gives none). Moving pairs keep separation and bisection.
  - Diagnostic `{ severity: "warning", code: "assembly/depth-ambiguous", message: "Parts <a> and <b> interpenetrate; their order is undefined.", params: { a, b } }` for `ambiguous`, once per pair; no edge is added (today's fallback stays).
  - D90: `| D90 | <today> | Overlapping non-box assembly leaves are ordered by an exact ray cast against their true shapes (box, wedge, cylinder; later frustum and capsule) where their relative displacement is constant; disagreeing samples are assembly/depth-ambiguous and fail the craft audit; figure budget class 1 MB / 8,000 elements read from render/budget.ts | grid sort; splitting curved items | device-figures.md §6.4, §6.8 |`

- [ ] **Step 1: Write failing tests:**
  - `a cylinder lying across a box`: the existing `solids that do not fill their box (E-Q02)` static fixture now yields a certified edge, no `assembly/depth-approx`, `stats.approximateIntervals === 0`;
  - `cylinders on x and y crossing`: two shafts at right angles, one above the other, order follows the upper one; reversing input order gives the same `order`;
  - `interpenetrating pair`: a stud through a plate → exactly one `assembly/depth-ambiguous` naming both paths;
  - **Review Focus 1** `a turned part sliding past a cylinder` (here: a shaft moving along +x past a static cylinder whose screen rect it crosses): no certified ray-cast edge is added in the moving phase and the result equals today's (pin `order` and the diagnostics list);
  - every existing `depth-*.test.ts` stays green.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/depth-shapes-epochs.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; append D90, then `scripts/pc exec prettier --write DECISIONS.md`.
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/depth-epochs.test.ts packages/core/test/depth-zbuffer.test.ts packages/core/test/depth-copies.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/depth/epochs.ts packages/core/src/render/assembly/world.ts packages/core/test/depth-shapes-epochs.test.ts DECISIONS.md` then `git commit -s -m "feat(core): certified ray-cast order for overlapping non-box leaves (D90)"`

### Task 3: The z-buffer proof for true shapes and real renders

**Files:**

- Modify: `packages/core/test/depth-zbuffer.ts` (`Scene.zcyl` :34 becomes sugar for `shapes`)
- Create: `packages/core/test/figure-proof.ts`
- Test: `packages/core/test/depth-zbuffer-shapes.test.ts` (create)

**Interfaces:**

- Produces:
  - `type RefShape` (test-side mirror of `DepthShape`) and `Scene.shapes?: Readonly<Record<string, RefShape>>`; `zbufferIds` ray-casts them with **its own** intersection code — it must not import `src/depth/shapes.ts`, or the proof is circular
  - `proveAssembly(spec: unknown, o?: { times?: readonly number[]; theme?: string }): Promise<readonly Comparison[]>` — renders through core `render` with the CLI's deps, takes the assembly layer of the frame at each time (`frameAt` overrides), recolours every item wrapper's content to its id colour with strokes off, rasterizes with `crispEdges`, and compares with the per-pixel ray cast of the render's depth items. Default times: 0 and the end of each step.

- [ ] **Step 1: Write failing tests:** a static scene of a box, a `cyl` on x and a `cyl` on y in the dense arrangement of Task 2 → `mismatches === 0`; the control that ray-casts the cylinders as boxes reports mismatches > 0; `proveAssembly` on `examples/brick-rover.cosmo.json` (an existing assembly) → 0 mismatches at every default time; every existing case in `depth-zbuffer.test.ts` stays green with `zcyl` rewritten through `shapes`.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/depth-zbuffer-shapes.test.ts packages/core/test/depth-zbuffer.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/test/depth-zbuffer.ts packages/core/test/figure-proof.ts packages/core/test/depth-zbuffer-shapes.test.ts` then `git commit -s -m "test(core): z-buffer proof for true shapes and rendered assemblies"`

### Task 4: `<use>` sharing of identical assembly leaves

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts` (`PartGeometry` :165)
- Modify: `packages/core/src/render/assembly/dom.ts` (`partGroup` :338), `packages/core/src/render/assembly/index.ts`
- Test: `packages/core/test/assembly-shared.test.ts` (create)

**Interfaces:**

- Consumes: `claimShared` (`render/model.ts:119`), `IdScheme.shared(key, hash)`, `ModelInputs.inlineShared`.
- Produces: `PartGeometry.shareKey?: string`. A leaf with `shareKey` draws `<use href="#<shared id>" x y>` inside its own wrappers; the def holds its faces drawn relative to the leaf's projected origin, **without ids** (the hash covers the serialized content, so a different geometry under the same key gets its own def). Drawn inline instead: `inlineShared`, any primitive with tone `led` or a `led`/`led-on`/`led-off` feature, any image, state ≠ `normal` (CSS state selectors do not cross `<use>`), and any clipped item.

- [ ] **Step 1: Write failing tests:** `shared leaves draw once`: eight translated leaves with `shareKey: "t.gpu"` → one def, eight `<use>`; the same key with a taller box → two defs; a leaf with an LED feature and a leaf with state `down` draw inline; `PNG is identical with and without shared defs` (`inlineShared: true` vs false, `decodePng` pixel compare); determinism (two renders, same bytes).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/assembly-shared.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/assembly-render.test.ts packages/core/test/hardware-shared.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/core/src/render/assembly/dom.ts packages/core/src/render/assembly/index.ts packages/core/test/assembly-shared.test.ts` then `git commit -s -m "feat(core): identical assembly leaves share one <use> definition"`

### Task 5: Craft audit for assembly leaves

**Files:**

- Create: `packages/core/src/geometry/audit.ts`
- Modify: `packages/core/src/geometry/craft.ts` (`CraftIssue.rule` :14 union; export the loose-line check as `featureLineIssues`), `packages/core/src/internal.ts`
- Test: `packages/core/test/assembly-audit.test.ts` (create)

**Interfaces:**

- Consumes: `WorldLeaf`, `worldLeaves` (`render/assembly/world.ts`), `insideShape`, `leafShape` (Task 1), `BARE_FACE_MAX_TILES2`.
- Produces:
  - `CraftIssue.rule` adds `"support" | "clearance" | "line-end"` (`bare-face` is reused)
  - `interface AuditOptions { floorZ: number; bareFaceMax: number; touch?: number; exempt?: ReadonlySet<string> }` (`touch` default 1e-6 world units; `exempt`: leaf paths a pose has moved, skipped by `support`)
  - `auditLeaves(leaves: readonly WorldLeaf[], o: AuditOptions): CraftIssue[]`, sorted by (part, rule, detail); exported from `@platformcosmo/core/internal`

Rules: **support** — every leaf is connected, through boxes that touch or overlap within `touch`, to a leaf whose box bottom is at `floorZ`. **clearance** — a pair whose boxes share volume beyond `touch` is an issue when both fill their boxes, else when a deterministic 4×4×4 grid in the shared volume has a point `insideShape` of both. **line-end** — `featureLineIssues` on every primitive's features (Tasks 12 and 14 add their own lines). **bare-face** — a visible face of a material primitive with no feature whose area, minus the footprints of leaves standing on it, exceeds `bareFaceMax` tiles².

- [ ] **Step 1: Write failing tests:** a board on a floor → `[]`; a floating screw → one `support`; a DIMM sunk 1 mm into its socket box → one `clearance`; the DIMM between two rails with a gap → `[]`; a shaft through a ring's bore → `[]` (the bore clears it); a seam feature ending mid-face → one `line-end`; a large empty top face → `bare-face`, the same face carrying boards over most of it → `[]`; a lifted fan module in `exempt` → no `support`.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/assembly-audit.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/hardware-craft.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/geometry/audit.ts packages/core/src/geometry/craft.ts packages/core/src/internal.ts packages/core/test/assembly-audit.test.ts` then `git commit -s -m "feat(core): craft audit for assembly leaves (support, clearance, line ends, bare faces)"`

### Task 6: The figure budget class

**Files:**

- Modify: `packages/core/src/render/budget.ts`, `packages/core/src/contracts/scene.ts` (`SceneGraph` :227), `packages/core/src/render/model.ts` (`overBudget` :366, `guardBudget` :381), `packages/core/src/render/index.ts` (`budget/elements` :428), `packages/core/src/internal.ts`
- Modify: `packages/cli/test/budgets.test.ts` (read limits from `BUDGETS`)
- Test: `packages/core/test/budget-class.test.ts` (create)

**Interfaces:**

- Produces:
  - `type BudgetClass = "diagram" | "dc" | "figure"`
  - `const BUDGETS: Readonly<Record<BudgetClass, { readonly elements: number; readonly bytes: number }>>` = diagram `{ 5000, 150 × 1024 }`, dc `{ 5000, 300 × 1024 }`, figure `{ 8000, 1024 × 1024 }`; `ELEMENT_BUDGET` stays exported as `BUDGETS.diagram.elements`
  - `SceneGraph.budget?: "figure"` (absent: diagram or dc)
  - `budgetOf(scene: Pick<SceneGraph, "budget" | "objects">): BudgetClass` (`figure` when set, `dc` when any object has `source: "dc"`, else `diagram`)
  - `fastAcceptLimit`, `overBudget`, `stepDownOrder` messages and `budget/elements` use `budgetOf(scene).elements`; messages print that number

- [ ] **Step 1: Write failing tests:** the existing `hardware-guard.test.ts` stub (12 `open` nodes, 500 elements each) with `budget: "figure"` → no reduction, no `budget/detail`; without → today's reductions; `budget/elements` for a 6,000-element scene appears for `diagram`, not for `figure`, and its message says `budget 8000` when it fires for a 9,000-element figure; `budgets.test.ts` imports `BUDGETS` from `@platformcosmo/core/internal` and its assertions are unchanged.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/budget-class.test.ts packages/core/test/hardware-guard.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/cli/test/budgets.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/render/budget.ts packages/core/src/contracts/scene.ts packages/core/src/render/model.ts packages/core/src/render/index.ts packages/core/src/internal.ts packages/cli/test/budgets.test.ts packages/core/test/budget-class.test.ts` then `git commit -s -m "feat(core): figure budget class read from render/budget.ts"`

### Task 7: Guard carries — variants, cost, measured mode, fast accept

PR4 Q01, Q02, Q07 and the T19 fast-accept minor.

**Files:**

- Modify: `packages/core/src/render/model.ts` (`registry` / `inputsOf` :234–:244, `guardBudget`, `settle`), `packages/core/src/render/index.ts` (`withVariant` :198, `measure` :359), `packages/core/src/render/budget.ts` (`fastAcceptLimit`)
- Test: `packages/core/test/hardware-guard.test.ts` (extend), `packages/cli/test/budgets.test.ts` (extend)

**Interfaces:**

- Produces:
  - `lodsOf(model: RenderModel): ReadonlyMap<string, DetailLod> | undefined` (the levels the main build settled on)
  - **Q01:** `withVariant(model, v)` for a variant that is not `-sNN` builds with `lodOverrides: lodsOf(model)` and skips settle and guard; `-sNN` keeps its own `lodStep` and guard
  - **Q02:** each guard round lowers the shortest prefix of `stepDownOrder` whose estimated savings cover the overflow (saving = elements of the object's parts at its level minus at the next lower, counted on built parts), then measures once; it repeats only while still over
  - **Q07:** `measure` emits in the mode of the output `render()` counts for `budget/elements`: the loop when `animated` is requested, else the mode of the first exported SVG
  - **T19:** `fastAcceptLimit(scene)` also subtracts `PER_STEP_ALLOWANCE × scene.timeline.length`; the builder sets the constant from the largest per-step overhead measured on the gallery

- [ ] **Step 1: Write failing tests:** `withVariant(model, "-st")` calls `measure` 0 times and `hardware.build` only for levels already built (stub counters) and its levels equal `lodsOf(model)`; `-s02` still guards; with the 12-node stub the guard calls `measure` at most 3 times and ends at the same levels as the one-at-a-time expectation already in the suite; a `--static`-only render's measured count equals `countElements` of the static output; `fast accept is sound on the gallery`: for every gallery spec, `countLayerElements ≤ fastAcceptLimit` implies the emitted count ≤ its class budget.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/hardware-guard.test.ts packages/cli/test/budgets.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/render/model.ts packages/core/src/render/index.ts packages/core/src/render/budget.ts packages/core/test/hardware-guard.test.ts packages/cli/test/budgets.test.ts` then `git commit -s -m "perf(core): guard reuses settled levels in variants and lowers in batches"`

### Task 8: LOD view on the object and one build per level

PR4 Q08, T18 M5 and T17.

**Files:**

- Modify: `packages/core/src/contracts/hardware.ts` (`SceneHardware`), `packages/core/src/scene/index.ts` (:293), `packages/dc-pack/src/scene.ts` (:229), `packages/core/src/render/model.ts` (`withResolvedLods` :309), `packages/core/src/render/index.ts` (spec pass-through :370–:378)
- Test: `packages/core/test/hardware-lod.test.ts`, `packages/cli/test/hardware-dc-render.test.ts` (extend)

**Interfaces:**

- Produces:
  - `SceneHardware.view: ViewKind` — `"arch"` for nodes, `dcViewKind(spec)` for DC objects, set where the scene creates the marker; `withResolvedLods` reads `hw.view` (no spec fallback; **Q08**), so `render()` stops passing `spec` for DC hardware alone (**M5**)
  - **T17:** a per-render build cache, keyed `type|box|turned|lod|state` and seeded with the scene-built parts, shared by settle passes, guard rounds and non-step variants; no (object, level) is built twice in one render

- [ ] **Step 1: Write failing tests:** a DC scene built into a model **without** `spec` resolves the same levels as with it (dc-hall: `rack-a1/gpu` near at step 3); every node marker has `view: "arch"`, every dc-hall slot `view: "hall"`; with a counting stub, a render of `gpu-inference-cluster` calls `build` once per distinct (object, level).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/hardware-lod.test.ts packages/cli/test/hardware-dc-render.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/cli/test/hardware-arch.test.ts packages/cli/test/budgets.test.ts` — Expected: PASS (gallery bytes match).
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/hardware.ts packages/core/src/scene/index.ts packages/dc-pack/src/scene.ts packages/core/src/render/model.ts packages/core/src/render/index.ts packages/core/test/hardware-lod.test.ts packages/cli/test/hardware-dc-render.test.ts` then `git commit -s -m "fix(core): hardware objects carry their LOD view; each level is built once"`

### Task 9: Assembly-mode devices visible to the guard; DC element estimate

PR4 Q03 and T18 M3.

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts` (`SceneAssembly` :505), `packages/dc-pack/src/assembly.ts` (`buildRackAssembly` :743), `packages/core/src/render/model.ts` (`guardBudget`), `packages/dc-pack/src/scene.ts` (`estimateDcElements` :1205)
- Test: `packages/core/test/hardware-guard.test.ts`, `packages/dc-pack/test/hardware-dc.test.ts` (extend; replace the `> 500` bound at :188)

**Interfaces:**

- Produces:
  - `SceneAssembly.hardware?: readonly { readonly path: string; readonly type: string; readonly lod: DetailLod }[]` — slot devices drawn from a hardware model in an assembly-mode rack (`registry` `withModel`), set by dc-pack; absent for spec assemblies (not emitted, so bytes stay)
  - The guard counts those leaves as a fixed cost it cannot lower: when lowering every lowerable object cannot reach the budget, it lowers nothing and adds one `budget/detail` warning, `params.fixed` listing those paths; real lowering of assembly-mode devices arrives with D's device close-ups
  - `estimateDcElements` bounds the rendered dc-hall object-layer count from above and stays within 2× of it

- [ ] **Step 1: Write failing tests:** hall-to-heatsink's targeted rack assembly lists `r2/srv` (and every modelled slot) in `hardware`; a stub over budget only through fixed assembly devices → no override, one warning naming them; dc-hall's estimate ≥ the counted object layer and ≤ 2× it.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/hardware-guard.test.ts packages/dc-pack/test/hardware-dc.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/dc-pack/test/assembly.test.ts packages/cli/test/budgets.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/dc-pack/src/assembly.ts packages/core/src/render/model.ts packages/dc-pack/src/scene.ts packages/core/test/hardware-guard.test.ts packages/dc-pack/test/hardware-dc.test.ts` then `git commit -s -m "fix(core): the guard accounts for assembly-mode hardware it cannot lower"`

### Task 10: Turn and GPU-model minors

T15b (rounding, top `slots` on odd turns), T16 M2 (fan guard inset under scaling), T16 M3 (GPU layout assumes D=820).

**Files:**

- Modify: `packages/core/src/render/assembly/world.ts` (`turnFeatures` :67), `packages/dc-pack/src/models/gpu.ts` (`open` :249), `packages/dc-pack/src/models/kit.ts` (`shape` :244, scale passed to `fill`)
- Test: `packages/core/test/hardware-assembly-turn.test.ts`, `packages/dc-pack/test/models-gpu.test.ts` (extend)

**Interfaces:**

- Produces: `turnFeatures` rounds every output rect value with `round2` (`geometry/num.ts:8`) and swaps `cols`/`rows` of a top-face `slots` feature on odd turns; `ModelKit.shape`'s `fill` callback sees the shape's scale (`k.scale: Vec3`) and the fan guard inset uses it; the open GPU layout places rows, switch chips, DIMM banks and risers relative to `D` (the values at D = 820 are today's).

- [ ] **Step 1: Write failing tests:** a top `slots { cols: 14, rows: 3 }` turned 90° gives `{ cols: 3, rows: 14 }`, 180° keeps them; no output number has more than two decimals; the open GPU model at D = 820 deep-equals the existing snapshot; at a synthetic envelope D = 760 and 900, top-level parts are disjoint and inside the box; a fan shape built at 1.25× scale keeps its guard inside the frame (no overlap in `expectDisjoint`).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/hardware-assembly-turn.test.ts packages/dc-pack/test/models-gpu.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Then `scripts/pc run check:gallery`; if it shows any change, stop and report (PR A keeps the gallery byte-identical).
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/render/assembly/world.ts packages/dc-pack/src/models/gpu.ts packages/dc-pack/src/models/kit.ts packages/core/test/hardware-assembly-turn.test.ts packages/dc-pack/test/models-gpu.test.ts` then `git commit -s -m "fix: turned top slots, rounded turned features, GPU layout from the envelope depth"`

### PR A gate

- [ ] `scripts/pc run bundle:plugin` and commit `plugin/bin/pcosmo.mjs` if it changed (`chore(plugin): rebundle`); `scripts/pc run ci`, `scripts/pc run check:gallery`, `scripts/pc run visual` — Expected: PASS. `git diff --stat main -- examples/gallery tests/visual/golden` is empty: no gallery file or golden changes in PR A.

---

# PR B — Turned parts, tubes, fans, spin and pulse

Branch `feat/device-figures-b` from main after PR A. Ends green with the three engine-internal kinds, each proven by the z-buffer in four quarter turns, and CSS motion, with a byte-identical gallery.

### Task 11: Leaf pieces: one leaf, several depth items

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts` (`PartGeometry`; `AssemblyDrawItem` key doc), `packages/core/src/geometry/parts.ts` (`partGeometry` :668 validation), `packages/core/src/render/assembly/world.ts` (`depthItems`), `packages/core/src/render/assembly/dom.ts` (draw a piece's primitives in its item)
- Test: `packages/core/test/assembly-pieces.test.ts` (create)

**Interfaces:**

- Produces: `PartGeometry.pieces?: readonly { readonly id: string; readonly primitives: readonly string[] }[]` — a partition of the leaf's primitives; each piece is one depth item `path__<id>` (`id` matches `^p[0-9]+$`), with `box` = union of its primitive boxes and `shape = leafShape(its primitives)`; moves, focus, labels and state stay on the leaf path. `pieces` and `split` together, or a primitive in no or two pieces, throw `RangeError` in `partGeometry`.

- [ ] **Step 1: Write failing tests:** one leaf with two plates far apart as pieces `p0`, `p1` and a separate box between them on screen → order `p0 < box < p1`; z-buffer clean (`depth-zbuffer.ts` with the pieces as items); a leaf moved by a program moves both pieces; the invalid partitions throw; an assembly without pieces renders byte-identically to main.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/assembly-pieces.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/assembly-render.test.ts packages/core/test/depth-zbuffer.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/core/src/geometry/parts.ts packages/core/src/render/assembly/world.ts packages/core/src/render/assembly/dom.ts packages/core/test/assembly-pieces.test.ts` then `git commit -s -m "feat(core): a leaf may be drawn as several depth items (pieces)"`

### Task 12: `turned` parts

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts` (`PartPrimitiveKind` :97, `PartPrimitive`), `packages/core/src/geometry/parts.ts` (`partPrimitiveFaces` :461 and every exhaustive switch over the kind), `packages/core/src/depth/shapes.ts`, `packages/core/src/render/assembly/world.ts` (turns), `packages/core/src/geometry/audit.ts` (rib line ends), `packages/core/src/internal.ts`
- Test: `packages/core/test/part-turned.test.ts` (create)

**Interfaces:**

- Consumes: `circOf`, `lateralBands` (`geometry/parts.ts:224`, `:314`), `facingTone` (`geometry/faces.ts:15`), pieces (Task 11).
- Produces:
  - `PartPrimitiveKind` adds `"turned"`; `PartPrimitive.profile?: readonly (readonly [t: number, r: number])[]` (local units; `t` along `axis` from the box's min face, `r` radius) and `PartPrimitive.ribs?: { readonly count: number; readonly from: number; readonly to: number }`
  - `turnedPrimitives(id: string, axis: Axis, at: Vec3, profile: readonly (readonly [number, number])[], o: { tone: PartTone; material?: HardwareMaterial; ribs?: PartPrimitive["ribs"] }): { primitives: PartPrimitive[]; pieces: NonNullable<PartGeometry["pieces"]> }` — one `turned` primitive (a two-point profile, one frustum band) and one piece per profile segment; exported from `@platformcosmo/core/internal`
  - `DepthShape` adds `{ kind: "frustum"; axis: Axis; base: Vec3; t0: number; t1: number; r0: number; r1: number }` (with `hitDepth` and `insideShape`)

Drawing: each band fills its lateral surface with the `facingTone` of its most visible meridian, strokes only its two silhouette generators; a cap (disc or annulus) is drawn and outlined where the radius steps and faces the viewer; equal radii across a joint draw no seam. Ribs are lines on the band, their opacity fading toward the silhouette, each ending on the band's edge rings.

- [ ] **Step 1: Write failing tests:** the thumbscrew profile `[[0,3.2],[1.2,3.2],[1.2,1.8],[2.4,1.8],[2.4,2.7],[5.6,2.7],[6.2,2.2]]` along `y` gives 6 band primitives and 6 pieces; a straight cylinder as a 3-band turned part draws no stroke across its joints; a band's tone equals `facingTone` of its sampled normal; ribs `{ count: 24, from: 2.4, to: 5.6 }` end on edge rings (`auditLeaves` `line-end` = `[]`); **Review Focus 2** `quarter turns`: the thumbscrew beside a box at 0/90/180/270 → z-buffer 0 mismatches and the axis turns with the frame; a capacitor (axis z) standing on a board audits to `[]`.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/part-turned.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/core/src/geometry/parts.ts packages/core/src/depth/shapes.ts packages/core/src/render/assembly/world.ts packages/core/src/geometry/audit.ts packages/core/src/internal.ts packages/core/test/part-turned.test.ts` then `git commit -s -m "feat(core): turned parts drawn as depth-sorted bands"`

### Task 13: `tube` parts (cables and pipes)

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts`, `packages/core/src/geometry/parts.ts`, `packages/core/src/depth/shapes.ts`, `packages/core/src/render/assembly/world.ts`, `packages/core/src/internal.ts`
- Create: `packages/core/src/geometry/tube.ts`
- Test: `packages/core/test/part-tube.test.ts` (create)

**Interfaces:**

- Produces:
  - `PartPrimitiveKind` adds `"tube"`; `PartPrimitive.route?: readonly Vec3[]` (one chunk's centreline, local) and `PartPrimitive.radius?: number`
  - `tubePrimitives(id: string, route: readonly Vec3[], o: { radius: number; fillet: number; maxChunk: number; gaps?: readonly (readonly [number, number])[]; tone: PartTone }): { primitives: PartPrimitive[]; pieces: NonNullable<PartGeometry["pieces"]>; length: number }` — `route` is orthogonal (consecutive points differ on one axis), bends are filleted with radius `fillet` (sampled arcs), the result is cut at bends and every `maxChunk` of length, `gaps` are arc-length ranges left out (under collars and connector shells); throws `RangeError` for a non-orthogonal route or a fillet longer than half an adjacent segment
  - `DepthShape` adds `{ kind: "capsules"; points: readonly Vec3[]; r: number }` (union of capsules along the chunk; exact for the drawn swept circle)

Drawing per chunk: the outline of the projected swept circle, a shine band offset toward `LIGHT` and a shade band opposite, end caps where a chunk ends at a gap or a route end.

- [ ] **Step 1: Write failing tests:** route `[[0,0,0],[10,0,0],[10,10,0],[10,10,5]]`, radius 1, fillet 2, maxChunk 6 → `length` equals `25 − 2·(2·2 − π)` within 1e-9, chunk count pinned, no chunk inside a gap `[0, 1.8]`; a diagonal route throws; a cable passing over a box and under a raised bar → z-buffer 0 mismatches and `auditLeaves` `[]` with a collar ring whose bore clears the tube; **Review Focus 2** `quarter turns` of the same scene at 0/90/180/270 → 0 mismatches.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/part-tube.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/core/src/geometry/parts.ts packages/core/src/geometry/tube.ts packages/core/src/depth/shapes.ts packages/core/src/render/assembly/world.ts packages/core/src/internal.ts packages/core/test/part-tube.test.ts` then `git commit -s -m "feat(core): tube parts routed with fillets, chunked for depth"`

### Task 14: `fan` parts

**Files:**

- Modify: `packages/core/src/contracts/assembly.ts`, `packages/core/src/geometry/parts.ts`, `packages/core/src/render/assembly/dom.ts`, `packages/core/src/render/assembly/world.ts`, `packages/core/src/internal.ts`
- Create: `packages/core/src/geometry/fan.ts`
- Test: `packages/core/test/part-fan.test.ts` (create)

**Interfaces:**

- Consumes: `turnedPrimitives` (hub), `faceFrame` (`geometry/faces.ts:34`).
- Produces:
  - `PartPrimitiveKind` adds `"fan"`; `PartPrimitive.fan?: { readonly facing: "+" | "-"; readonly blades: number; readonly rings: number; readonly spokes: number }` — the frame is the primitive's box, its intake face the `facing` side of `axis`
  - `fanPrimitives(id: string, box: Box3, axis: Axis, o: { facing: "+" | "-"; blades?: number; rings?: number; spokes?: number; material?: HardwareMaterial }): PartPrimitive[]` — the `fan` frame plus its `turned` hub (defaults 7 blades, 3 rings, 4 spokes)
  - In the DOM, blades are drawn centred at (0, 0) in their own 2D frame inside `<g transform="matrix(<face affine>)">`, with an inner `<g>` that Task 15 animates; the bore is a dark disc set back by 3% of the frame depth; guard rings and spokes are closed outlines on the face plane, spokes ending on rings

- [ ] **Step 1: Write failing tests:** a fan facing `+y` draws one bore, 7 blade paths, the hub bands, 3 rings and 4 spokes; the matrix maps blade-frame `(r, 0)` onto the projected bore circle (within 0.01 px); a fan whose intake faces away (`facing: "-"` on `y`) draws no blades; spokes end on rings (`line-end` `[]`); **Review Focus 2** `quarter turns` at 0/90/180/270 → blades on the turned face and z-buffer 0 mismatches against a neighbouring box.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/part-fan.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/assembly.ts packages/core/src/geometry/parts.ts packages/core/src/geometry/fan.ts packages/core/src/render/assembly/dom.ts packages/core/src/render/assembly/world.ts packages/core/src/internal.ts packages/core/test/part-fan.test.ts` then `git commit -s -m "feat(core): fan parts with a bored frame, hub, blades and guard"`

### Task 15: Spin and pulse

**Files:**

- Create: `packages/core/src/anim/motion.ts`
- Modify: `packages/core/src/anim/index.ts`, `packages/core/src/contracts/assembly.ts` (`AssemblyFrameState`, `PartPrimitive.pulse`), `packages/core/src/render/assembly/index.ts` (`frameAt`), `packages/core/src/render/assembly/dom.ts`, `packages/core/src/emit/index.ts` (reduced-motion rule, :485)
- Test: `packages/core/test/anim/motion.test.ts` (create)

**Interfaces:**

- Produces:
  - `const FAN_PERIOD = 1.6`, `const PULSE_PERIOD = 2.4` (seconds); `spinPeriod(loop: number): number` = `loop > 0 ? loop / max(1, round(loop / FAN_PERIOD)) : FAN_PERIOD` (exports loop seamlessly); fan phase = `period × frac(i × 0.618034)` with `i` the fan's index in sorted leaf-path order
  - `PartPrimitive.pulse?: true` on `led`-tone primitives (a `led` feature takes `pulse` too); only parts that set it pulse, so diagrams do not change
  - CSS, emitted only when a fan or pulse is drawn: `@keyframes pc-spin{to{transform:rotate(360deg)}}`, `@keyframes pc-pulse{50%{opacity:.45}}`, per-group `animation-delay` from the phase, and `@media (prefers-reduced-motion:reduce){.pc-spin,.pc-pulse{animation:none}}`
  - `AssemblyFrameState.spin?: Readonly<Record<string, number>>` (blade group id → degrees `360 × frac((t + phase) / period)`) and `pulse?: Readonly<Record<string, number>>` (id → opacity); frame, PNG, GIF and MP4 export write them as `transform="rotate(θ)"` and `opacity` attributes
  - A shared fan leaf keeps its blade group inline (`<g id class="pc-spin"><use href="#blades-def"/></g>`) so `frameAt` can address it

- [ ] **Step 1: Write failing tests:** a scene with no fan and no pulse emits no `pc-spin`/`pc-pulse` CSS (byte pin against main); two fans get different delays, stable across renders; `spinPeriod(8) === 1.6`, `spinPeriod(7) === 1.75`, `spinPeriod(0) === 1.6`; `frameAt(0.4).spin[id]` equals `360 × frac((0.4 + phase) / period)`; **Review Focus 3**: PNG of the same scene twice is identical, GIF frames at `t = 0` and `t = period / 4` differ only inside the blade and LED rects, the reduced-motion rule is present.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/anim/motion.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/anim` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/anim/motion.ts packages/core/src/anim/index.ts packages/core/src/contracts/assembly.ts packages/core/src/render/assembly/index.ts packages/core/src/render/assembly/dom.ts packages/core/src/emit/index.ts packages/core/test/anim/motion.test.ts` then `git commit -s -m "feat(core): deterministic fan spin and LED pulse with reduced-motion stills"`

### PR B gate

- [ ] `scripts/pc run bundle:plugin` and commit if changed; `scripts/pc run ci`, `scripts/pc run check:gallery`, `scripts/pc run visual` — Expected: PASS. `git diff --stat main -- examples/gallery tests/visual/golden` is empty.

---

# PR C — Device spec, figure card, GPU node figure

Branch `feat/device-figures-c` from main after PR B. **The owner's judgment blocks the merge** (Task 26). Ends green with the standalone GPU node figure, schema 1.4.0, and one new example; no other gallery file or golden moves.

Order: reference first (Task 16), schema (17–18), figure target and scene (19–20), card, look and guard (21–23), the model (24–25; 25 also adds the example), owner checkpoint (26).

### Task 16: GPU node anatomy reference, ink version, 4× crops

Nothing in this task is committed; everything lives under the git-ignored `.superpowers/sdd/anatomy-ref/gpu-node/`.

**Files (git-ignored):**

- Modify: `.superpowers/sdd/anatomy-ref/gpu-node/build.mjs` (an `--theme ink` and a `--camera pc` switch), `rasterize.mjs` (an `ink` token block)
- Create: `.superpowers/sdd/anatomy-ref/gpu-node/out/gpu-node-ink.svg`, `out/gpu-node-{dark,ink}.png`, `out/gpu-node-pc-{dark,ink}.png`, `out/crop4-{dark,ink}-{front,gpu-dimm,fans-gpus,rear-psu-cables}.png`, `out/crops.json`, `out/NOTES.md`

- [ ] **Step 1: Check the build still runs.** `scripts/pc exec node .superpowers/sdd/anatomy-ref/gpu-node/build.mjs --audit` — Expected: one `items … solids … cables 5 · elements … · bytes …` line and the audit passing. If the kit has moved on, refresh `kit/` from the anatomy skill source named in the recon file and re-run.
- [ ] **Step 2: Add the ink version.** A third token block maps anatomy's card, face, top, shade-0..3, hi/mid/lo/faint, lit and dot tokens to the `ink` theme's hardware tones (`packages/themes/src/themes.ts`, theme `ink`, :497). Render `gpu-node-ink.svg` and its PNG at 2×.
- [ ] **Step 3: Add the matched camera.** `--camera pc` renders at azimuth 45°, elevation 30° (our 2:1 projection; anatomy's z then reads about 1.22× taller than ours — say so in `NOTES.md`). Keep the original az 40° / el 36° renders unchanged.
- [ ] **Step 4: Crops.** Four 4× crops per theme framing the same parts as the existing `crop4-*` files; write each crop rect into `out/crops.json` so Task 26 frames ours the same way. Record items, solids, cables, elements, bytes and per-part counts in `NOTES.md`.
- [ ] **Step 5: Verify.** Open every PNG by eye: dark and ink read as the same machine, crops show the front, a GPU with DIMMs, the fan wall with the back GPU row, and the rear PSUs with cables. No commit.

### Task 17: Schema 1.4.0: `device` and the close-up shape

**Files:**

- Modify: `schema/v1.json` (`x-revision` :2057 → `1.4.0`; `$defs/device` titled `SpecDevice`; `$defs/devicePose` titled `SpecDevicePose`; `$defs/deviceCloseup` titled `SpecDeviceCloseup`; root `properties.device`; root `anyOf` gains `{ "required": ["device"] }`; root `dependentSchemas.device` = `not anyOf` required `nodes`/`racks`/`assemblies`/`figures`; `rackSlot.closeup` and `part.closeup` become `oneOf [{ $ref id }, { $ref deviceCloseup }]`)
- Regenerate: `packages/core/src/schema/types.gen.ts`
- Modify: every reader of `closeup` that assumes a string (`packages/core/src/scene/assembly/closeup.ts`, `plan-scene.ts`, `packages/dc-pack/src/assembly.ts` `slotHosts`; find the rest with `scripts/pc run typecheck`)
- Modify: `packages/core/src/schema/` semantic checks
- Test: `packages/core/test/schema.test.ts` (extend), `packages/core/test/device-schema.test.ts` (create)

**Interfaces:**

- Produces:
  - `SpecDevice { type: SpecDcSlotType; pose?: SpecDevicePose; title?: SpecText; readout?: boolean; bench?: boolean }` (defaults `open`, `true`, `true`), `SpecDevicePose = "closed" | "open" | "exploded"`, `SpecDeviceCloseup { device: SpecDcSlotType; pose?: SpecDevicePose }`
  - Semantic error `spec/device-exclusive` at `/device` naming the keys present (`nodes`, `racks`, `assemblies`, `figures`); the schema branch alone gives an unreadable `not` error
  - Until D renders them, an object close-up is the error `closeup/device-pending` ("Device close-ups are drawn from a later revision; use an assembly, figure or storyboard id.") at its pointer; string close-ups are unchanged

- [ ] **Step 1: Write failing tests:** `{ meta, device: { type: "gpu-node" } }` validates; `pose: "half"` fails with an enum error at `/device/pose`; `device` + `nodes` fails with exactly one `spec/device-exclusive` naming `nodes`; a slot `closeup: { device: "gpu-node" }` validates and gives `closeup/device-pending`; `closeup: "srv-2u"` keeps today's diagnostics; `SCHEMA_REVISION === "1.4.0"`.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/schema.test.ts packages/core/test/device-schema.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; `scripts/pc gen:types`; fix every narrowing site the typecheck reports (`typeof c === "string"`; an object close-up hosts nothing yet).
- [ ] **Step 4: Run.** Same, plus `scripts/pc run typecheck` and `scripts/pc exec vitest run packages/cli/test/closeup-cli.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add schema/v1.json packages/core/src/schema/types.gen.ts` plus every modified reader and the two tests, by name; `git commit -s -m "feat(schema): device specs and the device close-up shape (1.4.0)"`

### Task 18: Schema 1.4.0: `switch`, `storage`, `detailLevel` (old Tasks 25–26)

**Files:**

- Modify: `schema/v1.json` (`nodeType` append `"switch"`, `"storage"`; `$defs/detailLevel` titled `SpecDetailLevel` `{ "enum": ["auto", "far", "near", "open"], "default": "auto" }`; `node.properties.detailLevel`, `canvas.properties.detailLevel`)
- Regenerate: `packages/core/src/schema/types.gen.ts`, `packages/icons-base/src/pack.gen.ts`
- Modify: `packages/core/src/scene/categories.ts` (`switch: { category: "network", primitive: "cube" }`, `storage: { category: "data", primitive: "cube" }`), `packages/icons-base/icons.json`, `packages/icons-base/test/index.test.ts` (:34 and :41, 41 → 43)
- Create: `packages/icons-base/svg/switch.svg`, `packages/icons-base/svg/storage.svg` (original 24 × 24 monochrome glyphs)
- Modify: `packages/core/src/scene/index.ts` (:293 `level`), `packages/dc-pack/src/scene.ts` (:229 `level`)
- Test: `packages/core/test/schema.test.ts`, `packages/core/test/hardware-lod.test.ts`, `packages/cli/test/hardware-arch.test.ts` (extend)

**Interfaces:**

- Produces: `SpecDetailLevel`, `SpecNode.detailLevel?`, `canvas.detailLevel?`, `SpecNodeType` with `switch | storage`, default icons `cosmo:switch`, `cosmo:storage`; `hardware.level = node.detailLevel ?? canvas.detailLevel ?? "auto"` for nodes (a node's explicit `auto` beats the canvas), the canvas level for DC objects. `switch`/`storage` nodes stay icon cubes until their models have a `near` level (D89).

- [ ] **Step 1: Write failing tests:** a spec with `switch` and `storage` nodes, node `detailLevel: "open"` and canvas `detailLevel: "far"` validates; `detailLevel: "high"` fails at `/nodes/0/detailLevel`; icons-base expects 43 types, each with a resolvable default and a glyph ≤ 8 KB; a `gpu` node with `detailLevel: "open"` renders 8 `<use>` of `gpu-node.open.gpu-module`; `canvas.detailLevel: "far"` draws every hardware node far with its plate, and a node with `detailLevel: "auto"` under it is near; dc-hall with `canvas.detailLevel: "near"` resolves every slot near.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/schema.test.ts packages/icons-base/test packages/core/test/hardware-lod.test.ts packages/cli/test/hardware-arch.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; `scripts/pc gen:types`; `scripts/pc exec node packages/icons-base/scripts/gen-pack.mjs packages/icons-base`.
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add schema/v1.json packages/core/src/schema/types.gen.ts packages/core/src/scene/categories.ts packages/icons-base/svg/switch.svg packages/icons-base/svg/storage.svg packages/icons-base/icons.json packages/icons-base/src/pack.gen.ts packages/icons-base/test/index.test.ts packages/core/src/scene/index.ts packages/dc-pack/src/scene.ts packages/core/test/schema.test.ts packages/core/test/hardware-lod.test.ts packages/cli/test/hardware-arch.test.ts` then `git commit -s -m "feat(schema): switch and storage node types and detailLevel (1.4.0)"`

### Task 19: The figure target: contract and `FigureKit`

**Files:**

- Modify: `packages/core/src/contracts/hardware.ts` (figure types, `HardwareModels.figure?`)
- Create: `packages/dc-pack/src/models/figure-kit.ts`
- Modify: `packages/dc-pack/src/models/index.ts` (`hardwareModels.figure`, `figureTypes`)
- Test: `packages/dc-pack/test/figure-kit.test.ts` (create)

**Interfaces:**

- Consumes: `turnedPrimitives`, `tubePrimitives`, `fanPrimitives`, `PartGeometry.pieces`/`shareKey` (PR A/B), `SpecProgram`.
- Produces (core, all `@experimental`):
  - `type DevicePose = "closed" | "open" | "exploded"`; `type FigureDetail = "full" | "simple"`
  - `interface ReadoutFact { readonly type: string; readonly label: string; readonly each?: { readonly value: number; readonly unit: string } }`
  - `interface DeviceFigure { readonly type: string; readonly title: string; readonly hint: string; readonly sizeMm: Vec3; readonly root: SceneAssemblyNode; readonly programs: readonly SpecProgram[]; readonly pose?: readonly ProgramLevel[]; readonly readout: readonly ReadoutFact[]; readonly poses: readonly DevicePose[] }` — `root` in local mm (x across, `0` = far wall; y front-to-back with the front at `+y`; z up), paths under the `id` asked for; `pose` is the exploded rest pose
  - `HardwareModels.figureTypes?: readonly string[]`; `HardwareModels.figure?(type: string, o: { id: string; pose: DevicePose; detail: FigureDetail }): DeviceFigure | undefined`
- Produces (dc-pack): `class FigureKit` — `constructor(o: { id: string; detail: FigureDetail })`; `box(id, at, size, o?: FigPart)`; `turned(id, axis, at, profile, o?: FigPart & { ribs? })`; `tube(id, route, o: FigPart & { radius: number; fillet: number; maxChunk?: number; gaps?: … })`; `fan(id, at, size, axis, o: FigPart & { facing: "+" | "-"; blades?: number })`; `group(id, fill: (k: FigureKit) => void, o?: { type?: string })`; `program(p: SpecProgram)`; `fact(f: ReadoutFact)`; `done(meta: { type: string; title: string; hint: string; sizeMm: Vec3; poses: readonly DevicePose[]; pose?: readonly ProgramLevel[] }): DeviceFigure`. `interface FigPart { type?: string; material?: HardwareMaterial; tone?: PartTone; bevelMm?: number; features?: readonly FigFeature[]; fins?: FinSpec; shareKey?: string; pulse?: true; tags?: readonly string[] }`; `FigFeature` is a `KitFeature` with `side` (mm rects as in `ModelKit`). Every method returns `this`; ids are path segments (`^[a-z0-9-]+$`); a duplicate path throws.
  - `interface FigureDef { type: string; poses: readonly DevicePose[]; build(k: FigureKit, pose: DevicePose): DeviceFigure }` (ends with `k.done(…)`), registered in `models/index.ts`; `FigureKit.detail` exposes the requested `FigureDetail`

- [ ] **Step 1: Write failing tests:** a two-part test figure (a board and a turned standoff on it) through `hardwareModels.figure("test-dev", …)` gives `root` with leaf paths `id/board`, `id/standoff`, the standoff's geometry has pieces; `detail: "simple"` reaches `build`; `figure("server-2u", …)` → `undefined` until its model exists; `figureTypes` lists only registered figures; a duplicate id throws; two builds deep-equal.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/dc-pack/test/figure-kit.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** (the test figure lives in the test file, registered through a test-only hook, not in `models/index.ts`).
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/hardware.ts packages/dc-pack/src/models/figure-kit.ts packages/dc-pack/src/models/index.ts packages/dc-pack/test/figure-kit.test.ts` then `git commit -s -m "feat(dc-pack): figure target and FigureKit"`

### Task 20: `device` specs build a figure scene

**Files:**

- Create: `packages/core/src/scene/assembly/device.ts`
- Modify: `packages/core/src/scene/index.ts`, `packages/core/src/scene/assembly/plan-scene.ts`, `packages/core/src/contracts/scene.ts` (`SceneGraph.device?`)
- Test: `packages/core/test/device-scene.test.ts` (create)

**Interfaces:**

- Consumes: `HardwareModels.figure`, `makeFrame` (`scene/assembly/frame.ts`), the scene's `AssemblyPrograms` planner (`registerSynthetic`, `attach`), `didYouMean`, `BUDGETS`.
- Produces:
  - `const FIGURE_TILES = 12` (the device's largest horizontal extent in tiles, so strokes keep diagram widths before the figure scale)
  - `buildDeviceAssembly(fig: DeviceFigure, o: { id: string; fitTiles: number; turn?: QuarterTurn }, planner: DcAssemblyPlanner): SceneAssembly` (D reuses it for close-up levels with `turn`)
  - `interface SceneDevice { readonly type: string; readonly pose: DevicePose; readonly title: string; readonly hint: string; readonly readout?: string; readonly bench: boolean; readonly assembly: string }`; `SceneGraph.device?: SceneDevice`; the scene sets `budget: "figure"` and `canvas.grid: false`
  - `readoutText(facts: readonly ReadoutFact[], root: SceneAssemblyNode): string` — `n` = count of nodes with that `type`; `"<n> <label>"`, or `"<n>×<value> <unit>"` with `each`; joined with `" · "`
  - The assembly id is `device.type`, so step focus reads `gpu-node/fans/module-2`; steps' `assembly[]` actions name it
  - Diagnostics: `device/unknown-type` (did-you-mean over `figureTypes`), `device/pose-unsupported`, and the existing focus and program diagnostics for bad targets

- [ ] **Step 1: Write failing tests** (with the Task 19 test figure): a `device` spec gives one assembly `test-dev`, `budget: "figure"`, `grid: false`, `device.title` from the model and overridden by `device.title`; `readoutText` of facts `[{type:"gpu",label:"GPU"},{type:"psu",label:"",each:{value:3,unit:"kW"}}]` over a tree with 8 `gpu` and 6 `psu` nodes is `"8 GPU · 6×3 kW"`; `readout: false` leaves `readout` undefined; `pose: "exploded"` sets `basePose` from the figure's `pose`; **Review Focus 5** `device step targets are checked`: `focus: "test-dev/bord"` and an explode of program `servce` give diagnostics with did-you-mean and pointers, no throw; `type: "gpu-nod"` gives `device/unknown-type` suggesting `gpu-node` (once registered; here the test type).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/device-scene.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/assembly-plan.test.ts packages/core/test/scene.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/scene/assembly/device.ts packages/core/src/scene/index.ts packages/core/src/scene/assembly/plan-scene.ts packages/core/src/contracts/scene.ts packages/core/test/device-scene.test.ts` then `git commit -s -m "feat(core): device specs build a figure assembly with a computed readout"`

### Task 21: Bench plate and figure card

**Files:**

- Modify: `packages/core/src/scene/assembly/device.ts` (bench leaves), `packages/core/src/render/model.ts` (overlay ~:1146–:1350: card, legend and caption under it; grid :1372)
- Test: `packages/core/test/figure-card.test.ts` (create)

**Interfaces:**

- Produces:
  - `benchNodes(rest: Box3, mmPerTile: number, id: string): SceneAssemblyNode[]` — leaves `<id>/bench/plate` (material `chassis`; Task 22 switches it to `board`), `<id>/bench/foot-1..4` (turned), `<id>/bench/ruler` with a `ticks` feature, minor 10 mm, `majorEvery` 5; the device rests on the plate (Task 5 `support` holds)
  - The card: a frame rect round the drawing; `Fig 1` top left, the title top right, the hint bottom left, the readout bottom right, all in the mono face; legend and caption bar placed under the card; drawn only when `scene.device` is set; no ground grid

- [ ] **Step 1: Write failing tests:** a device scene's overlay has the four texts at the four inner corners of the card rect (left/right anchored, top/bottom baselines inside the card); `readout: false` drops the readout text; `bench: false` drops every `bench/` leaf; the ruler's tick count equals `floor(plate length in mm / 10) + 1`; `auditLeaves` over device + bench is `[]`; a scene without `device` renders byte-identically to main (`budgets.test.ts` gallery check covers the examples).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/figure-card.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/cli/test/budgets.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/scene/assembly/device.ts packages/core/src/render/model.ts packages/core/test/figure-card.test.ts` then `git commit -s -m "feat(core): bench plate and framed card for standalone device figures"`

### Task 22: Figure look: tone hierarchy, lit accent, stroke scale

**Files:**

- Modify: `packages/core/src/contracts/hardware.ts` (`HardwareMaterial` adds `"board"`, `"lit"`), `packages/core/src/emit/styles.ts` (figure tones, emitted and hashed only when drawn), `packages/core/src/render/assembly/dom.ts` (material classes), `packages/core/src/render/hardware.ts` (`mayDrawHardware`), `packages/core/src/geometry/audit.ts` (rule `lit-accent`), `packages/core/src/scene/assembly/device.ts` (bench plate → `board`)
- Test: `packages/core/test/figure-look.test.ts` (create)

**Interfaces:**

- Produces:
  - `figureTones(hw: HardwareTokens): FigureTones` — pure: `board` (low) and `lit` (the accent) four-tone sets derived from each theme's existing hardware tokens; emitted as `--pc-figure-*` with `var(--pc-figure-…, var(--pc-hardware-…))` fallbacks, and hashed into the id prefix only when a `board` or `lit` class is drawn, so hardware diagrams keep their bytes
  - `.pc-figure` scales assembly stroke widths by `FIGURE_STROKE = 0.6` (per-theme weights are the builder's, §9)
  - Audit rule `lit-accent`: exactly one leaf has a `lit` primitive

- [ ] **Step 1: Write failing tests:** for each of the six themes, a test figure with one `lit` leaf renders SVG and PNG, the PNG input has no `var(`, and `lit` faces differ in colour from `subject` faces; **Review Focus 4** `custom theme without figure tones`: a custom theme JSON with no `hardware` block renders SVG and PNG; zero or two `lit` leaves → one `lit-accent` issue; `gpu-inference-cluster` SVG contains no `--pc-figure-` (and its bytes match the gallery).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/figure-look.test.ts packages/cli/test/budgets.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/core/test/hardware-tokens.test.ts packages/core/test/theme-pairs.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/contracts/hardware.ts packages/core/src/emit/styles.ts packages/core/src/render/assembly/dom.ts packages/core/src/render/hardware.ts packages/core/src/geometry/audit.ts packages/core/src/scene/assembly/device.ts packages/core/test/figure-look.test.ts` then `git commit -s -m "feat(core): figure tone hierarchy, one lit accent and the figure stroke scale"`

### Task 23: Figure guard ladder

**Files:**

- Modify: `packages/core/src/render/index.ts` (scene build :313 and the model build), `packages/core/src/scene/assembly/device.ts`
- Test: `packages/core/test/figure-guard.test.ts` (create; stub figure whose size grows with `detail` and pose)

**Interfaces:**

- Produces: `type FigureRung = "full" | "no-bench" | "simple" | "closed"`; `render()` builds a device scene at `full`, measures the animated loop SVG (elements and raw bytes) against `BUDGETS.figure`, and while over, rebuilds the scene at the next rung (drop the bench; `detail: "simple"`; `pose: "closed"`); one warning `budget/detail` "Figure detail reduced to stay under 8000 elements / 1 MB: bench dropped, textures simplified." with `params.rung`; per-step and other variants reuse the chosen rung.

- [ ] **Step 1: Write failing tests:** stub sizes force `simple` → the warning lists bench and textures, `params.rung === "simple"`; a stub always over → `closed` and the warning says so; under budget → no warning, one measure; `--steps` outputs use the same rung as the animated output; two runs identical bytes.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/core/test/figure-guard.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Same — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/render/index.ts packages/core/src/scene/assembly/device.ts packages/core/test/figure-guard.test.ts` then `git commit -s -m "feat(core): figure budget guard drops the bench, then textures, then shows the closed pose"`

### Task 24: GPU node figure, part 1: chassis, front, bays, fan wall

**Files:**

- Create: `packages/dc-pack/src/models/gpu-figure.ts`; Modify: `packages/dc-pack/src/models/index.ts` (register `gpu-node`)
- Test: `packages/dc-pack/test/figure-gpu.test.ts` (create), `packages/cli/test/figure-gpu-render.test.ts` (create)

**Interfaces:**

- Consumes: `FigureKit` (Task 19); the gpu-node envelope (`envelope("gpu-node")`: 820 mm deep, 4U).
- Produces: `gpuFigure: FigureDef` with poses `closed`, `open`, `exploded`, title `4U 8-GPU server node`, hints `Lid on` / `Lid off · near side cut away` / `Lid off · fan module lifted, drive pulled`. Part paths (a stable contract, kept in a doc comment and a snapshot):
  - `chassis/{floor,rear,far-wall,near-flange,lid-rail,rear-trim,rail}`; closed pose adds `chassis/{lid,near-wall}`
  - `front/{panel,ear-l,ear-r}`, per ear `post-1`, `post-2`, `grip`, `screw` (turned, knurled ribs); `front/bays/bay-1..12` each `carrier`, `latch` (bay 5 pulled in `exploded` by program `service`), `front/controls/{power,id}` (turned); front grilles as `slots`/`grille-hex` features on the panel; status and bay LEDs with `pulse`
  - `cage/{frame,backplane,conn}`; `io-board`
  - `fans/board`, `fans/divider-1..6`, `fans/module-1..5` each `body`, `fan-a`, `fan-b` (kind `fan`, `shareKey`), `post-1`, `post-2`, `handle`, `latch`; `fans/connector` under module 2
  - Programs: `service` (explode: stage 1 lifts `fans/module-2` +z, stage 2 pulls `front/bays/bay-5` +y); `exploded` pose = `service` at its last stage

Layout from the real machine's dimensions (chassis 447 mm wide inside the 19-inch ears, 4U high, the envelope's depth); the reference build is read for which parts exist and the pose, never for coordinates.

- [ ] **Step 1: Write failing tests:** path snapshot of all three poses; 12 bays, 5 modules, 10 `fan` primitives; closed has `chassis/lid`, open has not; in `exploded`, `fans/module-2` sits above the wall and `bay-5` out of the panel; `auditLeaves` is `[]` for each pose (moved leaves `exempt`); a device spec of this model renders and `proveAssembly` reports 0 mismatches per pose.
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/dc-pack/test/figure-gpu.test.ts packages/cli/test/figure-gpu-render.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Render the open pose (`scripts/pc exec node packages/cli/dist/bin.js build <tmp spec> --png --scale 2 --theme dark -o <scratch>`) and compare with the Task 16 reference by eye before committing.
- [ ] **Step 4: Run.** Same — Expected: PASS (snapshot written; review it).
- [ ] **Step 5: Commit.** `git add packages/dc-pack/src/models/gpu-figure.ts packages/dc-pack/src/models/index.ts packages/dc-pack/test/figure-gpu.test.ts packages/dc-pack/test/__snapshots__/figure-gpu.test.ts.snap packages/cli/test/figure-gpu-render.test.ts` then `git commit -s -m "feat(dc-pack): GPU node figure: chassis, front, bays and fan wall"`

### Task 25: GPU node figure, part 2: boards, GPUs, memory, I/O, power, cables; the example

**Files:**

- Modify: `packages/dc-pack/src/models/gpu-figure.ts`
- Create: `examples/gpu-node.cosmo.json`
- Regenerate: `packages/cli/src/examples.gen.ts` (`scripts/pc run gen:examples`), `examples/gallery/gpu-node.svg`, `.static.svg`, `.png`, `examples/gallery/gpu-node.steps/step-*.svg`, `tests/visual/golden/examples/gpu-node.png`
- Modify: `packages/cli/test/budgets.test.ts` (a `FIGURE` list: `gpu-node` against `BUDGETS.figure`), `DECISIONS.md` (row D91)
- Test: `packages/dc-pack/test/figure-gpu.test.ts`, `packages/cli/test/figure-gpu-render.test.ts` (extend)

**Interfaces:**

- Produces: part paths
  - `hgx/{board,host-conn,power}`, `hgx/gpu-1..8` each `sxm`, `base`, `screw-1..4` (turned), `fins` (fins block, `shareKey`), `bar`; `gpu-8/fins` is the one `lit` part; `hgx/nvswitch-1..4` each `base`, `fins`
  - `mobo/{board-a,board-b,bmc,cell,m2}` (`cell` turned); `mobo/cpu-1..2` each `socket`, `fins`; `mobo/dimm-1..24` each `socket`, `board`, `latch-a`, `latch-b` (separate solids with gaps; `shareKey`)
  - `nics/retainer`, `nics/nic-1..4` each `slot`, `bracket`, `pcb`, `sink`, `qsfp`
  - `power/psu-1..6`, `power/{pdb,busbar,conn}`, `power/cap-1..4` (turned)
  - `cables/power-1..3` (to `hgx/power`), `cables/nvme-1..2` (backplane to `hgx/host-conn`), tubes with gaps under connector shells; shells are turned collars
  - Readout facts give exactly `8 GPU · 4 NVSwitch · 24 DIMM · 10 fans · 6×3 kW`
  - Program `assemble` (build: chassis, boards, GPUs, memory, fans, front, cables)
  - `detail: "simple"` (guard rung 2) halves the front perforation density and the GPU, NVSwitch and CPU fin counts; nothing else changes
  - Example: `{ meta: { title: "GPU server node" }, device: { type: "gpu-node" }, steps: [ { caption: "Lid off, near side cut away" }, { caption: "Service: lift a fan module, pull a drive", assembly: [{ explode: "gpu-node", program: "service" }], focus: "gpu-node/fans/module-2" } ] }`
  - D91: `| D91 | <today> | Device figures: a top-level device spec (exclusive of nodes, racks, assemblies, figures) draws one dc-pack figure model in a framed card on a bench; models emit one leaf per real part through FigureKit, poses closed/open/exploded, part paths a documented contract; turned/tube/fan engine-internal in 1.4.0; schema 1.4.0 | separate figure renderer; hand-built art | device-figures.md §4, §6 |`

- [ ] **Step 1: Write failing tests:**
  - counts: 8 `gpu`, 4 `nvswitch`, 24 `dimm`, 10 fans, 6 `psu`, 12 bays, 4 NICs, 5 cables; at least 300 solid leaves in `open` (tube chunks not counted); readout string exact; exactly one `lit` leaf;
  - for each pose: `auditLeaves` `[]`; `proveAssembly` 0 mismatches at rest and at each step end; **Review Focus 1** `example steps are exact`: the example's render has no `assembly/depth-approx` or `assembly/depth-ambiguous`, and `proveAssembly` at three interior times of the explode step reports 0 mismatches;
  - every theme: the six renders share identical path geometry once colours and the id prefix are stripped (so the per-pose proof holds in every theme), and each audits to zero;
  - budget: the example's animated SVG < `BUDGETS.figure.bytes` and < `BUDGETS.figure.elements`, no `budget/detail` at `full`; `simple` has fewer elements than `full` and the same part paths; two builds byte-identical;
  - record `stats.pairChecks` and depth time of the open pose in the PR description; if pair checks exceed half of `maxPairChecks`, report before adding a screen grid (§10).
- [ ] **Step 2: Run.** `scripts/pc build && scripts/pc exec vitest run packages/dc-pack/test/figure-gpu.test.ts packages/cli/test/figure-gpu-render.test.ts packages/cli/test/budgets.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; append D91 and `scripts/pc exec prettier --write DECISIONS.md`; `scripts/pc run gen:examples`; `scripts/pc exec node packages/cli/scripts/gen-gallery.mjs --only gpu-node`; `VISUAL_ONLY=examples/gpu-node VISUAL_UPDATE=1 scripts/pc run visual`; open every new PNG by eye.
- [ ] **Step 4: Run.** Same, plus `scripts/pc exec vitest run packages/cli/test/examples.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/dc-pack/src/models/gpu-figure.ts examples/gpu-node.cosmo.json packages/cli/src/examples.gen.ts examples/gallery/gpu-node.svg examples/gallery/gpu-node.static.svg examples/gallery/gpu-node.png tests/visual/golden/examples/gpu-node.png packages/cli/test/budgets.test.ts DECISIONS.md packages/dc-pack/test/figure-gpu.test.ts packages/dc-pack/test/__snapshots__/figure-gpu.test.ts.snap packages/cli/test/figure-gpu-render.test.ts` plus each `examples/gallery/gpu-node.steps/step-*.svg` by name; `git commit -s -m "feat(dc-pack): GPU node figure internals, cables and the gpu-node example (D91)"`

### Task 26: Owner side-by-side checkpoint

Nothing here is committed. The task ends by stopping for the owner's verdict.

**Files (git-ignored):** `.superpowers/sdd/side-by-side/gpu-node/` — `ours-{dark,ink}.png`, `crop4-ours-{dark,ink}-{front,gpu-dimm,fans-gpus,rear-psu-cables}.png`, `sheet-{dark,ink}.png`, `crop.mjs`, `NOTES.md`

- [ ] **Step 1: Render ours.** `scripts/pc exec node packages/cli/dist/bin.js build examples/gpu-node.cosmo.json --png --scale 2 --theme <dark|ink> -o .superpowers/sdd/side-by-side/gpu-node --name ours-<theme>` and the same at `--scale 4` for crops. Expected: exit 0, no warnings.
- [ ] **Step 2: Crop.** `crop.mjs` (git-ignored, decodes with core's PNG decoder) cuts the four regions that frame the same parts as Task 16's `crops.json`.
- [ ] **Step 3: Sheets.** `sheet-<theme>.png`: the reference (original camera and `pc` camera) and ours at 1×, then the four crop pairs. `NOTES.md` lists both sides' solids, cables, elements and bytes, and the audit and proof results.
- [ ] **Step 4: Stop.** Report the sheet paths to the controller and wait. The owner judges whether ours is at least as rich and believable as the reference; PR C does not merge until the owner says so. Feedback becomes fix tasks in a plan revision.

### PR C gate

- [ ] `scripts/pc run bundle:plugin` and commit; `scripts/pc run ci`, `scripts/pc run check:gallery`, `scripts/pc run visual` — Expected: PASS. `git diff --stat main -- examples/gallery tests/visual/golden` shows only the new `examples/gallery/gpu-node*` files and `tests/visual/golden/examples/gpu-node.png`; every other gallery file and golden is unchanged. Merge waits for the owner's OK from Task 27.

---

# Outline — PR D, PR E+, PR Z

These are detailed in a plan revision after the owner accepts the GPU node figure, because that verdict may reshape the kit, the look and the budget.

**PR D — Device close-ups in stories, rack server figure, `hall-to-heatsink`.**

- Goals: `closeup: { device, pose }` renders as `SceneLevel.kind: "device"` on the existing placement and cross-fade (solids only, no card; the readout may ride the caption bar), using `buildDeviceAssembly` with the host's `turn` and fit; remove `closeup/device-pending`. The `server-2u` figure, its diagram `far` and `near` models derived from it under the near-only rule, and a `server` node without an icon drawing as a rack server (owner, 2026-12-06). The GPU node passes acceptance 4 (works as a close-up). `hall-to-heatsink` switches to `closeup: { device: "server-2u" }` only if the model provides `board`, `board/cpu-1`, `assemble` and `open`; otherwise it stays on its template. Assembly-mode devices become lowerable (the rest of Q03).
- Likely files: `scene/assembly/{closeup,levels,device}.ts`, `contracts/assembly.ts`, `render/assembly/{levels,groups}.ts`, `dc-pack/src/models/server-figure.ts`, `models/index.ts`, `examples/hall-to-heatsink.cosmo.json`.
- Acceptance: §7 for the rack server, including the owner side by side; dc-hall within 1.05× its baseline; the gallery moves only where server drawings change.

**PR E+ — The remaining devices.**

- Goals: switch (`switch-tor`/`-leaf`/`-spine`), storage (`storage-shelf`/`-flash`/`-jbod`), PDU, UPS, patch panel, blade chassis, blank, the equipment types and the rack frame, one PR each or batched; each figure plus diagram models derived from it, matching its 1.1 drawing's silhouette and colour at hall scale; `switch`/`storage` nodes draw their models once they have `near`.
- Likely files: `dc-pack/src/models/<device>-figure.ts`, `models/index.ts`, regenerated `dc-hall` gallery and golden.
- Acceptance: §7 per device, owner side by side per device PR, dc-hall within the 1.05× guard.

**PR Z — Close-out.**

- Goals: plugin skill and docs (device spec, close-ups, path contracts per model, 1.4.0), new examples, contact sheets in the visual goldens, gallery and README, docs site, changeset and release prep.
- Likely files: `plugin/skills/**`, `docs/**`, `README.md`, `examples/**`, `tests/visual/**`, `.changeset/*`.
- Acceptance: `ci`, `check:gallery`, `visual` green; docs build; release dry run clean.

---

## Calls I made

1. **GPU node keeps its PR4 diagram models in PR C.** §8 derives diagram models from figure models "in that device's PR", but PR C must regenerate nothing else; re-deriving the GPU node's `near`/`far` would move `gpu-inference-cluster` and `dc-hall`. Derivation starts with the server in D.
2. **The figure guard ladder lands in C, not A.** §8 puts §6.8 in A, but the rungs need the bench and poses. A lands the class, the constants and their wiring (Task 6); C the rungs (Task 23).
3. **`switch`/`storage`/`detailLevel` stay in C** (Task 18) as ruled: they are schema-only plus LOD wiring, move no gallery file, and the nodes stay icon cubes until E+ gives them `near` models.
4. **Object close-ups error until D** (`closeup/device-pending`): C lands the field shape as ruled; nothing ships between C and D.
5. **One proof per pose, geometry identity across themes.** Geometry is theme-independent, so Task 25 proves each pose once and asserts identical path geometry in all six themes, instead of 18 z-buffer runs.
6. **`pieces` generalises split leaves** (Task 11) so a turned band or tube chunk is its own depth item (§6.3).
7. **Ray-cast edges only where relative displacement is constant;** moving pairs keep bisection. Review Focus 1 pins the cost.
8. **No screen grid yet** (§10): `depthEpochs` already sweeps over screen x (`epochs.ts:1544`); Task 25 measures pair checks on the GPU node first.
9. **A matched-camera reference** (az 45°, el 30°) alongside the original az 40° / el 36° renders, so crops compare the same view.
10. **Q03 is made visible, not lowered, in A** (Task 9); lowering assembly-mode devices needs a scene rebuild and arrives with D's close-ups.
11. **GPU acceptance 4 ("works as a story close-up") completes in D.** Close-up rendering is D's; the owner's PR C verdict covers the standalone figure, and D adds the GPU node close-up test.
12. **`device` is exclusive of exactly the keys §6.2 names** (`nodes`, `racks`, `assemblies`, `figures`); the assembly id is `device.type`, so step paths read `gpu-node/fans/module-2`.
13. **Bench and lit accent are solids and a material:** the bench is core-built leaves under the device (so depth, audit and the guard's first rung apply); the lit accent is the `lit` material, with figure tones derived from each theme's hardware tokens and emitted only when drawn, so diagrams keep their bytes.
