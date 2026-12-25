# Server, storage and sync

This page covers the server language and framework, the container image, the database, how static files are served, accounts and passwords, and the protocol that keeps a user's devices in step. It records what was measured or read, what was chosen, and what is still unknown. In this page a "run" is one practice session stored as a record, a "login session" is what a cookie identifies, and the "raw key log" is the list of key presses and timings of a run.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

## What we decided

**Server and image**

- The server is written in Rust with axum 0.8 and ships as one static binary. Go is the runner-up. (load, idle-memory, image-size, benchmarks-disagree, build-speed, dependencies, advisories, existence-proof)
- The image stays below 30 MB, and the memory of an idle server below 20 MB: CI checks both. (own-size-estimate)
- One container serves both the web app and the API on port 8080, behind Nginx Proxy Manager. The proxy handles certificates and HTTP/2, and its "Cache Assets" option stays off because it removes the cache headers sent by the server. (axum-timeout, servedir)
- The final image is `gcr.io/distroless/static-debian13:nonroot` with a read-only root file system. `/data` is created in the image and owned by the non-root user, and SQLite's temporary files go there too. Anyone who prefers a host directory assigns it to user 65532. (temp-dir)
- Releases are built for amd64 and arm64 on native machines, with provenance attestation. (ci-native-arm)
- Rust dependencies are locked, new versions wait 7 days, and `cargo-deny` runs in CI. The starting versions are serde_json 1.0.157, tokio 1.54.1, webauthn-rs 0.6.3 and SQLite 3.54.0, or later. (supply-chain, advisories, dependencies, sqlite-version-floor)
- API types are generated from Rust with ts-rs, and CI fails if they are out of date. (api-types)

**Storage**

- The database is SQLite inside the binary, through rusqlite, in WAL mode. (sqlite-vs-postgres, sqlite-version-floor, wal-network-fs)
- Raw key logs are kept without expiry. The user can download and delete them, and they never appear in the admin panel. (payload, load)
- The log stores, for each press, the key, the time since the previous press and the hold time. It takes about 3 bytes per press compressed, or 3 to 4 MB a year for a user who practises 15 minutes a day. (payload)
- A consistent backup is made every night and before every database migration, in `/data/backup`, with rotation. It can be downloaded from the panel or created with `battuta backup`, and is restored with the service stopped. Going back a version uses the copy made before the upgrade. (backup)

**Accounts**

- Login uses a user name and password, with passkeys as an addition and never as the only method. (passkey-domain, webauthn-rs)
- HTTPS is required everywhere except on `localhost`. (plain-http-limits, encoding-needs-https)
- Passwords are hashed with argon2id. The minimum length is 15 characters, the admin can lower it to no less than 8, and common passwords are refused. (argon2, password-length)
- The first account, the owner, is created with a token printed in the log of the container. It works once. (first-admin)
- There is no e-mail. Only admins create invites and reset links. Invites have a role, an expiry, a number of uses, a note and revocation. Reset links last 24 hours and can also be created with `battuta reset-link <name>`. The database stores only a hash, and the code sits after the `#` of the address so that it does not reach the proxy log. (token-table, reset-and-limits)
- The login cookie uses the `__Host-` prefix and cannot be read by scripts. Every write checks the origin and accepts only JSON bodies. The Content Security Policy is restrictive, with hashes for content inlined in the page. Limits apply per IP address, a growing delay applies per account, and admin actions are logged. (csrf, reset-and-limits)
- The roles are owner, admin and user. The administration shows no training data.

**Sync**

- There is one endpoint, `POST /api/sync`, which can be repeated without creating duplicates. Runs are immutable and get their id in the browser. For settings, the latest change wins. (sync-test, sync-ablation)
- A run leaves the local queue only when the server returns it. The client detects a restored backup and sends again what is missing. (sync-ablation)
- The random simulation of the protocol runs in CI on the real code. It found two rules that the model had missed. (sync-test, sync-cursor)
- Key logs travel in the JSON of the run, compressed and in Base64. Erasing them, or everything, is an event that every device applies by the same rule. (sync-cursor, sync-speed)
- Data is synced after every run. (safari-eviction, flush)
- After an upgrade, a tab left open reloads by itself once the current run is over, and the server still accepts data from the previous client version.
- Official speed tests need a connection, and the server recomputes their result from the raw key log. TypeScript and Rust share test vectors for that calculation.

## Findings

### Load and choice of server language

#### load: The server load is tiny, so throughput must not drive the choice

The model assumes 15 runs per user per day and 60% of users active daily. The usage figures are an assumption, not data. The peak for 3,000 users is about 3 writes per second.

| Users | Runs per year | Average writes per second | Run summaries per year, at 864 bytes on disk each | Raw key logs over 90 days |
|---|---|---|---|---|
| 5 | not stated | not stated | 14 MB | 4 MB |
| 100 | not stated | not stated | 284 MB | 83 MB |
| 1,000 | 3.3 million | 0.1 | 2.8 GB | 826 MB |
| 3,000 | 9.9 million | 0.31 | 8.5 GB | 2.5 GB |

The last column was computed for a 90-day retention that the project did not adopt. Raw key logs are kept without expiry, so they grow every year; the reviewer's estimate is about 3.4 MB per user per year at 15 minutes a day. For comparison, the slowest Go framework noted in SharkBench serves 10,053 requests per second.

Source: own calculation from the row size in finding row-layout; https://sharkbench.dev/web

Status: Confirmed, for the arithmetic and the benchmark figure (reasoned).

#### idle-memory: Idle memory is lowest with Rust, then Go, then Bun, then Node

DeployHQ ran the same minimal service in axum 0.8 and in Go net/http on an M4 Max. Idle memory was 2.6 MB against 10.6 MB, and 5.7 MB against 22.2 MB after 600,000 requests. Vaultwarden, a complete Rust application, showed a median of 20 MB and a maximum of 26 MB over 24 hours.

