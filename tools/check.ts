/**
 * The quick checks, in parallel where they do not wait for each other. CI runs
 * them too, then the browser tests, the latency bench and the image check.
 *
 *   pnpm check            both groups
 *   pnpm check web        only the web app
 *   pnpm check server     only the server
 */
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve as absolute } from "node:path";
import { styleText } from "node:util";

interface Step {
  name: string;
  command: string;
}

interface Group {
  /** Comes before the lists, because several of them read what it writes. */
  first?: Step;
  /** Steps in one list run in order; the lists run side by side. */
  lists: Step[][];
}

const API_TYPES = "target/api-types";

const GROUPS: Record<string, Group> = {
  web: {
    first: { name: "messages", command: "pnpm --filter @battuta/web messages" },
    lists: [
      [{ name: "format", command: "oxfmt --check" }],
      [{ name: "types", command: "pnpm --filter @battuta/web types" }],
      [{ name: "tools types", command: "tsc --project tools" }],
      [{ name: "worker types", command: "tsc --project web/worker" }],
      [{ name: "content", command: "node tools/content.ts check" }],
      [{ name: "documents", command: "node tools/documents.ts" }],
      [{ name: "lint", command: "oxlint --type-aware --deny-warnings" }],
      [{ name: "unit tests", command: "pnpm --filter @battuta/web test" }],
      [{ name: "translations", command: "pnpm --filter @battuta/web translations" }],
      [
        { name: "build", command: "pnpm --filter @battuta/web build" },
        { name: "budgets", command: "node tools/budgets.ts" },
      ],
    ],
  },
  server: {
    lists: [
      [{ name: "rust format", command: "cargo fmt --all --check" }],
      [{ name: "rust dependencies", command: "cargo-deny --locked --log-level error check" }],
      [
        {
          name: "clippy",
          command: "cargo clippy --workspace --all-targets --locked --quiet -- --deny warnings",
        },
        { name: "rust tests", command: "cargo test --workspace --locked --quiet" },
        { name: "browser and server", command: "node tools/compare.ts --few" },
        {
          name: "API types",
          command: `diff --recursive ${API_TYPES} web/src/api/generated || (echo "Run cargo test, delete the files that only the second folder has, and commit." && false)`,
        },
      ],
    ],
  },
};

const env = {
  ...process.env,
  // Rust is checked without the web app, whose files "build" is replacing.
  BATTUTA_WEB_DIST: absolute("server/assets/src"),
  // The tests write the API types here, to compare them with those in Git.
  TS_RS_EXPORT_DIR: absolute(API_TYPES),
};

function run({ name, command }: Step): Promise<boolean> {
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(command, { env, shell: true, stdio: ["ignore", "pipe", "pipe"] });
    const output: Buffer[] = [];
    child.stdout.on("data", (data: Buffer) => output.push(data));
    child.stderr.on("data", (data: Buffer) => output.push(data));
    child.on("close", (code) => {
      const passed = code === 0;
      const seconds = ((performance.now() - start) / 1000).toFixed(1);
      const mark = passed ? styleText("green", "pass") : styleText("red", "FAIL");
      console.log(`${mark} ${name} (${seconds} s)`);
      if (!passed || name === "budgets") console.log(Buffer.concat(output).toString().trimEnd());
      resolve(passed);
    });
  });
}

async function inOrder(steps: Step[]): Promise<boolean> {
  for (const step of steps) if (!(await run(step))) return false;
  return true;
}

async function runGroup({ first, lists }: Group): Promise<boolean> {
  if (first && !(await run(first))) return false;
  return (await Promise.all(lists.map(inOrder))).every(Boolean);
}

const chosen = process.argv.slice(2);
const names = chosen.length > 0 ? chosen : Object.keys(GROUPS);
const unknown = names.filter((name) => !(name in GROUPS));
if (unknown.length > 0) {
  console.error(
    `Unknown group: ${unknown.join(", ")}. Choose from ${Object.keys(GROUPS).join(", ")}.`,
  );
  process.exit(2);
}
rmSync(API_TYPES, { recursive: true, force: true });
const groups = Object.entries(GROUPS).filter(([name]) => names.includes(name));
const results = await Promise.all(groups.map(([, group]) => runGroup(group)));
if (results.includes(false)) process.exitCode = 1;
