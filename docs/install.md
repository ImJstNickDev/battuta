# Install

Battuta is one container with one volume. It serves the web app and the API on port 8080, and expects a reverse proxy with HTTPS in front.

HTTPS is not optional: passkeys and secure cookies only work with it. The one exception is `http://localhost`, for trying things out on your own machine.

## Start

1. Put [`compose.yml`](../compose.yml) and a copy of [`.env.example`](../.env.example), renamed to `.env`, in a folder.
2. Fill in `.env`.
3. Run `docker compose up -d`.

| Variable | Meaning |
| --- | --- |
| `BATTUTA_VERSION` | Release to run, such as `0.1.0` |
| `BATTUTA_URL` | Address people open, such as `https://battuta.example.com`. No path after the domain |
| `PROXY_NETWORK` | Docker network shared with the proxy |

These have a default inside the image and rarely need a change:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BATTUTA_LISTEN` | `0.0.0.0:8080` | Address and port inside the container |
| `BATTUTA_DATA` | `/data` | Folder of the database |
| `BATTUTA_LOG` | `info` | `error`, `warn`, `info`, `debug` or `trace` |

To change one of them, add it under `environment` in `compose.yml`: that file passes only `BATTUTA_URL` from `.env` to the container.

## Nginx Proxy Manager

Add a proxy host with these values:

- Scheme `http`, forward host `battuta`, forward port `8080`.
- **Cache Assets: off.** It removes the cache headers Battuta sends, and pages load slower.
- In the SSL tab: a certificate, Force SSL, HTTP/2 support and HSTS.

Proxy and Battuta must share a Docker network: that is `PROXY_NETWORK`.

## Data

Everything is in one Docker volume, called `battuta-data` in `compose.yml`. To use a folder of the host instead:

1. Create it and give it to user 65532, which the container runs as: `mkdir data && sudo chown 65532:65532 data`.
2. In `compose.yml`, replace `battuta-data:/data` with `./data:/data`.

Keep it on a local disk. SQLite can corrupt its file on network drives, so Battuta refuses to start on NFS and SMB.

## Upgrade

Change `BATTUTA_VERSION`, then:

```sh
docker compose pull && docker compose up -d
```

When a release changes the database, Battuta first writes a copy to `/data/backup`, named after the version it had, such as `before-upgrade-from-1.db`.

## Go back to an older release

A release never opens a database made by a newer one. To go back, put that copy in its place: whatever was saved after the upgrade is lost. The image has no shell, so a second container does the work.

```sh
docker compose stop
docker run --rm --volumes-from "$(docker compose ps --all --quiet battuta)" alpine sh -c '
  cd /data &&
  cp backup/before-upgrade-from-1.db battuta.db &&
  rm -f battuta.db-wal battuta.db-shm &&
  chown 65532:65532 battuta.db'
```

Do not leave out the two files it removes: they hold the latest changes, and SQLite would write them over the copy. Then set the old `BATTUTA_VERSION` and run `docker compose up -d`.