The research also measured the JavaScript runtimes without application code. Node 24.20 used 53 MiB idle and 75 MiB after 5,000 requests, with a first response after 55 ms. Bun 1.4.5 used 33 to 34 MiB, with a first response after 6 ms. With their built-in SQLite the figures were 55 to 77 MiB for Node and 36 to 40 MiB for Bun.

The Rust and Go comparison rests on one very small service on one ARM machine.

Source: https://www.deployhq.com/blog/go-vs-rust-for-web-backends ; https://zap-hosting.com/api/guides/vaultwarden-small-vps/markdown?locale=en ; local process measurement of Node and Bun

Status: Confirmed for Rust, Go and Vaultwarden. The Node and Bun figures are Not re-checked (read in a source, and measured for Node and Bun).

#### benchmarks-disagree: Under load, and with cold caches, Rust and Go are close, and the two benchmarks disagree on how large Rust's advantage is

SharkBench figures of 2026-12-21, with memory under load and build time including downloads:

| Server | Requests per second | Memory | Build time |
|---|---|---|---|
| axum | 26,670 | 16.5 MB | 26.7 s |
| Go Echo | 17,709 | 16.7 MB | 27.5 s |
| Go Gin | 10,053 | 19.1 MB | 33.3 s |
| Bun.serve | 19,809 | 52.4 MB | not noted |
| Node Fastify | 14,334 | 231 MB | not noted |

DeployHQ found a throughput tie between Rust and Go, at 129,000 to 142,000 requests per second.

Source: https://sharkbench.dev/web ; https://www.deployhq.com/blog/go-vs-rust-for-web-backends

Status: Not re-checked as a finding. The review did confirm the Go Gin throughput and the DeployHQ tie while checking other findings (read in a source).

#### build-speed: Slower builds are the main daily cost of choosing Rust

In the DeployHQ comparison a cold Rust build took 16.5 to 17.2 s with glibc, or 50 to 59 s with musl, against 3.4 to 3.7 s for Go. A warm rebuild took 1.65 to 1.72 s against 0.33 to 0.35 s. The stripped binary was 2.8 MB against 10.1 MB.

The same article warns that link-time optimisation with a single codegen unit is slower still and gives no measurement for it. That is the release profile the research recommends, so real release builds will take longer than these figures.

Compressed development images on amd64 are 329 MB for `rust:1-slim`, 354 MB for `rust:1-alpine` and 75 MB for `golang:1.27-alpine`. cargo-watch is archived. bacon 3.27.0 (2026-12-12) and cargo-chef 0.1.79 (2026-12-22) are maintained.

Source: https://www.deployhq.com/blog/go-vs-rust-for-web-backends ; registry manifests and crates.io API, 2026-12-24

Status: Confirmed (read in a source).

#### contributors: The contributor pool does not separate Rust from Go, and TypeScript's is much larger

In the Stack Overflow survey of 2026, TypeScript has 43.8%, Rust 18.0% and Go 16.5%. The numbers were read through a mirror, because the survey page showed no inline percentages. Most contributions are expected in the TypeScript client anyway, since the working logic runs there.

Source: https://datahub.io/core/developer-survey/_r/-/data/languages-over-time.csv

Status: Not re-checked (read in a source).

#### existence-proof: Both designs already run in comparable open source projects

rustical uses axum 0.8, SQLite, openidconnect and tower-http 0.7, is built from an empty base image for amd64 and arm64, and has a healthcheck subcommand. Pocket ID is written in Go, is invite-only, and uses SQLite, passkeys, an embedded single-page app, the distroless/static nonroot image and a healthcheck subcommand.

Source: lennart-k/rustical Dockerfile and Cargo.lock; pocket-id/pocket-id docker/Dockerfile and backend/internal/usersignup

Status: Not re-checked (read in a source).

#### not-ready: Several attractive alternatives are too new or unstable today, and Node 24 is no longer the active LTS

- Bun 1.5 added ahead-of-time compilation 6 days before the research. Its vendor claims a trimmed hello-world binary of 19.4 MB, 35 MB idle for a Hono server and a 9 ms start.
- Hono 5.0.0 dates from 2026-12-08, and Elysia 2 is a release candidate.
- PocketBase archived its GitHub repository on 2026-10-26, moved to its own host and is still before 1.0.
- Turso is at 0.8.4.
- Node 24 has been in maintenance since 2026-10-20. Node 26 is the active LTS.

Source: https://bun.com/blog/bun-v1.5 ; https://github.com/nodejs/Release ; npm, crates.io and GitHub API, 2026-12-24

Status: Confirmed. The review names Node, PocketBase and Hono; it does not mention the Bun, Elysia and Turso details (read in a source).

### Image size and builds

#### image-size: Small static Rust servers ship as 2 to 14 MB images, while Node and Bun base images alone are 61 to 88 MB

Compressed size in MB:

| Image | Kind | amd64 | arm64 |
|---|---|---|---|
| dufs | Rust application | 2.4 | 2.3 |
| static-web-server | Rust application | 3.8 | 3.6 |
| rustical | Rust application | 13.8 | 13.1 |
| miniflux | Go application | 14.4 | 13.9 |
| mailpit | Go application | 15.3 | 14.8 |
| pocket-id v3 | Go application | 39.0 | 36.3 |
| distroless nodejs26 | base | 61.5 | 61.0 |
| node:26-alpine | base | 63.2 | 68.4 |
| oven/bun:1-alpine | base | 82.0 | 80.9 |
| bun:1-distroless | base | 87.7 | 85.8 |

Rust does not guarantee a small image: lldap is 27.5 MB and vaultwarden:alpine 76.4 MB. Among the small bases, distroless/static-debian13 is 0.9 MB and alpine 3.9 MB. The Node and Bun images have no arm/v7 variant.

Source: sum of layer sizes from registry manifests (docker.io, ghcr.io, gcr.io), read 2026-12-24

Status: Confirmed (measured).

#### own-size-estimate: Our own server should land at about 6 to 10 MB compressed image and 5 to 20 MB idle memory, but this is an estimate

