# 1. The web app. pnpm downloads the Node.js version named in package.json.
FROM --platform=$BUILDPLATFORM ghcr.io/pnpm/pnpm:12@sha256:3124aecab7198bf53e203bad0cb9bb21e07840bffaad6482737bc7ec28c4a448 AS web
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/
COPY tools/package.json tools/
# No cache mount for the pnpm store: Node.js lives there, and the next steps need it.
RUN pnpm install --frozen-lockfile --filter @battuta/web
COPY tools tools
COPY content content
COPY shared shared
COPY web web
RUN pnpm --filter @battuta/web build

# 2. The server, with the web app inside. Alpine builds a fully static binary.
FROM rust:1-alpine@sha256:1906bb6dd3d6de828a5b0707f06fb35c1f1de4e79c3bceb0193df54e7caa6d32 AS server
WORKDIR /src
COPY .cargo .cargo
COPY Cargo.toml Cargo.lock ./
COPY content content
COPY shared shared
COPY server server
COPY --from=web /src/web/dist web/dist
ARG TARGETARCH
# Files taken from the build cache keep their old dates, and Cargo would then
# trust what it built before from newer ones: `touch` makes it look again.
RUN --mount=type=cache,id=battuta-cargo,target=/usr/local/cargo/registry \
    --mount=type=cache,id=battuta-target-$TARGETARCH,target=/src/target \
    find server web/dist -exec touch {} + \
    && BATTUTA_REQUIRE_WEB=1 cargo build --release --locked --package battuta \
    && install -D target/release/battuta /out/battuta \
    && mkdir /out/data

# 3. Only the binary: no shell, no package manager, not root.
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=server /out/battuta /battuta
# A new volume takes the owner of this folder, so the server can write to it.
COPY --from=server --chown=65532:65532 /out/data /data
# The rest of the file system may be read-only, so SQLite's temporary files go here too.
ENV BATTUTA_DATA=/data SQLITE_TMPDIR=/data
EXPOSE 8080
# An upgrade can write the whole database again, and on a slow disk that takes minutes. The start is
# over at the first answer.
HEALTHCHECK --interval=30s --timeout=3s --start-period=1h --retries=3 CMD ["/battuta", "health"]
ENTRYPOINT ["/battuta"]
