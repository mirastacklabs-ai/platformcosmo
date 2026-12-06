# Hardware detail and the ink and paper looks

Status: approved by the owner, 2026-12-06. Milestone 1 of the anatomy-parity track: it brings the
capabilities of the anatomy skill (github.com/wheresryan22/anatomy, MIT) to platformcosmo at the same
quality or better. Sections 1–9 design Milestone 1 in full. Section 10 is the roadmap for the rest.
Each later milestone gets its own design document before work on it starts.

## 1. Intent

A friend of the owner compared the two tools and found platformcosmo's servers and GPU nodes far
plainer than anatomy's machines. That matches what we see. `gpu-inference-cluster` draws a GPU node
as a teal cube with an icon plate on it (`scene/categories.ts:44`, `render/model.ts:466-561`).
Anatomy's desk computer and arcade cabinet are machines you recognise at once, built from hundreds of
small purposeful parts: bevels, vents, screws, keycaps, cables, boards.

The goal is a server, GPU node, switch, storage box or rack that reads as the real thing at a glance
and still rewards a 4× zoom. It must keep what sets platformcosmo apart: Claude writes a short spec,
and a deterministic engine turns it into one SVG with no JavaScript that works wherever an image does.

## 2. Goals, non-goals, anti-goals

**Goals**

- Hardware types draw as detailed machines in both architecture diagrams and data-centre (DC) views,
  with no extra spec fields needed.
- Three looks, as the owner chose (see the mockups in section 11):
  - (B) detailed colour in the existing `light` and `dark` themes;
  - (A) a new dark monochrome `ink` theme with one accent;
  - (C) a new light `paper` theme that reads as a technical drawing.
- Detail scales with on-screen size, so busy diagrams stay readable and within budget.
- The quality bar is anatomy's `desk-computer` and `arcade-cabinet` at 1× and 4×. That means a real
  object, no bare face or empty corner, and every line ending on something.
- Output stays byte-deterministic, with no JavaScript in the SVG.

**Non-goals for Milestone 1**

- Object metaphors for software node types (queue, llm, iam…). The owner chose hardware first; this
  is Milestone 8.
- Interactive pages, WebGL, 3D turning and print sheets. These are later milestones (section 10).
- Porting anatomy's code. We reimplement its techniques in our own engine (see constraints).

**Anti-goals** (failures even if the feature works)

- Detail as noise, such as random greebles. Every feature belongs to a real part of the real device.
- A typical diagram going over budget, or becoming harder to read than today.
- Needing new spec fields to get good output. The defaults must already look right.
- Breaking existing specs or changing the meaning of existing fields.
- Any third-party artwork in the repo (D65).

## 3. Constraints

- **Determinism:** the same spec always gives byte-identical SVG (D5). No randomness, and no
  dependence on time or locale.
- **Schema:** changes are additive only (PLAN §5). New optional fields and new enum values, as a new
  `x-revision` minor. `meta.version` stays `"1"`.
- **No JavaScript in SVG output.** The `--interactive` script stays the only exception.
- **Budgets:** per PLAN §6 and `cli/test/budgets.test.ts`:
  - a typical diagram is at most 150 KB;
  - a DC diagram is at most 300 KB;
  - 5,000 elements triggers a warning (`render/index.ts:51`).
- **Minimal dependencies.** Nothing new at runtime.
- **Licence:** anatomy is MIT. We reimplement from its documented techniques. If any function is
  ported close to verbatim, its MIT notice goes in `LICENSES/` and `NOTICE`. The default is not to
  port.
- **Tooling:** containers only (`scripts/pc`). Conventional Commits with DCO sign-off.

## 4. Approaches considered