Nothing was built during the research, so nothing was measured. The range is derived from the dufs, static-web-server and rustical images, and from the idle figures of 2.6 MB for a minimal service and 20 MB for Vaultwarden. Only a build can test it, and the first milestone has to do so.

Source: derived from findings image-size and idle-memory

Status: Not re-checked (reasoned).

#### ci-native-arm: Multi-architecture images should be built on native ARM runners, not through QEMU emulation

Miniflux, although written in Go, needs 44 to 52 minutes for its emulated Docker build. Rust projects that avoid emulation are much faster:

- lldap, static musl: 3.9 to 5.7 minutes per architecture.
- rustical, two architectures: 5.9 minutes cached and 23.1 minutes uncached.
- vaultwarden, on `ubuntu-24.04-arm`: 9 to 15 minutes per architecture.

Pocket ID's Go image takes 1.7 to 2.2 minutes. GitHub's 4-core arm64 Linux runners are free for public repositories. Private repositories get 2 cores and use their quota.

Source: GitHub Actions API run durations; miniflux/v2 .github/workflows/docker.yml:58-61,92; dani-garcia/vaultwarden .github/workflows/release.yml:49; https://docs.github.com (hosted runners reference); https://docs.github.com/en/actions/reference/runners/github-hosted-runners

Status: Confirmed for the runners. The run durations are Not re-checked (measured).

#### temp-dir: Use distroless/static rather than an empty scratch image, because SQLite can need a temp directory

SQLite tries `SQLITE_TMPDIR`, `TMPDIR`, `/var/tmp`, `/usr/tmp`, `/tmp` and then the working directory. distroless/static costs 0.9 MB and brings `/tmp`, CA certificates (needed for OIDC and SMTP), `/etc/passwd` and time zone data. With a read-only root file system, `SQLITE_TMPDIR` must point to the data volume.

The reviewer added that the nonroot image runs as user 65532, so a mounted `/data` owned by the host user is not writable. The approved plan fixes this by creating `/data` in the image with the right owner and documenting the user id.

Source: https://www.sqlite.org/tempfiles.html section 5; GoogleContainerTools/distroless base/README.md

Status: Confirmed (read in a source).

### Dependencies and maintenance

The research also proposed `cargo-audit` in CI, `cargo-auditable`, no secrets in build stages, a weekly rebuild, and keeping `panic=unwind` so that one bad request cannot stop the server. These are proposals, not decisions of the approved plan.

#### dependencies: Rust pulls in about six to eight times as many third-party packages as Go

The Rust core (axum, tokio, tower-http, rusqlite, argon2, tracing, uuid) resolves to 108 crates, or 168 with sqlx in place of rusqlite. Adding webauthn-rs gives 220, then openidconnect 275, then lettre 284. The approved plan counts on about 220.

The Go core has 17 to 18 modules, 30 with WebAuthn, and 34 with OIDC and mail. Node with Hono and the built-in SQLite and argon2 has 2 packages, or 31 with everything.

The counts come from a resolver written for the research, not from cargo. As a check, 106 of 107 core crate names appear in the lockfiles of vaultwarden, rustical, lldap and atuin. Complete lockfiles are larger: rustical 556, vaultwarden 645, Miniflux 45, and Pocket ID 279 when the reviewer read it (271 in the research). The first version said "about eight times"; its own counts give 6.4 to 8.4.

Source: crates.io index, Go .mod files and npm registry resolved in memory, 2026-12-24; Cargo.lock and go.sum files of the projects

Status: Confirmed, with the ratio made more precise (measured).

#### advisories: axum, hyper and tower-http have had no security advisory of their own since January 2025, but h2 had one in August 2026 and the stack needs minimum versions

h2, the HTTP/2 library used by hyper, received RUSTSEC-2026-0258 on 2026-08-17. axum does not enable its `http2` feature by default, so keep it off and leave HTTP/2 to the reverse proxy.

Advisory counts since January 2025:

- Rust: 0 for axum, hyper, tower-http, rusqlite, argon2 and openidconnect; tokio 3; serde_json 3; libsqlite3-sys 1; webauthn-rs-core 1; lettre 12 to 13, all fixed in 0.11.26, including an SMTP command injection.
- Go: standard library 83, of which 31 touch net/http, textproto, mime, url or json; x/crypto 21; x/net 22.
- JavaScript: hono 54, @hono/node-server 7, better-auth 26, nodemailer 24.

The counts also reflect how closely a project is examined, so they do not measure code quality.

The reviewer's minimum versions are serde_json 1.0.157 (2026-12-06), tokio 1.53.x or at least 1.54.1 (not 1.54.0), and webauthn-rs-core 0.6.1. The approved plan starts from serde_json 1.0.157, tokio 1.54.1 and webauthn-rs 0.6.3, or later.

The first version presented the web stack as free of advisories and did not mention h2 or the minimum versions.

Source: OSV API queries per package (api.osv.dev), 2026-12-24; axum v0.8.9 Cargo.toml [features]

Status: Corrected (measured).

#### supply-chain: Cargo runs dependency code during the build, and attackers used this in August 2026, while Go does not run dependency code at build time

On 2026-08-20 the crates arrayref, internment and append-only-vec were hijacked with a payload in the build script. They stayed online for 86 to 107 minutes. Go states that neither fetching nor building code lets that code execute.

Cargo's `registry.global-min-publish-age` setting is stable since Rust 1.100. A 7-day delay would have avoided those versions.

Source: https://blog.rust-lang.org/2026/08/20/supply-chain-attack-on-arrayref/ ; https://go.dev/blog/supply-chain ; https://doc.rust-lang.org/stable/cargo/reference/config.html

Status: Confirmed (read in a source).

#### maintenance: The Rust web core changes slowly, and rusqlite is the part that needs regular upgrade work

Breaking release series since January 2025: tokio 0, axum 1, tower-http 1, webauthn-rs 1, ts-rs 2, rusqlite 12 (from 0.33 to 0.44). tokio 1.53.x is a long-term line until September 2027. The plan's starting version, 1.54.1, is outside that line. A Go major version is supported only until two newer ones exist, so a Go server would need regular toolchain upgrades.

