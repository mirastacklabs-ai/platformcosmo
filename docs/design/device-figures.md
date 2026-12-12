# Device figures: anatomy-quality close-ups of hardware

Status: approved by the owner (2026-12-12). It follows the hardware-detail milestone
(`docs/design/hardware-detail.md`):

- PR1–PR3 are merged.
- PR4 ships cut short at Task 19 (model contract, LOD, model kit, GPU node, architecture and DC
  wiring, budget guard).
- This design replaces that plan's Tasks 20–24a and PR5–PR6, and **folds their non-figure
  scope** in (owner, 2026-12-12; see §8).

## 1. Intent

A friend of the owner compared platformcosmo's server and GPU-node renderings with the anatomy
skill's and said ours are much plainer. After PR1–PR4, the owner looked at the new GPU node
(a closed 4U box with vents, bays and a teal fan wall painted on its faces) next to an anatomy
build of the same machine and said: "No where close to what anatomy is creating."

The anatomy reference is git-ignored at `.superpowers/sdd/anatomy-ref/gpu-node/`. It is one
device filling a framed card:

- the lid is off and the near side is cut away, so the internals are the subject;
- it has about 300 real solids, round parts turned on any axis and 5 routed cables;
- it measures 4,963 elements and 778 KB.

Ours draws a node about 150 px wide inside a system diagram, out of about 20 boxes with painted
faces.

**What success looks like:** when someone compares a platformcosmo device figure with anatomy's
figure of the same device, ours is at least as rich and as believable. It is also data-driven,
deterministic, themeable, and works inside platformcosmo's stories.

## 2. Goals, non-goals, anti-goals

**Goals**

1. A **device figure**: one device drawn as the whole picture, at anatomy's level of craft.
   - Lid off or cut away, internals as the subject.
   - Hundreds of real small solids.
   - Round parts turned about the x, y or z axis (no tilted axes; the reference needs none).
   - Routed cables.
   - A framed card.
