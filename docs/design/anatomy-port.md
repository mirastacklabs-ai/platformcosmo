# Anatomy port: device figures in PlatformCosmo

Status: approved by the owner (2026-12-17). Replaces the device-figures design and its 26-task plan.

## Intent

The owner wants what the anatomy skill draws, available in PlatformCosmo: one device as the whole
picture, lid off, hundreds of small real solids, turned parts, routed cables, a framed card.
We port anatomy's code (MIT) instead of reinventing it. The first device is the GPU node that was
already built with anatomy in `.superpowers/sdd/anatomy-ref/gpu-node/` (git-ignored, local only).

## Scope

- **In:** the four kit modules the GPU build uses (`iso-kit`, `lathe`, `tube`, `audit`, about 4.2k
  lines), a `device` spec that renders one figure, the GPU node figure, six-theme support, one
  gallery example.
- **Out (later PRs, each small):** other devices (rack server, switch, storage, PDU, UPS...),
  device close-ups inside stories, fan spin in CSS, anatomy's interactive HTML readout.
- **Never:** WebGL, canvas painter, PDF button, React wrapper, `turn*.mjs`. Output stays one SVG with
  no JavaScript. Existing diagrams and the whole gallery stay byte-identical.

## Where things go

| What                                 | Where                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Ported kit (TypeScript)              | `packages/core/src/figure/kit/{iso-kit,lathe,tube,audit}.ts`                                              |
| Figure contract, card, theme mapping | `packages/core/src/figure/{contract,card,theme}.ts`                                                       |
| `device` render path                 | `packages/core/src/render/` dispatch: a spec with `device` renders a figure                               |
| GPU node figure                      | `packages/dc-pack/src/figures/gpu-node.ts`, registered by dc-pack like its models                         |
| License                              | `LICENSES/anatomy.txt` (MIT text, "Copyright (c) 2026 Ryan"), a NOTICE line, a header in each ported file |

## Spec surface (schema 1.4.0, additive)

```json
{
  "meta": { "version": "1", "title": "GPU server node" },
  "canvas": { "theme": "dark" },
  "device": { "type": "gpu-node", "pose": "open" }
}
```

- `device` is a new top-level key and is exclusive: a spec has `device` or the existing content
  keys (`nodes`, `racks`, `equipment`, `assemblies`, `storyboards`, `figures`), never both.
- `device.type`: a figure registered by a pack (`gpu-node` today). Unknown → error `device/unknown-type`.
- `device.pose`: optional, default `open`; the GPU node ships `open` only, other values → error
  `device/unknown-pose` listing the poses the figure has.

## Tasks

1. **Port the kit** (2–3 h). TypeScript ports of `iso-kit`, `lathe`, `tube`, `audit` from anatomy's
   `kit/`; same numbers out for the same inputs. Drop HTML/page/PDF/GL helpers and anything reading
   `process`/`fs` (`auditOrExit` becomes `audit` returning the report). Parity test: fixtures produced
   once from the original `.mjs` files (a committed JSON of inputs and outputs for each exported
   function the GPU build uses) must match the port exactly. License files and headers.
2. **`device` spec and render path** (2 h). Schema 1.4.0 + `gen:types`; figure registry
   (`FigureDef = { type, poses, build(ctx) → { width, height, label, items: {name, svg}[], card } }`);
   core renders the card (Fig, title, hint, readout) and maps the PlatformCosmo theme to the
   `--anatomy-*` variables; the two errors above. A stub figure proves the path.
3. **GPU node figure** (1–2 h). Port the reference `build.mjs` to `gpu-node.ts` on the ported kit.
   With the dark theme its figure body matches the reference SVG's body (the same items, in the
   same order, with the same path data); the kit audit reports no failures. Example
   `examples/gpu-node.cosmo.json`, gallery files, visual golden.
4. **Themes and gate** (2 h). All six themes render the GPU node legibly (contact sheet for the owner);
   `bundle:plugin`, `ci`, `check:gallery`, `visual` green; `git diff --stat main -- examples/gallery
tests/visual/golden` shows only the new `gpu-node*` files.

Merge waits for the owner's side-by-side verdict (ours next to the anatomy reference).

## Calls made

- The kit lives in core, not a new npm package: no release-pipeline change, and core already owns geometry.
- The figure is not run through the diagram budget guard; it is about 800 KB and 5k elements, the
  size of anatomy's own output.
- Parity is proven against fixtures from anatomy's code, not by re-deriving the maths.