Source: crates.io version lists; tokio README (LTS section); https://go.dev/doc/devel/release

Status: Not re-checked (measured).

### HTTP, static files and API types

The research proposed these response headers. Hashed files under `/assets/` get `Cache-Control: public, max-age=31536000, immutable`. `index.html`, `sw.js` and the manifest get `no-cache`. API responses get `private, no-store`. `Vary: Accept-Encoding` is always sent. A missing asset returns 404 with `no-store` and never `index.html`.

The research also proposed sending COOP and COEP headers to obtain finer timers. The reviewer rejected this as a timing feature: keyboard events were found to arrive on an 8 ms grid, so 5-microsecond timers do not help. Each run records the precision of its clock instead.

All interface languages travel in one build, so the server does not need to choose a page by language.

#### axum-timeout: axum::serve in 0.8.9 never times out a client that sends its headers slowly

It builds the hyper connection without a timer, and hyper's 30-second default `header_read_timeout` takes effect only when a timer is set. The fix (#3478) and a connection limit (#3489) are only in the unreleased 0.9. Until then the server needs a reverse proxy in front, or its own small accept loop with `TokioTimer`. The project's supported deployment has a reverse proxy.

Source: tokio-rs/axum tag axum-v0.8.9 axum/src/serve/mod.rs:389-396; https://docs.rs/hyper/latest/hyper/server/conn/http1/struct.Builder.html ; axum CHANGELOG, Unreleased

Status: Confirmed (read in a source).

#### compression: For static files brotli 11 was smaller than zstd 22 on all seven files tested, so ship .br and .gz and no .zst

Sizes in bytes:

| File | gzip 9 | brotli 11 | zstd 22 |
|---|---|---|---|
| react-dom | 110,497 | 89,698 | 92,269 |
| preact | 4,827 | 4,402 | 4,715 |
| chart.js | 76,316 | 65,867 | 69,072 |
| pico.css | 11,617 | 10,097 | 10,720 |
| Italian list, 50,000 words | 270,321 | 231,917 | 239,549 |
| English list, 50,000 words | 278,034 | 233,711 | 246,557 |
| Italian list, 5,000 words | 17,064 | 15,670 | 16,243 |

Brotli is 2.8 to 6.6% smaller than zstd and 8 to 19% smaller than gzip. The research recommends leaving images and woff2 fonts uncompressed, and compressing dynamic API responses with zstd or gzip.

Source: local run of brotli 1.2.1, zstd 1.6.0 and gzip on the listed files

Status: Confirmed. The reviewer repeated the brotli and zstd sizes for react-dom, pico.css and the Italian 50,000-word list (measured).

#### encoding-needs-https: Chrome and Firefox offer brotli and zstd only over HTTPS or on localhost, so a plain-http server on a local network would also need gzip files

Chromium enables br and zstd only if the URL is cryptographic or localhost. Firefox has two settings: `gzip, deflate` for http and `gzip, deflate, br, zstd` for secure connections. Safari's network code is closed and was not verified.

The approved plan requires HTTPS except on `localhost`, so the plain-http case is no longer a supported deployment.

Source: Chromium net/http/http_request_headers.cc:261-275; Firefox modules/libpref/init/all.js:1158-1159

Status: Confirmed (read in a source).

#### servedir: tower-http's ServeDir does not fit embedded, precompressed files as it is, and a small handler of our own is safer

At equal quality values it prefers zstd over brotli. Its ETag uses only modification time and size, so a reproducible build with fixed timestamps and an `index.html` of unchanged length would wrongly answer 304 after an update. RFC 9110 shows separate ETags for each encoding of a resource.

The research estimates a replacement handler at about 100 lines, with precomputed headers and one content-hash ETag per encoding.

Source: tower-rs/tower-http 0.7 src/content_encoding.rs:8-21,116-123 and src/services/fs/serve_dir/headers.rs:13-26; https://www.rfc-editor.org/rfc/rfc9110 section 8.8.3.3

Status: Confirmed (read in a source).

#### api-types: ts-rs is the best way to share types today, and openapi-typescript does not work with TypeScript 7

ts-rs 12.0.1 writes the types during `cargo test` and follows serde attributes, including tagged enums. Its 64-bit integers default to `bigint`, so `TS_RS_LARGE_INT` must be set to `number`.

openapi-typescript 7.13.0 has the peer dependency `typescript ^5.x`, and issue #2841 on TypeScript 7 has been open since 2026-07-09. Current TypeScript is 7.1.2, which rules out utoipa plus openapi-typescript for now. specta is still 2.0.0-rc.29. For Go, tygo converts structs and constant groups, but other unions need hand-written `tstype` tags.

Source: ts-rs README; https://github.com/openapi-ts/openapi-typescript/issues/2841 ; npm and crates.io metadata; gzuidhof/tygo README:30-48,177-180

Status: Confirmed (read in a source).

### Database and storage format

The research proposed this SQLite setup: `STRICT` tables, WAL, `synchronous=NORMAL`, `busy_timeout=5000`, `foreign_keys=ON`, `trusted_schema=OFF` and `secure_delete=ON`. One writer connection uses `BEGIN IMMEDIATE`, next to a small pool of readers, all on blocking threads. Migrations use `user_version`, take a `VACUUM INTO` copy first, and refuse a database written by a newer version. The approved plan fixes WAL mode and the copy before each migration; the other values are proposals.

#### sqlite-vs-postgres: PostgreSQL adds a second service, 123 MB and major-version migrations, with no benefit at this load

`postgres:18-alpine` is 123.0 MB compressed on amd64 and 120.8 MB on arm64. Major upgrades need dump and restore, pg_upgrade or replication. SQLite calls 100,000 hits a day a conservative limit.

SQLite's single writer also makes commit order equal to sequence order, so a sync cursor cannot skip a row. In PostgreSQL concurrent transactions can commit out of sequence order and would need extra locking. This last point is an inference of the research.

