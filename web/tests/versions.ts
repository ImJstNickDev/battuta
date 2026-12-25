/** A server with an app that can be updated: the built one, and another with other names. */
import { createReadStream, readdirSync, readFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import { extname, join } from "node:path";

const DIST = join(import.meta.dirname, "../dist");
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};
const HASHED = /-([\w-]{8})(?=\.\w+$)/u;

const names = readdirSync(DIST, { recursive: true, encoding: "utf8" }).filter(
  (name) => extname(name) && !/\.vite|\.(br|gz)$/u.test(name),
);
const hashes = names.flatMap((name) => HASHED.exec(name)?.[1] ?? []);
/** Texts that the version before does not have: there they are called in another way. */
const ADDED = /\b(?:alone|(?:everyday-)?names)(?=-[\w-]{8}\.js\b)/gu;

/** The same app, as if every file had changed. The name of its cache changes too. */
function next(text: string): string {
  const renamed = hashes.reduce(
    (all, hash) => all.replaceAll(hash, `${hash.slice(0, -2)}zz`),
    text,
  );
  return renamed.replaceAll(ADDED, "added-$&").replaceAll(/files-[0-9a-f]{12}/gu, "files-next");
}
const nextNames = new Map(names.map((name) => [next(name), name]));

export class Versions {
  readonly #server: Server;
  /** Every request that has arrived for a file. */
  readonly asked: string[] = [];
  updated = false;
  /** Nobody answers, neither the files nor the API. */
  down = false;
  /** A part of the name of what gets lost on its way. */
  lost = "";

  private constructor(api: string, policies: ReadonlyMap<string, string>) {
    this.#server = createServer((incoming, answer) => {
      const path = new URL(incoming.url ?? "/", "http://any").pathname;
      if (this.down) {
        incoming.destroy();
        return;
      }
      if (path.startsWith("/api/")) {
        const { host: _, origin, ...headers } = incoming.headers;
        const onward = request(
          new URL(incoming.url ?? "/", api),
          {
            method: incoming.method,
            headers: { ...headers, ...(origin && { origin: new URL(api).origin }) },
          },
          (reply) => {
            answer.writeHead(reply.statusCode ?? 500, reply.headers);
            reply.pipe(answer);
          },
        );
        onward.on("error", () => answer.destroy());
        incoming.pipe(onward);
        return;
      }
      this.asked.push(path);
      if (this.lost && path.includes(this.lost)) {
        incoming.destroy();
        return;
      }
      const file = /^\/((assets|looks)\/|[^/]*\.)/u.test(path) ? path.slice(1) : "index.html";
      const name = this.updated ? nextNames.get(file) : names.find((one) => one === file);
      if (!name) {
        answer.writeHead(404).end();
        return;
      }
      const type = TYPES[extname(name)] ?? "application/octet-stream";
      const lasting = name.startsWith("assets/");
      answer.writeHead(200, {
        "content-type": type,
        "cache-control": lasting ? "public, max-age=31536000, immutable" : "no-cache",
        "content-security-policy": policies.get(name) ?? "",
      });
      if (this.updated && /\.(html|js|css)$/u.test(name)) {
        answer.end(next(readFileSync(join(DIST, name), "utf8")));
      } else createReadStream(join(DIST, name)).pipe(answer);
    });
  }

  static async open(api: string): Promise<Versions> {
    const policies = new Map<string, string>();
    for (const name of ["index.html", "sw.js"]) {
      const { headers } = await fetch(new URL(name, api));
      policies.set(name, headers.get("content-security-policy") ?? "");
    }
    const versions = new Versions(api, policies);
    await new Promise<void>((resolve) => versions.#server.listen(0, "127.0.0.1", resolve));
    return versions;
  }

  get address(): string {
    const place = this.#server.address();
    return `http://localhost:${typeof place === "object" ? place?.port : ""}`;
  }

  close(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
