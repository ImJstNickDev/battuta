/**
 * Lets the engine of the browser type twenty thousand texts by chance, and the server find the same
 * results. Run it after a change in either of the two.
 *
 *   pnpm compare            new examples every time
 *   pnpm compare 2027       the ones of a seed, to see a difference again
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = process.argv[2] ?? String(Date.now() % 1_000_000);
const folder = mkdtempSync(join(tmpdir(), "battuta-"));
const env = {
  ...process.env,
  BATTUTA_CASES: folder,
  BATTUTA_SEED: seed,
  // The last touch of a real release takes minutes, and little off these times.
  CARGO_PROFILE_RELEASE_LTO: "off",
  CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "16",
};

const steps = [
  "pnpm --filter @battuta/web exec vitest run vectors",
  "cargo test --release --package battuta -- --ignored --nocapture engine",
];
console.log(`Seed ${seed}`);
const passed = steps.every(
  (command) => spawnSync(command, { env, shell: true, stdio: "inherit" }).status === 0,
);
rmSync(folder, { recursive: true });
if (!passed) process.exitCode = 1;