Source: registry manifests; https://www.postgresql.org/docs/current/upgrading.html ; https://www.sqlite.org/whentouse.html

Status: Confirmed for image size and upgrades. The review does not mention the point about commit order (read in a source, with commit order reasoned).

#### sqlite-version-floor: SQLite must be 3.54.0 or newer

Two problems set the minimum. Versions 3.7.0 to 3.51.2 can corrupt a WAL database used by two or more connections; this was fixed in 3.51.3, with backported fixes in 3.44.6 and 3.50.7. Later, CVE-2026-119371 to CVE-2026-119376 were fixed in 3.54.0 (2026-10-09). One of them leaks memory from a crafted database plus WAL file, which matters when a backup is restored.

rusqlite 0.44 bundles 3.55.0, and ncruces v0.39.0 for Go also provides 3.55.0, so the server itself is above the minimum. The risk lies in sidecars and command-line images with an older SQLite. Node's built-in `node:sqlite` is at 3.54.1 and still a release candidate.

The first version gave 3.51.3 as the minimum, which covers only the WAL problem.

Source: https://www.sqlite.org/wal.html section 11; rusqlite libsqlite3-sys/upgrade.sh; Node.js documentation of node:sqlite; https://www.sqlite.org/cves.html ; RUSTSEC-2026-0459

Status: Corrected (read in a source).

#### wal-network-fs: WAL mode does not work on network file systems, which home servers often use for volumes

All processes using the database must be on the same host. The research recommends that the server detect NFS and SMB at startup and refuse to start with a clear message.

Source: https://www.sqlite.org/wal.html

Status: Confirmed (read in a source).

#### row-layout: Runs belong in an ordinary rowid table, not in a WITHOUT ROWID table

Bytes on disk per row, with 4 KiB pages:

| Body size | rowid table with two unique indexes | WITHOUT ROWID |
|---|---|---|
| 350 bytes | 454 | 480 |
| 730 bytes | 864 | 915 |
| 1,500 bytes | 2,096 | 4,697 |

SQLite's documentation advises WITHOUT ROWID only for rows under about 200 bytes. The proposed unique indexes are on `(user_id, seq)` and `(user_id, id)`.

Source: in-memory test with SQLite 3.53.1; https://www.sqlite.org/withoutrowid.html

Status: Confirmed for the documentation. The measurement is Not re-checked (measured).

#### payload: JSON is fine for run summaries, and only raw key logs justify a binary format

On 350 real typing sessions, the reviewer measured 3.46 bytes per key press in compressed binary columns against 10.1 as compressed JSON. On the same sessions, a record with one entry per press plus the hold time took 2.71 bytes, against 3.46 for separate down and up events, with the same information. The plan adopts one entry per press with key, interval and hold time.

The research's own figures come from a synthetic run of 300 keys. The log was 13,252 bytes as JSON and 2,614 gzipped, against 1,024 bytes as delta-coded columns with deflate at 1 ms resolution (3.4 bytes per key), or 1,285 bytes at 0.1 ms. A summary with per-key values and 60 bigrams was 1,562 bytes as JSON and 726 deflated.

A heavy user's first sync of one full year was estimated at about 2.4 MB. That matches the load model's summaries alone, so raw key logs, at 3 to 4 MB a year, come on top.

Source: local encoding test on synthetic data; reviewer's measurement on 350 sessions of the Aalto dataset

Status: Confirmed, with the real-data figures added by the reviewer (measured).

#### backup: VACUUM INTO is enough as the default backup, and Litestream should stay optional

`VACUUM INTO` writes a consistent, minimal copy of a live database and leaves deleted content out. An interrupted run can leave an incomplete file, so write to a temporary name and rename it when finished.

Litestream v0.5.21 carries a beta badge, wants `busy_timeout=5000` and `wal_autocheckpoint=0`, creates a `_litestream_lock` table and is an 18.7 MB sidecar. It pays off only for installations that cannot accept losing up to a day of server data. In this design the devices also hold copies.

Source: https://www.sqlite.org/lang_vacuum.html ; benbjohnson/litestream README and documentation; registry manifest

Status: Confirmed. The beta badge is Not re-checked (read in a source).

### Accounts and security

The research proposed random 256-bit login tokens of which only the SHA-256 hash is stored, a `__Host-` cookie with `Secure`, `HttpOnly` and `SameSite=Strict`, and login sessions that end after 30 days idle or 180 days in total. Users can list and revoke their devices, and a password reset revokes all login sessions. The public address is one setting that determines cookie flags, passkey domain, trusted origin and HSTS. The plan fixes the cookie prefix and the single address setting; the durations are proposals.

#### plain-http-limits: On a plain-http address of a local network the browser disables passkeys, service workers, Web Locks, crypto.subtle and crypto.randomUUID

Cookies with the `Secure` attribute, and so `__Host-` names, cannot be set there either. localhost is exempt, except that Safari does not send `Secure` cookies to `http://localhost` (WebKit bug 281149). MDN does not restrict `crypto.getRandomValues`, so the research builds client ids from it.

These limits agree with the plan's requirement of HTTPS outside `localhost`.

Source: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts/features_restricted_to_secure_contexts ; https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie ; https://developer.mozilla.org/en-US/docs/Web/API/Crypto

Status: Confirmed for the restricted APIs. The review does not mention the cookie details (read in a source).

#### passkey-domain: Passkeys need a domain name as well as HTTPS, and stop working when the hostname changes

The relying-party id must be a valid domain, so an IP address fails with a `SecurityError` even over HTTPS. Credentials are bound to that id. A passkey must therefore never be a user's only way to log in, and the admin panel warns before the domain is changed.

Source: https://www.w3.org/TR/webauthn-3/

Status: Confirmed (read in a source).

#### webauthn-rs: webauthn-rs 0.6 no longer needs OpenSSL, so passkeys fit a static musl build

