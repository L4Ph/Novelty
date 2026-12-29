import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const oxlint = path.join(root, "node_modules", ".bin", "oxlint");
const config = path.join(root, "packages/nsh-oxlint-config/test/lint-config.ts");
const bad = path.join(root, "packages/nsh-oxlint-config/test/bad.tsx");
const good = path.join(root, "packages/nsh-oxlint-config/test/good.tsx");

function run(files) {
  const result = spawnSync(oxlint, ["-c", config, "--format", "json", ...files], {
    cwd: root,
    encoding: "utf8",
  });
  const parsed = JSON.parse(result.stdout || "{}");
  return (parsed.diagnostics ?? []).map((d) => d.code);
}

const fixture = (name) => path.join(root, "packages/nsh-oxlint-config/test", name);
const roundTrips = (name) =>
  run([fixture(name)]).filter((code) => code === "nsh(native-round-trip)").length;

test("bad fixture reports every NSH rule", () => {
  const codes = new Set(run([bad]));
  for (const code of [
    "nsh(no-raw-color)",
    "nsh(no-palette-class)",
    "nsh(no-arbitrary-class)",
    "nsh(no-nsh-base-import)",
    "nsh(no-text-icon)",
    "nsh(no-signal-write-in-effect)",
    "nsh(require-pressable-label)",
    "nsh(no-raw-size)",
  ]) {
    assert.ok(codes.has(code), `missing ${code}; got ${[...codes].join(", ")}`);
  }
});

test("good fixture is clean", () => {
  assert.deepEqual(run([good]), []);
});

test("Rust is asked in the store alone, once for each thing to do, and its answer is used", () => {
  assert.equal(roundTrips("store.ts"), 4);
  assert.equal(roundTrips("page.ts"), 1);
});
