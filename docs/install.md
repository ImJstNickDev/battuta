# Install

Battuta is one container with one volume. It serves the web app and the API on port 8080, and expects a reverse proxy with HTTPS in front.

HTTPS is not optional: passkeys and secure cookies only work with it. The one exception is `http://localhost`, for trying things out on your own machine.

## Start

1. Put [`compose.yml`](../compose.yml) and a copy of [`.env.example`](../.env.example), renamed to `.env`, in a folder.
2. Fill in `.env`.
3. Run `docker compose up -d`.

4. Create the owner, who administers the installation. The log has a line with the address to open and a token to type there: `docker compose logs battuta`. Only whoever can read that log can become the owner.

The token works once, and lasts until it is used. To see it again:

```sh
docker compose exec battuta /battuta setup-token
```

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

## First start

Whoever opens the address first must not become the owner by chance. So the server writes a secret token in its log, and asks for it before it creates the owner:

```sh
docker compose logs battuta
```

If it is no longer there, this prints it again:

```sh
docker compose exec battuta /battuta setup-token
```

Everybody else joins with an invite, made in the administration.

Nobody can change the password of the owner from the administration. If you lose it, make a link from the command line. It works once, within 24 hours:

```sh
docker compose exec battuta /battuta reset-link <name>
```

## Nginx Proxy Manager

Add a proxy host with these values:

- Scheme `http`, forward host `battuta`, forward port `8080`.
- **Cache Assets: off.** It removes the cache headers Battuta sends, and pages load slower.
- **Websockets Support: on.** Live races need it: without it nobody gets into a room.
- In the SSL tab: a certificate, Force SSL, HTTP/2 support and HSTS.

Proxy and Battuta must share a Docker network: that is `PROXY_NETWORK`.

Battuta slows down whoever guesses passwords from one address. It takes that address from the last entry of `X-Forwarded-For`, and only when the request comes from a private network, as the one of Docker is. If another proxy stands in front of this one, let this one restore the real address, or everybody will share one limit.

## Forgotten passwords

There is no e-mail. An administrator makes a link in the administration pages, or on the server, also while Battuta is running:

```sh
docker compose exec battuta /battuta reset-link Ada
```

The link works once, for 24 hours, and closes every session of that person. It also works for the owner.

## Reminders

People can ask for a reminder at the hour they like. Then, and only then, the server calls the notification service of their browser: `fcm.googleapis.com` (`jmt17.google.com` for test versions of Chrome), `*.push.services.mozilla.com`, `*.push.apple.com` or `*.notify.windows.com`, on port 443. If a firewall stops outgoing requests, let these through. The message is empty: those services learn that a browser has a reminder from your address, and nothing else. Apple only accepts them from an address with HTTPS.

## Data

Everything is in one Docker volume, called `battuta-data` in `compose.yml`. To use a folder of the host instead:

1. Create it and give it to user 65532, which the container runs as: `mkdir data && sudo chown 65532:65532 data`.
2. In `compose.yml`, replace `battuta-data:/data` with `./data:/data`.

Keep it on a local disk. SQLite can corrupt its file on network drives, so Battuta refuses to start on NFS and SMB.

## Backups

Battuta copies its database every night at three in the morning, UTC, into the folder `backup` of the volume. If it was off at that hour, it does so soon after the next start. Every copy is read again from beginning to end before it counts.

| Copies | How long they stay |
| --- | --- |
| Of the night | One for each of the last seven days, and one for each of the last four weeks |
| Made by hand, before an upgrade, before a restore | The last four of each kind, for at most four weeks |

To make one now, press the button in the administration, or run:

```sh
docker compose exec battuta /battuta backup
```

**Keep a copy somewhere else too**: these are on the same disk as the database. The owner can download them from the administration. A script can do the same:

```sh
docker compose exec -T battuta /battuta backup - > battuta.db
```

A backup holds everything about everybody, except passwords and links, which are there only in a form that nobody can read back. Keep it as you would keep the database. Whoever erases their account leaves the copies too when these are gone, after about four weeks. A copy that you keep elsewhere is yours to delete.

## Restore

The server has to be stopped, so that nobody writes meanwhile.

```sh
docker compose stop
docker compose run --rm battuta restore battuta-2026-12-25-030000-night.db
docker compose up -d
```

The names are in the administration, and in the folder `backup`. For a file that is not there, such as one you downloaded, use this second line instead:

```sh
docker compose run --rm -T battuta restore - < battuta.db
```

- A file that is damaged, or not from Battuta, is refused, and nothing changes.
- The database that was there before goes into `backup`, with a name that ends in `-restore.db`. If it was too damaged for a proper copy, it goes there as it is, and its name ends in `-damaged.db`.
- If the power goes in the middle, the next start finds either the old database or the new one, whole.
- What people typed after the copy was made comes back from their browsers, when they next open Battuta.
- Links for a new password that were still open stop working: make new ones.
- Whatever was closed after the copy was made is open again: people who were erased or suspended, administrators who no longer were, old passwords, invites, devices. Look at those pages after a restore.

## Upgrade

Change `BATTUTA_VERSION`, then:

```sh
docker compose pull && docker compose up -d
```

When a release changes the database, Battuta first makes a backup, with a name that ends in `-upgrade.db`.

## Go back to an older release

A release never opens a database made by a newer one. To go back, restore the copy made before the upgrade: whatever was saved on the server after it is lost, except what the browsers still have.

1. `docker compose stop`
2. `docker compose run --rm battuta restore <name>`, with the name that ends in `-upgrade.db`. Do this before you change the version: older releases may not have this command.
3. Set the old `BATTUTA_VERSION` in `.env`.
4. `docker compose up -d`