It has used RustCrypto since 0.6.0. Version 0.6.3 dates from 2026-12-10 and also clears the origin-check advisory fixed in 0.6.1. Vaultwarden ships 0.6.3, and its lockfile contains no openssl crate.

The library adds 112 crates, so the research puts it behind a cargo feature. Challenge state cannot be serialised unless the feature `danger-allow-state-serialisation` is enabled, so keep it in memory with a short lifetime.

Source: kanidm/webauthn-rs README, webauthn-rs/Cargo.toml [features], webauthn-rs/src/lib.rs:102-104; dani-garcia/vaultwarden Cargo.lock; https://github.com/kanidm/webauthn-rs ; GHSA-22w3-693w-x895

Status: Confirmed (read in a source).

#### argon2: argon2id with 19 MiB, t=2, p=1 is the right default, limited to two hashes at a time

This is one of OWASP's minimum settings (m=19456, t=2, p=1). It took 39.6 ms on the one machine measured, through OpenSSL in Node; 64 MiB, t=3, p=4 took 57.6 ms there.

One hash needs 19 MiB, about as much as the whole idle server is allowed. Eight parallel logins would use 152 MiB, while two permits cap it at 38 MiB. Nothing was measured on a Raspberry Pi, and no published figure for these parameters was found.

The research also proposed hashing again at login when the parameters change, and computing a dummy hash for unknown users.

Source: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html ; local measurement

Status: Confirmed for the parameters. The review does not mention the timings (measured).

#### password-length: NIST requires at least 15 characters when a password is the only factor

SP 800-63B-4 asks for 15 or more characters for a single factor, 8 or more with a second factor, no composition rules, and a mandatory blocklist check. The reviewer noted that the first design adopted neither the length nor the blocklist. The approved plan adopts both, and lets the admin lower the minimum to 8. An installation that does so without a second factor is below the NIST figure.

Source: https://pages.nist.gov/800-63-4/sp800-63b.html

Status: Confirmed (read in a source).

#### first-admin: The first admin should need a one-time secret from the container logs instead of simply being the first visitor

Pocket ID makes the first visitor the admin, so whoever reaches the URL first owns the server. Portainer prints a setup token in its logs, and Jenkins prints its initial password there.

Source: pocket-id/pocket-id backend/internal/usersignup/service.go (SignUpInitialAdmin); https://docs.portainer.io/start/install-ce/server/setup ; https://www.jenkins.io/doc/book/installing/linux/

Status: Confirmed (read in a source).

#### token-table: One table can hold bootstrap, invite and reset tokens, and a single SQL statement redeems them atomically

```sql
UPDATE token SET uses=uses+1
WHERE hash=? AND kind=? AND revoked_at IS NULL AND expires_at>? AND uses<max_uses
RETURNING role
```

In the test an invite with `max_uses=2` was accepted twice and refused the third time, and an expired one was refused. A `NULL` in `max_uses` is also refused, so an unlimited invite needs its own value.

Pocket ID stores the same fields: hash only, a 4-character prefix, expiry, usage limit, usage count and groups. The research redeems the token by POST, in the same transaction that creates the user.

Source: in-memory test with SQLite 3.53.1; pocket-id/pocket-id backend/internal/usersignup/models.go

Status: Confirmed. The reviewer repeated the test (measured).

#### reset-and-limits: Password reset without e-mail and in-memory rate limits both have working precedents

Pocket ID has a container command that prints a login link valid for one hour. Its limits are per IP address, with IPv6 grouped by /64:

| Action | Rate | Burst |
|---|---|---|
| Signup | 2 per minute | 10 |
| Passkey login | one per 5 s | 10 |
| One-time tokens | one per 10 s | 5 |
| API | 100 per second | 300 |

These are Pocket ID's values, not chosen values for Battuta. The research adds that forwarded address headers must be accepted only from configured proxies.

Source: pocket-id/pocket-id backend/internal/cmds/one_time_access_token.go and middleware/rate_limit.go

Status: Not re-checked (read in a source).

#### csrf: A header check can replace CSRF tokens, provided that writes also require a JSON content type

tower-http 0.7 has `CsrfLayer`, a port of Go 1.25's `CrossOriginProtection`. Safe methods pass, `Sec-Fetch-Site` must be `same-origin` or `none`, and otherwise `Origin` must match `Host`. It also lets through requests that carry neither `Sec-Fetch-Site` nor `Origin`, so the required JSON content type is not optional.

Browsers send Sec-Fetch headers only to trustworthy URLs, so on a plain-http address the `Origin` check does the work. The reverse proxy must forward `Host` and `Origin` unchanged.

Source: tower-rs/tower-http 0.7 src/csrf/mod.rs; https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html

Status: Confirmed, with the condition added by the reviewer (read in a source).

### Sync

The research specified this protocol for `POST /api/sync`. The approved plan adopts its main rules; the details below come from the research.

1. The request carries the device, a boot id, a cursor, runs and settings. The reply carries the boot id, the server time, the new cursor, a flag for more pages, the changed rows and the stored version of each pushed setting.
2. Runs have UUIDv7 ids made by the client, and inserting one twice does nothing. A deletion is a marker that gets a new sequence number, drops the body and always wins.
3. The server assigns a per-user sequence number inside the write transaction. The cursor never passes a row cut off by the page limit.
4. A run leaves the local queue only when it comes back in a pulled page.
5. For each setting the latest pair of edit time and device wins. The client corrects its clock with the server time and always stamps later than the version it replaces. The server clamps the time to its own clock. Some settings, such as the keyboard layout, are per device.
6. The server creates a new boot id at every start. When it differs, the client sends the count and an XOR of 64-bit hashes of (id, deleted) for the rows it has seen. On a match it continues. Otherwise it restarts from cursor 0 and pushes what the server lacks. The server also returns all settings, so that differing ones are sent again.
7. A batch holds at most 200 runs or 1 MiB.
8. Progress is recomputed from the runs and never synced as a counter.
9. A 401 reply must never clear the local queue. When an account is deleted, the hashes of its login sessions are kept for 30 days, so that other devices get a 410 reply and erase their local data. The ids of deleted users are recorded in a small file beside the database and applied again at startup, so that an old backup cannot bring an account back.