2. Two ways to get one, from **one model library** (owner's choice "c"):
   - (a) **standalone**: a spec asks for a device figure. Ships first.
   - (b) **inside stories**: the zoom-ins and builds of DC stories (like `hall-to-heatsink`)
     draw the device at figure quality.
3. Calm, deterministic motion: fans spin and status LEDs pulse.
4. All six themes, with one lit accent per figure.

**Non-goals (later milestones in `hardware-detail.md` §10):**

- WebGL effects and 3D turning;
- printable sheets;
- an interactive HTML page;
- devices beyond the first two until the kit has proved itself.

**Anti-goals** (any of these makes it a failure even if it "works"):

- Detail painted on box faces passed off as parts. Every handle, latch, screw, fan and heat
  sink is a solid that sits on another solid.
- Wrong drawing order anywhere: a part showing through one in front of it.
- Lines that end in mid-air.
- Diagram nodes getting heavier: they keep today's look and budgets.
- Bundling or porting anatomy's code. Anatomy is MIT and third-party; we reimplement its ideas
  (owner decision, 2026-12-06).
- Non-deterministic output, or JavaScript in the SVG.

## 3. Constraints

- Output must be byte-identical for the same input (D5). There is no JS in the SVG; CSS and SMIL
  animation only.
- The schema is the source of truth and changes additively: revision **1.4.0** for the new
  fields.
- Everything runs in containers. dc-pack owns the hardware models; core owns geometry, depth,
  render and emit.
- The existing assembly path is the base (see §5): `assemblies`, close-up levels, explode and
  build programs, the depth engine `depth/epochs.ts` with copies and certification, and
  `MAX_LEAVES` 2000.
- Budgets (owner-approved calls, 2026-12-11): a spec containing a device figure, standalone or
  as a close-up level, is in the **figure budget class**: at most **1 MB** and **8,000
  elements**. Diagram specs keep 150 KB and 300 KB (DC), with 5,000 elements.

## 4. Approaches considered

1. **Grow the existing engine** (chosen by the owner). Add the missing part kinds, depth for
   non-box shapes, rotation, the figure frame, a budget class and a craft audit to core's
   assembly path, with models as data in dc-pack. One renderer serves diagrams, figures and
   stories. This is the most engine work.
2. **A separate figure renderer in core**, modelled on anatomy's kit. It reaches the look faster,
   but leaves two renderers with two depth systems, so moving figure parts inside stories means
   bridging them.
3. **Hand-built figure art per device**, shipped as assets. It looks good soonest, but is not
   data-driven, cannot animate or explode, and needs one build per device and theme. It fails
   goal 2(b).

## 5. How the engine works today (what this builds on)

- **Assembly path.** A template becomes `SceneAssembly` leaves (`PartPrimitive`: box, plate,
  prism, wedge, card, cylinder, shaft, stud, ring, tray, sprite). Each leaf is one or two depth
  items, and `depth/epochs.ts` certifies the order over swept boxes. It handles separating
  axes, bisection, cycle breaking with diagnostics, clip fallback and copies for orders that
  change over time.
- **Order inside a leaf.** It is fixed once by box-only `depthOrder` (`parts/define.ts`).
- **Close-up levels** (`scene/assembly/levels.ts`, `closeup.ts`) put a template at true scale
  inside a story and cross-fade into it. `SceneLevel.kind` is `assembly | figure | storyboard`.
- **Moves** are world translations only (`PartMove`), animated as CSS transform keyframes on
  wrapper groups. There is no rotation and no pulse.
- **Curves.** Cylinders, shafts and studs may lie along x or y (`circOf`, `lateralBands`), but
  there is no tilted axis, no profile (lathe) and no cable or tube solid. `hw:fan` blades are
  axis-aligned plates.
- **No framed card exists.** Caption, legend and metric tiles do exist (`render/model.ts`
  ~1146–1350). `craftLint` covers only scene-part decor, and there is no clearance or line-end
  audit. A z-buffer depth proof exists, but only as a test (`core/test/depth-zbuffer.test.ts`).
- **Hardware models** (dc-pack `models/`: kit, far, gpu) emit `ScenePart[]` for diagrams at
  far, near and open.

## 6. Design

### 6.1 One model, two outputs

The dc-pack model kit gains a **figure target**. A device model is written once:

- `build(kit, lod)` keeps emitting `ScenePart[]` for diagrams (far and near, unchanged).
- `figure(fk, pose)` emits an **assembly template**: one leaf per real part, with the device's
  explode/build programs and its readout facts.

Models declare which poses they support:

- `closed`: lid on, ears and front, every external part real;
- `open`: lid off, side panel cut down to its flange (the anatomy pose);
- `exploded`: open, plus service actions such as a fan module lifted or a drive pulled.

A device has one figure model. Its diagram `far` and `near` models are derived from it (§8).

### 6.2 Spec surface (schema 1.4.0)

- **Standalone:** a new top-level `device` object:
  - `type`: a dc-pack device type, e.g. `gpu-node`;
  - `pose`: `closed | open | exploded`, default `open`;
  - `title?`;
  - `readout?: boolean` (default true);
  - `bench?: boolean` (default true).

  `device` is **exclusive**: a spec with `device` has no `nodes`, `racks`, `assemblies` or
  `figures` (a schema branch plus a semantic check). It may still have `steps`, whose `focus`
  targets parts of the device and whose actions explode or build it, using the existing step
  machinery. The figure card (§6.5) is drawn **only** for standalone specs. _(Controller's
  call.)_

- **In stories:** a slot or node close-up may name a device figure instead of a hand-written
  template: `closeup: { device: "gpu-node", pose: "open" }`. A new `SceneLevel.kind`,
  `"device"`, rides the existing level placement and cross-fade. It draws the solids only, with
  no card. The story's caption bar may carry the readout.
- **Model part paths are a stable, documented contract.** Each figure model names its parts and
  its explode/build program ids, as `hw:` templates do today. A story can then focus a part
  (`r2/srv/closeup/board/cpu-1`) and attach a nested close-up to it, as it does now.
  _(Controller's call.)_
- **`hall-to-heatsink` keeps working unchanged** on its hand-written `srv-2u` template. PR D adds
  the `device` close-up as a new option, and switches the story to
  `closeup: { device: "server-2u" }` only if the server model provides the paths and programs
  the story uses (`board`, `board/cpu-1`, `assemble`, `open`). Otherwise the story stays on its
  template. _(Controller's call.)_
- **`hw:` shapes and user templates keep working unchanged.** The new part kinds (`turned`,
  `tube`, `fan`, §6.3) are **engine-internal in 1.4.0**: dc-pack models use them, but they are
  not yet spec-level `part.shape` values. Exposing them to spec authors is a later, additive
  revision. _(Controller's call.)_

### 6.3 Geometry: the missing part kinds

These are new `PartPrimitiveKind`s in core. Each gives faces through `partPrimitiveFaces` and
works with quarter turns (`world.ts` axis swap):

- **`turned`:** a profile `[(t, r)]` revolved about an x, y or z axis. Use it for thumbscrews,
  knobs, buttons, capacitors, standoffs and fan hubs. It is drawn as depth-sortable bands, each
  band one depth item, with a shared outline. Smooth shading comes from per-band four-tone
  facing (`facingTone`), with optional knurl/rib lines that fade toward the silhouette.
- **`tube`:** a cable or pipe swept along an orthogonal polyline with fillet radius `r`. It is
  cut into chunks at bends and every N length, each chunk one depth item with its own box. It
  has shine and shade bands, end caps, and gaps under named collars and connector shells.
- **`fan`:** a fan as a real part. It is a frame (box with a round bore), a hub (`turned`),
  blades (a flat swept profile on the fan's face plane) and a guard (rings and spokes as
  closed outlines). Its blades are the one thing that spins (§6.6).
- **Small solids** need no new kind: they are box, plate, card and wedge leaves, as many as the
  model needs. A model part is one leaf, so the box-only order inside a leaf never matters.

### 6.4 Depth for shapes that are not boxes

Today, only leaves that fill their box get the engine's strong rules. Cylinders, tubes and
turned parts are ordered by box separation, which fails exactly where a figure is dense.

- **Exact pairwise order for overlapping non-box pairs.** For every pair whose screen
  footprints overlap and whose boxes don't separate, cast rays at deterministic sample points
  in the overlap against each part's **true shape**: box, cylinder, turned band or tube chunk.
  The nearer surface decides the edge. This is anatomy's "settle" idea, reimplemented, and it
  feeds the existing certified graph as a certified edge.
- This covers static pairs and translation-only moves (the epochs model). Spinning blades never
  change order, because they rotate inside their own frame (§6.6).
- **Proof:** the z-buffer test (`depth-zbuffer.test.ts`) runs on every device figure in every
  pose, at rest and at the end of each step. A pixel where the order disagrees with the ray
  cast is a failure.
- **When the samples for one pair disagree, the model is wrong.** Examples are a cyclic or
  interpenetrating overlap: a cable through a collar, a DIMM in its slot, a hub in a bore.
  - The engine reports `assembly/depth-ambiguous`, naming both parts, and the craft audit's
    clearance rule fails the model.
  - Models represent inserts as separate parts with a gap: a slot is two rails around the DIMM,
    and a collar is a ring whose bore clears the tube.
  - No new splitting or clipping of curved items is needed. The existing clip fallback stays
    for moving boxes.
  - _(Controller's call.)_

### 6.5 The figure card

A figure renders inside a card, built from the existing overlay code:

- `Fig n` at the top left and the title at the top right;
- the pose or hint at the bottom left and the **readout** at the bottom right. The readout is
  computed from the model, e.g. "8 GPU · 4 NVSwitch · 24 DIMM · 10 fans · 6×3 kW", and is
  true by construction;
- an optional **bench plate** with feet and a ruler with real-unit ticks;
- legend and caption under the card.

No words appear inside the drawing, except at most one tiny engraved label per device. Standalone
figures drop the iso ground grid.

### 6.6 Motion

- **Fans spin.**
  - The blades are drawn in their own 2D frame inside `<g transform="matrix(face affine)">`.
  - An inner group carries a CSS `rotate` animation, so they turn in the fan's plane in correct
    isometric perspective.
  - The animation is deterministic: the same period per fan type and a fixed phase per fan.
- **Status LEDs pulse** with a CSS opacity animation, on top of the existing state colours.
- `prefers-reduced-motion` stills both.
- Frame, PNG, GIF and MP4 export sample them through the existing `frameAt` attribute
  overrides.

### 6.7 Craft audit

`craftLint` grows to cover assembly leaves, and it runs in the tests of every device figure:

- **support:** every part rests on or attaches to another part;
- **clearance:** no two solids interpenetrate beyond a touch epsilon;
- **line ends:** every seam, rib, tick and spoke ends on an edge, a stroke or a dot;
- **bare faces:** no large visible face is left empty;
- **one lit accent.**

A device figure must audit to zero in every pose and theme.

### 6.8 Budget

A spec with `device`, or with a `device` close-up level, uses the figure budget class: 1 MB and
8,000 elements, read from one place, `render/budget.ts`. The Task 19 guard (`budget/detail`)
extends to figure detail in this order:

1. drop the bench;
2. simplify textures (perforation density, fin count);
3. as a last resort, show the `closed` pose instead of `open`.

The `<use>` sharing extends to assembly leaves, so 8 identical GPU modules, 24 DIMMs or 10 fans
are drawn once.

### 6.9 Look

- Four-tone shading per facing, as today, plus a tone hierarchy: base and boards low, structure
  mid, the subject high, and **one lit accent** part.
- Lines are thinner than diagram strokes (figure stroke scale), with fin and seam edges tucked
  under outlines.
- All six themes. `ink` and `paper` are the closest to anatomy's monochrome look.

## 7. First devices and acceptance

Build order:

1. **GPU node** (the complaint);
2. **rack server** (`server-2u`, the `hall-to-heatsink` subject);
3. then switch, storage, PDU, UPS and the rack frame, on the proven kit.

**A device is accepted when all of these hold:**

1. **Side by side.** Its `open` figure in the dark and `ink` themes, at 1× and with 4× crops, is
   compared with an anatomy reference of the same device built the same way as
   `.superpowers/sdd/anatomy-ref/gpu-node/`. **The owner judges it** to be at least as rich and
   believable.
2. The craft audit is zero, and the z-buffer depth proof is clean in every pose and theme.
3. It fits the figure budget and is deterministic (two builds are byte-identical).
4. It works standalone and as a story close-up level.

**The owner's judgment blocks the merge of each device PR** (owner, 2026-12-12). The PR waits for
the owner's OK on the side-by-side PNGs. Each device PR's first task builds that device's anatomy
reference with the anatomy skill, in the git-ignored `.superpowers/sdd/anatomy-ref/`. That
reference is never committed.

## 8. Delivery outline

The plan details this; the PR boundaries are proposals.

| PR  | Delivers                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | Depth for non-box shapes (§6.4), one-leaf-per-part assembly sharing (`<use>`), the craft audit for leaves (§6.7), and the figure budget class (§6.8) |
| B   | `turned`, `tube` and `fan` part kinds (§6.3), and motion: spin and pulse (§6.6)                                                                      |
| C   | The figure card (§6.5), `device` spec 1.4.0 (§6.2), the kit's figure target (§6.1), and the **GPU node figure**, accepted per §7                     |
| D   | `device` close-up levels in stories, the **rack server figure**, and the `hall-to-heatsink` upgrade                                                  |
| E+  | The remaining devices, one PR each or batched                                                                                                        |
| Z   | Close-out: plugin skill and docs, new examples, contact sheets in the visual goldens, gallery and README, changeset and release prep                 |

**Scope folded in from the old plan** (owner, 2026-12-12). Nothing is dropped; it all arrives with
the figure work:

- **Diagram-node models.** Each device's diagram `far` and `near` model is derived from its
  figure model, in that device's PR, under the near-only rule.
  - Server comes in PR C/D. It includes the owner's 2026-12-06 decision that a `server` node
    without an icon draws as a rack server.
  - Switch, storage, PDU, UPS, the rest of the equipment and the rack frame come in E+.
  - Each must match its 1.1 drawing's silhouette and colour at hall scale, and fit dc-hall's
    1.05× guard (carried from PR4).
- **Schema 1.4.0** also carries the old Task 25 items: the `switch` and `storage` node types and
  `detailLevel`, which drives LOD as old Task 26 planned.
- **PR4's tracked items go into PR A:**
  - variants re-running settle and the guard (pass the main build's final levels to `-st`/`-x`);
  - the O(N²) guard cost;
  - registry `near` parts that LOD and the guard can't see;
  - measuring loop-mode output only;
  - the DC view fallback when no spec is passed.
- **The old reviews' "fold into the next PR" minors also go into PR A:**
  - `turnFeatures` rounding;
  - top-face `slots` columns and rows;
  - the fan guard inset under scaling;
  - the GPU layout assuming D=820;
  - the scene-time far build.

## 9. Left to the builder

- Exact kit API names, sampling density for the ray-cast order, chunk lengths for tubes, band
  counts for turned parts.
- How the readout facts are declared on a model.
- Per-theme stroke weights for the figure scale.

## 10. Risks

- **Depth cost.** Pair checks grow roughly as n² in the number of parts. 300 to 500 parts is
  within today's caps (6,000 items, 4M pair checks) but must be measured on the GPU node. The
  mitigation is a screen-space grid for broad-phase culling.
- **resvg vs browsers.** Thin strokes and non-scaling strokes render differently, so check
  PNGs against browser screenshots where possible.
- **Budget.** Anatomy's reference is 778 KB. Sharing should land well under 1 MB, but
  perforation-heavy textures are the risk, as with Task 18's vents.
- **Animation and the depth model.** Rotation stays inside a part's own frame and never moves
  geometry across others, so it does not touch `epochs.ts`. If a later feature needs parts to
  rotate across each other (hinged lids), that is a separate design.
