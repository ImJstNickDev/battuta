/**
 * Starts an image the way `compose.yml` does and checks that it is small,
 * healthy, frugal and keeps its data.
 *
 *   node tools/image.ts battuta:dev
 */
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const LIMITS = { imageMB: 30, idleMemoryMB: 20, stopSeconds: 3 };

const image = process.argv[2];
if (!image) throw new Error("usage: node tools/image.ts <image>");
const name = `battuta-check-${process.pid}`;

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();

async function until(what: string, ready: () => Promise<boolean> | boolean): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (await ready()) return;
    await sleep(100);
  }
  throw new Error(`${what} did not happen in 5 seconds\n${docker("logs", name)}`);
}

/** The server says so when it creates its tables or changes them. */
const upgrades = () => docker("logs", name).split(/database (?:created|upgraded)/u).length - 1;

const healthy = () => {
  try {
    docker("exec", name, "/battuta", "health");
    return true;
  } catch {
    return false;
  }
};

function megabytes(text: string): number {
  const [, value, unit] = /^([\d.]+)\s*([KMG]?i?B)/.exec(text) ?? [];
  const factor = { B: 1e-6, KiB: 1.024e-3, MiB: 1.048_576, GiB: 1073.7 }[unit ?? ""];
  if (!value || !factor) throw new Error(`cannot read "${text}"`);
  return Number(value) * factor;
}

let failed = false;
function check(what: string, value: number, limit: number, unit: string): void {
  const over = value > limit;
  failed ||= over;
  console.log(
    `${over ? "OVER" : "ok  "} ${value.toFixed(1).padStart(6)} of ${limit} ${unit}  ${what}`,
  );
}

try {
  const flags = "--read-only --cap-drop ALL --security-opt no-new-privileges:true".split(" ");
  const environment = "BATTUTA_URL=https://battuta.example.com";
  docker(
    "run",
    "--detach",
    ...flags,
    `--name=${name}`,
    `--volume=${name}:/data`,
    `--env=${environment}`,
    "--publish=127.0.0.1::8080",
    image,
  );
  await until("a healthy start", healthy);

  const address = () => `http://${docker("port", name, "8080").split("\n")[0]}`;
  // Unpacked layers: what the image takes on the disk of the server.
  const layers = docker("history", "--human=false", "--format", "{{.Size}}", image).split("\n");
  const bytes = layers.reduce((sum, size) => sum + Number(size), 0);
  check("Image, unpacked", bytes / 1e6, LIMITS.imageMB, "MB");

  const page = await fetch(address());
  if (!page.ok || !(await page.text()).includes("<title>Battuta</title>")) {
    throw new Error("the image does not serve the web app");
  }
  for (let request = 0; request < 200; request++)
    await (await fetch(`${address()}/api/info`)).text();

  // Let the server settle before reading its memory.
  await sleep(2000);
  const memory = docker("stats", "--no-stream", "--format", "{{.MemUsage}}", name);
  check("Memory when idle", megabytes(memory), LIMITS.idleMemoryMB, "MB");
  const start = performance.now();
  docker("stop", name);
  check("Time to stop", (performance.now() - start) / 1000, LIMITS.stopSeconds, "s");
  const code = docker("inspect", "--format", "{{.State.ExitCode}}", name);
  if (code !== "0") throw new Error(`stopped with exit code ${code}`);

  const before = upgrades();
  docker("start", name);
  await until("a healthy restart", healthy);
  if (before === 0 || upgrades() > before) throw new Error("a restart does not find the old data");
} finally {
  docker("rm", "--force", "--volumes", name);
  docker("volume", "rm", "--force", name);
}
if (failed) process.exitCode = 1;