#### sync-test: The proposed sync protocol converged without loss in 20,000 of 20,000 random trials

Each trial had 2 to 4 devices, clock errors between -365 and +730 days, 25% lost responses, and deletions. In total there were 26,954 server restarts and 10,790 unannounced database restores.

No run was lost, no deleted run came back, no setting stayed dated in the future, and a final edit always reached every device. After a restart the cheap digest check was enough 46,366 times, and 23,145 full re-syncs were needed.

This is a Python and SQLite model, not the real implementation. The reviewer did not have the model code and could not repeat the trials.

Source: local property test, seeds 4242 (6,000 trials), 777 (6,000) and 31337 (8,000), all 100% converged

Status: Not re-checked (measured).

#### sync-ablation: Four rules of the sync protocol are necessary, because leaving one out lost data or broke convergence in the tests

1. Detect a restored backup. Without this rule only 2,485 of 3,000 trials converged, 2,123 runs were lost and 94 deleted runs came back.
2. Clamp setting timestamps to the server clock. Without it 2,620 settings stayed dated in the future.
3. Remove a run from the local queue only when it comes back from the server, not when the push is acknowledged. Otherwise 54 runs were lost in 4,000 trials.
4. Use a non-linear hash in the digest. With CRC32 combined by XOR, one deletion was missed per 6,000 trials with both seeds.

Source: local property tests with one rule removed or weakened at a time

Status: Not re-checked (measured).

#### sync-cursor: Count and digest of the runs are not enough to notice a restored backup

They miss a backup that lost only purchases, settings or official tests. Worse, a browser whose cursor was given before the restore skips the facts that others store after it, if they get the same sequence numbers again. Random stories on the real server found both, together with a setting confirmed by one answer and lost by a restore before the next.

So the sequence follows the time in milliseconds, which makes numbers unique across a restore, and the server recognises only cursors that one of its facts has or had. And a setting, like a run, leaves the outbox only when it comes back.

Source: `server/src/sync/tests.rs`, two devices with clocks up to three hours wrong, lost answers, restored backups, erasures and seven facts to a page: 3 of about 1,700 stories failed before the last change, none of 3,000 after it. Without the check of the cursor, or with a sequence that grows by one, they fail within the 60 that run in CI. Then 450 stories with the real store of the browser and the real server over HTTP, which was also killed and restarted: they agreed at the end, once official tests were dated after a `reset` whose clock ran ahead

Status: Confirmed (measured, December 2026).

#### sync-latest: A browser that is between two pages needs one number more

It has passed over the old place of a setting that somebody changes at that moment. If an older backup comes back then, the setting is at that place again, and the cursor is a place of the backup too: nobody notices, and the browser keeps an old value for ever. So it also says how far the server was when it gave the cursor.

The same stories showed that a `drop` has to outlive a `reset`: a run typed later from that text, on a device that knew neither, kept its words on the server and not in the browsers.

Source: `web/src/store/stories.ts`: 2 of 60,000 random stories failed before, none of 600,000 after. 20,000 of them run in CI

Status: Confirmed (measured, December 2026).

#### sync-speed: One new run takes 2 ms for a person with 20,000 of them

| Request | Time |
| --- | --- |
| one new run | 1.8 ms, 3.4 ms at worst out of 200 |
| nothing new | 1 ms |
| everything on a new device: 41 pages, 10 MB | 0.7 s |
| export, 63 MB with the key logs | 1.2 s, first byte after 23 ms |
| `erase` of all the key logs, until they are off the disk | 0.4 s |

The process never held more than 21 MB of memory. The file was 97 MB, with 60 words in each run.

Source: local test over HTTP on a desktop computer that was busy with other work, release build without link-time optimisation

Status: Confirmed on one computer. A Raspberry Pi will be slower.

#### safari-eviction: Safari can delete local data that was never synced after 7 days of Safari use without interaction on the site

This covers IndexedDB and service workers. Web apps added to the home screen are exempt. The client should push after every run and suggest installation on iOS. The first version said "7 days without a visit"; the reviewer made the condition precise.

Source: https://webkit.org/tracking-prevention/

Status: Confirmed, with the condition made precise (read in a source).

#### flush: The local queue should be flushed with fetch keepalive when the page is hidden, and Background Sync is not an option

The 64 KiB limit covers all keepalive request bodies in flight together, and beyond it fetch returns a network error. A full 1 MiB batch must therefore never be sent this way. Background Sync exists only in Chromium browsers.

Source: https://fetch.spec.whatwg.org/ ; MDN browser-compat-data, SyncManager

Status: Confirmed for the keepalive limit. The review does not mention Background Sync (read in a source).

## Parameters