| Approach                                                                                       | Trade-off                                                                                                                        | Verdict                 |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **A. Detail in the engine:** drawing rules plus detailed hardware models in core and the packs | Slowest start. Specs stay short, output stays deterministic and free of JavaScript, and every user gets the quality for free     | **Chosen by the owner** |
| B. Per-figure drawing code (anatomy's model): the spec carries a script Claude writes          | Most flexible, but the engine would run arbitrary code (breaking determinism and the safety model), and quality varies by figure | Rejected                |
| C. Bundle anatomy and route detailed requests to it                                            | Fastest, but it means two products, HTML instead of an image, and depending on someone else's code                               | Rejected                |

Owner decisions so far:

- approach A;
- hardware types first;
- ship all three looks.

## 5. Where things stand today

- **Architecture nodes:** `server`, `gpu`, `inference-server`, `vm`, `container` and others are `cube`s
  (`scene/categories.ts:10-52`). Each draws one solid with three face fills (top, left, right) and an
  icon plate. Tones come from `tones()` (`themes/src/themes.ts:59-66`). There are no `switch` or
  `storage` architecture types.
- **DC devices:** the 15 slot types in `dc-pack/src/components/devices.ts` are 5–15 boxes each, drawn
  with `Kit`: slab, LED plate, rows of drives, vents and ports. There are no bevels, screws or fins.
  `gpu-node` (`devices.ts:92-105`) is an accent face plus 8 boxes.
- **Parts:** `parts-base` already defines `hw:` shapes (`board`, `cpu`, `heatsink`, `dimm`,
  `gpu-card`, `nic-ocp3`, `nvme-m2`, `e1s`, `psu`, `fan`, `riser`, `pcie-card`, `chassis-2u`, `lid`).
  Their part kinds are box, plate, prism, wedge, card, cylinder, shaft, stud, ring, tray and sprite.
  Assemblies, explode and close-ups exist (D52, D58, D64).
- **Depth** is pairwise over boxes, then a topological sort (`depth/index.ts:120-191`). Animated
  depth uses certified epochs (`depth/epochs.ts`, budget 6,000 items). Sub-parts of one device are
  ordered by `dc-pack/src/sort.ts`.
- **Themes:** there are four (`light`, `dark`, `blueprint`, `mono`). _Superseded by D88: tones live in the optional `ThemeTokens.hardware` block; `FaceTones` is unchanged; six built-in themes._ Each face gets one of 3 fills
  plus a stroke tone (`FaceTones`). A light theme gets `dark` as its `prefers-color-scheme` override
  (`render/index.ts:255-259`).

## 6. Design

### 6.1 Face features: where most of the detail lives

Nearly all of anatomy's richness sits **on the faces** of solids: inset panels, drive-bay frames,
vent slots, grilles, screws with rings, LEDs, label plates with rule lines, seams, ticks, handles.
Milestone 1 adds a **face-feature layer** to `core/geometry`. A feature is a 2D shape in the local
(u, v) frame of one face of a solid, projected with that face's own transform. This has three
consequences:

- **It's cheap on depth.** A feature inherits its face's place in the paint order, so features never
  enter the depth sort. Only true solids do.
- **It's cheap on bytes.** A feature is one path, not a solid with three faces.
- **It's correct by construction.** It's clipped to its face rectangle, so it can't spill onto air.

These are the feature kinds. Each takes a tone role from section 6.4, and the parameters are left to
the builder.

| Kind           | Draws                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `inset`        | a recessed panel: its own fill, plus a shadow line on two edges and a highlight on the other two   |
| `slots`        | a row or grid of vent slots (rounded ends optional)                                                |
| `grille-round` | a circular grille: rings and a hub (fans, speakers)                                                |
| `grille-hex`   | a hex perforation field, drawn as a pattern-free path grid so it stays deterministic and SMIL-safe |
| `bay`          | a drive bay: frame, latch line, LED                                                                |
| `screw`        | a dot with a ring, at 0.4–0.55 of the bevel unit, usually at the corners of plates                 |
| `led`          | a dot whose tone is the theme's `led` or a state colour                                            |
| `plate`        | a label plate with 1–3 rule lines that stand for text                                              |
| `seam`         | a line from edge to edge, as a panel join                                                          |
| `ticks`        | a ruler strip: minor and major ticks hanging from one edge                                         |
| `handle`       | a pull handle or rack ear: a small raised bar (a thin solid on the face)                           |
| `port`         | an RJ45, QSFP, power inlet and so on: a rectangle with an inner shape                              |

The line rule from anatomy applies: every feature line ends on the face edge, another feature, or a
terminal dot. A single line that has to stop on a bare face fades out instead. This is checked in tests
(section 6.7).

### 6.2 Solids: four tones and bevels

- **Four tones.** _Superseded by D88: tones live in the optional `ThemeTokens.hardware` block; `FaceTones` is unchanged; six built-in themes._ `FaceTones` grows from top, left and right to top, lit wall, shade wall, deep, plus
  `bevel` and `ink` (the stroke). On axis-aligned boxes, the left and right walls map to lit and
  shade as today. Any slanted wall (a wedge, a prism side, a chamfer) picks its tone by facing, as
  anatomy does: `lit = (n·L + 1)/2` is bucketed into 4. `deep` is for recesses and the insides of
  open chassis.
- **Bevels.** A new optional `bevel` parameter on box-like parts draws a thin lit strip along the
  front-top edge, which is anatomy's "fourth tone" look. The default is on for hardware models and off
  for today's node primitives, so existing outputs don't change unless the node is a hardware model.
- **Fin blocks.** A heat sink is one `fins` solid: a base and N fins along one axis. It is emitted as
  a single depth item whose fins are ordered back to front analytically, so the depth sort and the
  epochs see one box, not N.

### 6.3 Hardware models and level of detail

**Models.** Each hardware type gets one model builder, which returns solids plus face features at a
given level of detail (LOD). The models live in `dc-pack`, next to today's `devices.ts`, and reuse
`hw:` shapes from `parts-base` for internals. Architecture nodes and DC slots call the same builder, so
a `gpu` node in a diagram and a `gpu-node` in a rack are the same machine.

| Spec type (architecture)                | DC slot type                                                | Model                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `server` **without an explicit `icon`** | `server-1u/2u/4u`                                           | rack server: bezel, drive bays, ears, vents, PSUs at the rear                                                                           |
| `gpu`, `inference-server`               | `gpu-node`                                                  | 8-GPU node: drive bays, fan wall, 8 GPU modules with fin blocks, switch chips, PSUs                                                     |
| `switch` (new)                          | `switch-tor/leaf/spine`                                     | switch: port field with link LEDs, management ports, fans                                                                               |
| `storage` (new)                         | `storage-shelf/flash/jbod`                                  | storage: rows of drive sleds, a controller and status lights                                                                            |
| —                                       | `pdu-1u`, `ups-2u`, `patch-panel`, `blade-chassis`, `blank` | detailed versions of today's devices                                                                                                    |
| —                                       | equipment (`ups`, `crah`, `cdu`, `in-row-cooler`…)          | detailed versions (panels, grilles, gauges, pipe stubs)                                                                                 |
| —                                       | rack frame (owner addition, 2026-12-06)                     | posts with square holes and U ticks, cable manager, top-cap vents and cable entries, levelling feet, side panels; never the lit subject |

**When `server` becomes a rack server (owner decision).** Specs mostly use `server` for a logical
app server: EC2 in `aws-three-tier`, App Service in `azure-web-app`, "App 1" in `load-balancing`. So a
`server` node becomes the rack-server model **only when it has no explicit `icon`**. With an icon
(`aws:`, `azure:`, `gcp:`, …) it stays today's cube with its icon plate, byte for byte. A node of any
type with an explicit `icon` keeps that icon. Gallery examples that use a bare `server` (`load-balancing`,
`cdn-cache`, the lesson templates) will change look; that's intended. The from-image fallback type for
unknown shapes (`plugin/skills/diagram/references/from-image.md:28`) changes from `server` to `vm`,
so an unknown shape keeps today's look and is never drawn as a rack box.

`vm`, `container`, `training-job` and the other software types keep today's cube and icon (non-goal).
The architecture-type mapping lives in `scene/categories.ts`, and the new types are additive enum
values. Core stays free of packs (D60): the models reach architecture nodes through a new **optional**
`DcPack` member. Without a pack, hardware nodes fall back to today's cube with its icon.

**Fitting the cell.** A hardware node keeps today's footprint for its size (`scene/sizes.ts`), so
layout, routing and overlap validation don't change. The model is scaled uniformly to the footprint
width. Its height follows the real device's proportions, but never less than 0.75 tile, so a 4U node
still reads at diagram scale. Label and edge anchors use the model's real top and front, as they do
for other primitives of different heights.

**Level of detail.** The SVG has a `viewBox` and no fixed display size, so the LOD is measured in
**tile units, not pixels**: it uses the front-face width of the model in the frame it's drawn in. It
is deterministic from the spec.

| LOD    | Chosen when                                                                               | What it draws                                                                                               |
| ------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `far`  | DC hall and row views, or any model whose front is under about 0.5 tile in the hall frame | silhouette, bevel, 1–2 bands, status LED                                                                    |
| `near` | **default for architecture hardware nodes** and for rack-only DC views (no hall)          | the full front face (bays, vents, ears, screws, plate, LEDs, ports), lid seams and vents on top, side vents |
| `open` | close-ups, exploded views, or `detailLevel: "open"`                                       | lid off: internals (GPU modules with fin blocks, switch chips, DIMMs, fans, PSUs, risers)                   |

- **Camera focus:** a model that a step's `focus` targets (D27) is drawn at the LOD that fits its
  **largest zoom** in the animation. A GPU node zoomed in from a hall is therefore `near` (or `open`
  inside a close-up) for the whole animation, never a magnified `far` silhouette.
- **Per-step outputs:** files under `.steps/` choose LOD for their own frame.
- **Overrides:** `detailLevel` on a node (`auto` | `far` | `near` | `open`, default `auto`) and a
  canvas-wide `detailLevel` default. `auto` means the rules above, so a node can opt back into automatic
  when the canvas sets a level. The name `detailLevel` avoids `detail`, which the schema already uses
  for text lines on parts.
- **Internals at `open`** are drawn solids only in Milestone 1. They are not addressable part paths
  (not usable in `focus`, `set` or explode programs), so the schema gains no permanent part names. If
  a slot has its own `assembly` or `closeup` template, the template wins over the built-in model.
- **Icons:** a hardware node without an explicit icon shows the plate at `far` only. At `near` and
  `open`, the machine is its own icon and the label carries the name.

### 6.4 Themes: ink and paper, and the new tones

- **New tone roles:** `deep`, `bevel`, `slot`, `hole`, `screw`, `rule`, `led-on`, `led-off`, and a
  subject ramp (`subject.top/front/side/deep`). Each existing theme gets them derived from its
  current tokens through `build()`, so `blueprint` and `mono` still work. This supersedes D60's "no
  theme token changes", and gets its own decision row.
- **`ink`** (dark), mockup A:
  - graphite solids, white ink lines;
  - the **subject** (the GPU modules on a GPU node, the port field on a switch) is the lit, near-white
    part;
  - one turquoise accent for the single thing to watch (a power LED, or an active flow).
- **`paper`** (light), mockup C:
  - warm off-white paper, black ink;
  - the subject in solid ink;
  - one teal accent.
- **`light` and `dark`**, mockup B: the same detail in today's brand colours. The subject uses the
  category colour (teal for GPU modules), and the chassis is cool greys.
- **Colour-scheme pairs:** `paper` takes `ink` as its `prefers-color-scheme: dark` override, the way
  `light` takes `dark` today. `ink` has no light override, like `dark`. `--theme` accepts `ink` and
  `paper`, and `ThemeId` and the schema enum grow accordingly.
- **One subject rule (anatomy's "exactly one lit accent"):** each model marks one part group as its
  subject. Themes colour the subject, and the rest stays neutral. Edge flows and state overlays (D14)
  keep their colours in every theme.

### 6.5 Budgets

- **Shared definitions.** Identical sub-assemblies (8 GPU modules, 24 drive bays, 48 ports) are
  emitted once in `<defs>` as a `<symbol>` or `<g>` and placed with `<use>`. Ids are deterministic:
  the diagram prefix plus the model, LOD and part hash. The icon system already relies on `<use>`.
  This is the main byte saver: the mockup's 8 heat sinks alone were about 60% of its 80 KB.
- **Targets**, enforced in `budgets.test.ts`:
  - `gpu-inference-cluster` at `near` stays ≤ 150 KB;
  - `dc-hall` stays ≤ 300 KB;
  - a new `gpu-node-open` close-up example stays ≤ 150 KB;
  - element counts stay under 5,000 in every gallery example.
- **Guard.** If a view would go over 5,000 elements, LOD steps down automatically, from `open` to
  `near` to `far` for the smallest models first. It emits a `budget/detail` warning naming what was
  reduced. That's deterministic, because it depends on the spec and the scale, never on timing.

### 6.6 Depth

- Face features never enter the sort (6.1).
- A model's own solids are ordered by the existing per-device sort (`dc-pack/src/sort.ts`). Models
  are built so that their solids are disjoint boxes (fin blocks count as one box), so pairwise
  `behind` is enough.
- Open and exploded internals use the existing assembly and epoch path (D54) with no change to the
  algorithm. The fin-block and `<use>` collapsing keeps item counts well under the 6,000 budget.

### 6.7 Quality gates

1. **Unit tests** for every feature kind and model: geometry snapshots per LOD, and features stay
   inside their face.
2. **Craft lint**, in tests:
   - no feature overlaps another on the same face unless it is meant to nest;
   - every line ends on an edge, a feature or a dot;
   - no face larger than a threshold is left bare at `near` (anatomy's "no bare face");
   - exactly one subject group per model.
3. **Contact sheets:** each model × each LOD × four themes (`light`, `dark`, `ink`, `paper`) is
   rendered to PNG and added to the visual goldens (`tests/visual`).
4. **Side-by-side review:** a human compares our outputs with anatomy's at 1× and 4×, using
   anatomy's checklist (`references/verify.md`: is it instantly a real object, rich in small parts, no
   bare face, every line ending on something). This gates the release, not CI.
5. **Byte determinism:** the existing gallery byte-identity tests cover the new outputs once the
   gallery is regenerated.

### 6.8 Schema and plugin

- **Schema, as an additive revision:**
  - `nodeType` gains `switch` and `storage`;
  - node and canvas gain an optional `detailLevel` (`auto` | `far` | `near` | `open`, default `auto`);
  - `canvas.theme` gains `ink` and `paper`.
    Then run `scripts/pc gen:types`.
- **Plugin skill** (`plugin/skills/diagram`): teach the new types, `detailLevel`, and the themes. Use
  hardware types for hardware nouns ("GPU server", "switch", "storage array"). Use a bare `server` only
  for a physical machine; give logical or cloud servers their icon. Change the from-image fallback to
  `vm`.
- **Example:** `gpu-node-open` is an architecture spec with one `gpu` node set to
  `detailLevel: "open"`, in all four themes.
- **Gallery:**
  - regenerate every output;
  - add `gpu-node-open` (all four themes) and an `ink` and a `paper` variant of
    `gpu-inference-cluster`;
  - update the README gallery and the docs site.

### 6.9 Delivery

Work is split into reviewable PRs, each green on its own:

1. Tones and themes (_Superseded by D88: tones live in the optional `ThemeTokens.hardware` block; `FaceTones` is unchanged; six built-in themes._): four-tone `FaceTones`, the new roles, `ink`, `paper`, and the colour-scheme
   pairs. No look changes in existing themes beyond the derived tokens.
2. The face-feature layer and bevels, with unit tests and craft lint.
3. Fin blocks and `<use>` dedup in emit.
4. Models with the LOD ladder: GPU node first (the friend's complaint), then server, switch, storage,
   then PDU/UPS, patch panel, blade chassis and equipment.
5. Schema, plugin and examples, then gallery regeneration and goldens.
6. The review pass against anatomy, fixes, then release (changeset, minor version).

## 7. Calls made in this design (owner can override)

- New themes are named `ink` and `paper`, not after anatomy.
- `switch` and `storage` are the only new architecture types. PDU, UPS and rack stay DC-only.
- Architecture hardware nodes default to `near` (lid on, full front detail). Internals show in
  close-ups, explodes, or with `detailLevel: "open"`.
- LOD is measured in tile units, and a focus target uses the LOD of its largest zoom.
- Hardware nodes keep today's footprints. Height follows real proportions, with a minimum of 0.75 tile.
- The field is named `detailLevel` and has an `auto` value.
- Internals at `open` are drawn only, not addressable. Slot templates win over the built-in models.
- The icon plate is dropped on hardware nodes with no explicit icon at `near` and `open`. An explicit
  icon is always kept.
- The from-image fallback type changes from `server` to `vm`.
- Models live in `dc-pack` and are shared by architecture and DC views. They reach core through an
  optional `DcPack` member.
- Visual goldens are updated in the same PR as the change that moves them. They are never refreshed
  blind.

## 8. Left to the builder

- Exact LOD pixel thresholds, feature parameters, and per-model proportions, taken from real device
  dimensions (EIA-310 rack, OCP and HGX references where public).
- Exact token values for `ink` and `paper` (starting from the mockups in section 11), and contrast
  checks for labels.
- How `<use>` ids are hashed, within the determinism rule.
- The internal API shape of the feature layer and the model builders.

## 9. Risks

- **Byte budget:** the mitigations are `<use>` dedup, fin blocks and the automatic LOD step-down. If
  `gpu-inference-cluster` still goes over, `near` drops lid vents first. `dc-hall` is already at
  258 KB of its 300 KB, so the hall's `far` models must come in near byte-neutral, mostly `<use>` of a
  few shared device symbols. Measure this first, in the GPU-node PR.
- **Golden churn:** every gallery output changes once. Keep it to the PRs in 6.9 steps 4–5, and review
  the PNG diffs by eye.
- **Perceived quality:** the side-by-side review (6.7.4) is the gate. CI going green doesn't prove the
  quality bar.

## 10. Roadmap: the rest of anatomy's capabilities

Each milestone gets its own design document and owner approval first. Order is by value to the
owner's goal.

| #   | Milestone                 | Anatomy counterpart             | Shape in platformcosmo                                                                                                                                    |
| --- | ------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2   | Round parts and cables    | `lathe.mjs`, `tube.mjs`         | Lathe solids (fans, capacitors, heat pipes, connectors) and routed cables (rack cabling, power cords), with braid and clamps; deterministic and still SVG |
| 3   | Geometry audit            | `audit.mjs` (`--audit`)         | `pcosmo audit` and a CI gate: clearances, cable terminals, true depth order proved by analytic ray tests over our shapes                                  |
| 4   | Interactive HTML output   | live figures, readouts, tours   | `--html`: a framed card (Fig n, title, hint, live readout), pointer and keyboard, an idle tour, reduced motion. JavaScript is allowed only in this output |
| 5   | WebGL effects             | `gl.mjs`                        | Inside `--html`: airflow, heat shimmer, LED glow, liquid-cooling flow, with a world-space camera contract and no pops                                     |
| 6   | 3D turn                   | `turn*.mjs` (beta)              | Inside `--html`: one subject turns in true 3D                                                                                                             |
| 7   | Print sheets              | `print.mjs`                     | `pcosmo print`: A4 or Letter poster, drawing, or detailed sheets from built poses (needs a PDF writer; `packages/pdf` only reads)                         |
| 8   | Software object metaphors | "the object is the explanation" | Real-object models for software types (for example, a queue as a conveyor)                                                                                |

## 11. Mockups

The owner picked all three looks from rough mockups of one 8-GPU node with its lid off, saved in
`docs/design/hardware-detail/` (`mockup-ink.svg`, `mockup-colour.svg`, `mockup-paper.svg`). They show
the target style, not final geometry, and their colours are the starting values for the tokens:

- A, `ink`: graphite, white ink, the GPU heat sinks lit, a turquoise power LED;
- B, `light`/`dark`: the same detail in brand colours, teal GPU modules;
- C, `paper`: black ink on warm paper, the GPU heat sinks in solid ink.
