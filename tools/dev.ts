/**
 * Runs server and web app together, both reloading on changes, on
 * http://localhost:8420. Data goes to `target/dev-data`.
 */
import { spawn } from "node:child_process";
import { watch } from "node:fs";

const API = "127.0.0.1:8421";
const env = {
  ...process.env,
  BATTUTA_URL: "http://localhost:8420",
  BATTUTA_LISTEN: API,
  BATTUTA_DATA: "target/dev-data",
  BATTUTA_API: `http://${API}`,
};

const start = (command: string, args: string[]) =>
  spawn(command, args, { stdio: "inherit", env }).on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
    stop();
  });

const web = start("pnpm", ["--filter", "@battuta/web", "exec", "vite"]);
const serve = () => start("cargo", ["run", "--package", "battuta"]);
let server = serve();
let pending: NodeJS.Timeout | undefined;

// The server has the sentences and the parameters inside.
for (const folder of ["server", "content", "shared"]) {
  watch(folder, { recursive: true }, () => {
    clearTimeout(pending);
    // Editors write a file in several steps: wait until they are done.
    pending = setTimeout(() => {
      // Only once, also after two changes while it was stopping: two servers want the same port.
      server.removeAllListeners("exit").once("exit", () => (server = serve()));
      const running = server.exitCode === null && server.signalCode === null;
      if (running) server.kill("SIGTERM");
      else server.emit("exit");
    }, 150);
  });
}

function stop(): void {
  web.kill("SIGTERM");
  server.kill("SIGTERM");
  process.exit();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", stop);