"Provisional" means the value was proposed by the research or is waiting for a measurement. "Decided" means it is in the approved plan. "Fixed" means an external constraint.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Image size limit, compressed | 12 | MB | own-size-estimate | Decided |
| Idle memory limit | 20 | MB | own-size-estimate | Decided |
| Minimum SQLite version | 3.54.0 | version | sqlite-version-floor | Decided |
| Minimum serde_json version | 1.0.157 | version | advisories | Decided |
| Minimum tokio version | 1.54.1 | version | advisories | Decided |
| Minimum webauthn-rs version | 0.6.3 | version | advisories, webauthn-rs | Decided |
| Minimum age of a new crate version | 7 | days | supply-chain | Decided |
| Container user id | 65532 | user id | temp-dir | Decided |
| `SQLITE_TMPDIR` | on the `/data` volume | path | temp-dir | Decided |
| `TS_RS_LARGE_INT` | number | setting | api-types | Provisional, needed to avoid `bigint` |
| Brotli quality for static files | 11 | level | compression | Provisional |
| Cache time of hashed assets | 31,536,000 | s | recommendation only | Provisional |
| `busy_timeout` | 5000 | ms | recommendation only | Provisional |
| `synchronous` | NORMAL | setting | recommendation only | Provisional |
| Raw key log retention | none, until the user deletes | | payload | Decided |
| Raw key log size | about 3 | bytes per press | payload | Estimate, 2.71 measured by the reviewer |
| argon2id memory | 19,456 | KiB | argon2 | Provisional until tested on slow hardware |
| argon2id iterations | 2 | count | argon2 | Provisional, as above |
| argon2id parallelism | 1 | count | argon2 | Provisional, as above |
| Parallel password hashes | 2 | count | argon2 | Decided |
| Default minimum password length | 15 | characters | password-length | Decided |
| Lowest minimum an admin can set | 8 | characters | password-length | Decided |
| Reset link lifetime | 24 | hours | reset-and-limits | Decided |
| Login token size | 256 | bits | recommendation only | Decided |
| Login session, idle limit | 90 | days | recommendation only | Decided. The research suggested 30 |
| Login session, absolute limit | none; the cookie lasts a year | | recommendation only | Decided. The research suggested 180 days |
| Failures before a wait, for each name | 5 | count | reset-and-limits | Decided. Then 2 s, doubled at each failure, up to 60 s |
| Failures before a wait, for each address | 20 | count | reset-and-limits | Decided. Same waits; one failure is forgotten every minute |
| Token prefix kept for display | 4 | characters | token-table | Provisional |
| Rate limit grouping for IPv6 | /64 | prefix | reset-and-limits | Decided |
| Sync batch, runs | 200 | runs | recommendation only | Provisional |
| Sync answer, facts | 500 | facts | sync-speed | Decided |
| Sync batch, size | 1 | MiB | flush | Provisional |
| Keepalive bodies in flight | 64 | KiB | flush | Fixed by the fetch specification |
| Hash in the sync digest | 32, non-linear | bits | sync-ablation, sync-cursor | Decided |
| Hashes of deleted accounts' login sessions | 30 | days | recommendation only | Provisional |

## Options discarded

- **Go with ncruces SQLite.** It is the runner-up, not a rejected design. It has far fewer dependencies and faster builds, but higher idle memory and a larger binary. The research advises keeping the HTTP contract, the SQL schema and the client build independent of the server language, so that a switch touches only the server.
- **Node 26 with Hono 5.** Base images of 61 to 63 MB on amd64, 53 to 77 MiB of memory measured on Node 24, and 54 Hono advisories since 2025. It has the largest contributor pool and very few packages.
- **Bun.** Base images of 82 to 88 MB on amd64, and an ahead-of-time compiler that was 6 days old. The research suggests looking again in 6 to 12 months.
- **Elysia 2, PocketBase and Turso.** Elysia 2 is a release candidate. PocketBase left GitHub and is before 1.0. Turso is before 1.0.
- **PostgreSQL.** A second service, 123 MB and major-version migrations, for about 0.3 writes per second.
- **sqlx.** 60 more crates than rusqlite, and an async pool gains nothing with a single writer.
- **A CRDT library.** Runs are only ever appended, and each setting is a single value.
- **An empty scratch image.** It has no temp directory for SQLite.
- **WITHOUT ROWID for runs.** It took more space at every size tested.
- **`.zst` static files.** Larger than brotli on every file tested.
- **tower-http's ServeDir.** Its encoding preference and ETag do not suit embedded, precompressed files.
- **utoipa with openapi-typescript, and specta.** The first does not support TypeScript 7, the second is a release candidate.
- **Litestream by default.** An extra sidecar that pays off only where losing up to a day of server data is unacceptable; the devices also hold copies.
- **Raw key logs deleted after 90 days.** This was the research's suggestion. The project keeps them without expiry because all metrics are recomputed from them, and the user can delete them.
- **Plain http on a home network as a supported mode.** This was also suggested. The project requires HTTPS except on `localhost`.
- **COOP and COEP for finer timers.** Keyboard input is much coarser than the timers they would unlock.
- **Making the first visitor the admin.** Whoever arrives first would own the server.
- **Background Sync.** Available only in Chromium browsers.
- **E-mail for invites and resets.** Links created by the admin replace it. Login through an external identity provider (OIDC) was suggested for later and is not in the approved plan.

## Risks and open points

**To measure**

- Image size and idle memory of our own server are estimates until the skeleton is built.
- The time of an argon2id hash on a Raspberry Pi is unknown. The research suggests reviewing the parameters if a login takes more than 1 s there.
- Release builds with link-time optimisation and one codegen unit have no measured duration. Building on a Raspberry Pi or a 1 GB server may be slow or run out of memory, so self-hosters should pull the published image.
- Dependency counts should be confirmed with `cargo tree` once a `Cargo.toml` exists.

**To decide**

- Where the key log is stored. The plan puts runs and their log in one `run` table, and the row-layout test covers bodies only up to 1,500 bytes.
- How many backups are kept, and for how long. Backups contain deleted accounts until they are rotated out, and the privacy notice has to state that time.
- How long the audit log is kept. The research suggested 180 days.
- Whether password users can have a second factor.
- How service worker updates are handled after an upgrade.
- Whether the server refuses to start on NFS or SMB, as the research recommends.

**Known limits**

- axum 0.8.9 has no header timeout, and 0.9 will bring breaking changes. A server exposed without a reverse proxy is open to slow-header attacks.
- Up to 284 crates, with build scripts that run during the build, are a supply chain risk. The publish delay, locked versions and `cargo-deny` reduce it but do not remove it.
- rusqlite had 12 breaking release series in two years, so expect regular small upgrades.
- Changing the domain invalidates every passkey.
- After a restored backup the devices refill the server, but anything that no device still holds is lost.
- Safari may delete local data that was never synced.
- WAL mode on a network volume can corrupt the database.
- Safari does not send `Secure` cookies to `http://localhost`, so logging in with Safari against a local development server may not work with a `__Host-` cookie.
- Metrics are computed in the browser and can be forged. The server recomputes official tests and rejects inconsistent logs, but a credible simulation can still deceive it. An admin can remove a leaderboard entry.
