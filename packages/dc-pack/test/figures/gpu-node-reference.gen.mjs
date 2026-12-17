// Generates gpu-node-reference.json from the ORIGINAL anatomy-skill GPU node build (MIT, Copyright (c) 2026 Ryan).
// It needs the anatomy kit and the reference build.mjs and is NOT run by CI; the committed JSON is what
// gpu-node.test.ts compares the TypeScript port against.
//   scripts/pc exec node packages/dc-pack/test/figures/gpu-node-reference.gen.mjs [reference dir]
// The reference dir (default .superpowers/sdd/anatomy-ref/gpu-node) holds build.mjs, kit/ and scripts/.
// The build is run from a temp copy next to the kit with its file outputs removed and a capture appended.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ref = resolve(process.argv[2] ?? ".superpowers/sdd/anatomy-ref/gpu-node");
const tmp = join(dirname(ref), "gpu-node-tmp-reference");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
symlinkSync(join(ref, "kit"), join(tmp, "kit"));
symlinkSync(join(ref, "scripts"), join(tmp, "scripts"));

let src = readFileSync(join(ref, "build.mjs"), "utf8");
// no file outputs: drop every writeFileSync call and the trailing auditOrExit (it only audits under --audit)
src = src.replace(/^\s*writeFileSync\(.*\);\s*$/gm, "");
src = src.replace(/^A\.auditOrExit\(R, P, \{\}\);\s*$/m, "");
src += `
export const captured = {
  items: R.items.map((it) => ({ name: it.name, svg: it.svg })),
  back: back.join(""),
  readout: READOUT,
  label: LABEL_TEXT,
  css: CSS.replace(/^<style>\\n?|\\n?<\\/style>$/g, ""),
  report: A.audit(R, P, {}),
  failures: A.failures(A.audit(R, P, {})),
  counts: { items: R.items.length, solids: R.solids.length, tubes: R.tubes.length, cables: CABLES.length },
};
`;
const file = join(tmp, "build.mjs");
writeFileSync(file, src);
let captured;
try {
  ({ captured } = await import(pathToFileURL(file).href));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// Exact serialisation, same tagging as packages/core/test/figure/kit-fixtures.gen.mjs.
const tagged = (key, v) => {
  if (v === undefined) return { $undef: true };
  if (typeof v === "number") {
    if (Number.isNaN(v)) return { $num: "NaN" };
    if (v === Infinity) return { $num: "Infinity" };
    if (v === -Infinity) return { $num: "-Infinity" };
    if (Object.is(v, -0)) return { $num: "-0" };
  }
  return v;
};
const exact = (value) => JSON.parse(JSON.stringify(value, tagged));
const sha = (s) => createHash("sha256").update(s).digest("hex");

const out = {
  names: captured.items.map((i) => i.name),
  hashes: captured.items.map((i) => sha(i.svg)),
  backHash: sha(captured.back),
  readout: captured.readout,
  label: captured.label,
  css: captured.css,
  counts: captured.counts,
  failures: captured.failures,
  report: exact(captured.report),
};
writeFileSync(join(here, "gpu-node-reference.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`items ${out.names.length} · failures ${out.failures} · ${JSON.stringify(out.counts)}`);
