/**
 * Every check of the project, in parallel where they do not wait for each
 * other. CI runs the same command.
 *
 *   pnpm check            everything
 *   pnpm check web        only the web app
 *   pnpm check server     only the server
 */
import { spawn } from "node:child_process";
import { styleText } from "node:util";

interface Step {
  name: string;
  command: string;
}

/** Steps in one list run in order; the lists run side by side. */
const GROUPS: Record<string, Step[][]> = {
  web: [
    [{ name: "format", command: "oxfmt --check" }],
    [{ name: "types", command: "pnpm --filter @battuta/web types" }],
    [{ name: "tools types", command: "tsc --project tools" }],
    [{ name: "lint", command: "oxlint --type-aware --deny-warnings" }],
    [{ name: "unit tests", command: "pnpm --filter @battuta/web test" }],
    [{ name: "translations", command: "pnpm --filter @battuta/web translations" }],
    [
      { name: "build", command: "pnpm --filter @battuta/web build" },
      { name: "budgets", command: "node tools/budgets.ts" },
    ],
  ],
  server: [
    [{ name: "rust format", command: "cargo fmt --all --check" }],
    [{ name: "rust dependencies", command: "cargo-deny --log-level error check" }],
    [
      {
        name: "clippy",
        command: "cargo clippy --workspace --all-targets --locked --quiet -- --deny warnings",
      },
      { name: "rust tests", command: "cargo test --workspace --locked --quiet" },
      // The tests export the API types: a leftover means nobody added them to Git.
      {
        name: "API types",
        command:
          'test -z "$(git ls-files --modified --others --exclude-standard -- web/src/api/generated | tee /dev/stderr)"',
      },
    ],
  ],
};

function run({ name, command }: Step): Promise<boolean> {
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: ["ignore", "pipe", "pipe"] });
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

const chosen = process.argv.slice(2);
const names = chosen.length > 0 ? chosen : Object.keys(GROUPS);
const unknown = names.filter((name) => !(name in GROUPS));
if (unknown.length > 0) {
  console.error(
    `Unknown group: ${unknown.join(", ")}. Choose from ${Object.keys(GROUPS).join(", ")}.`,
  );
  process.exit(2);
}
const results = await Promise.all(names.flatMap((name) => GROUPS[name] ?? []).map(inOrder));
if (results.includes(false)) process.exitCode = 1;
