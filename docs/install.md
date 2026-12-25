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

Battuta slows down whoever guesses passwords from one address. It takes that address from the last entry of `X-Forwarded-For`, and only when the request comes from a private network, as the one of Docker is. If another proxy stands in front of this one, let this one restore the real address, or everybody will share one limit. The log of Battuta says so when it slows down an address of a private network. A browser in which somebody has signed in before has a count of its own, so strangers who guess do not keep people out of it.

### Visitors over IPv6

A Docker network has no IPv6 unless somebody asks for it. If your domain has an `AAAA` record, Docker then hands every such visitor to the proxy with one address of its own, such as `172.18.0.1`, and they all share one limit. Look for that address in the log of the proxy. If it is there, either remove the `AAAA` record, or give the network of the proxy IPv6: `enable_ipv6: true` in its `compose.yml`.

### More than one Battuta

On one proxy network every installation answers to the name `battuta`, and the proxy would reach now one and now the other. Forward to the name of the container instead, such as `school-battuta-1` for the one in the folder `school`.

## Forgotten passwords

There is no e-mail. An administrator makes a link in the administration pages, or on the server, also while Battuta is running:

```sh
docker compose exec battuta /battuta reset-link Ada
```

The link works once, for 24 hours, closes every session of that person and removes their passkeys. It also works for the owner.

Whoever has the link chooses the password, so an administrator could use it before the person does. For a month Battuta tells that person that a link was used, when, and who had made it. Somebody whose password came from another administrator cannot become an administrator until the owner has made them a new link.

If an administrator turns out not to be trustworthy, suspending them closes their sessions and their links, but they may still know a password that they gave to somebody. The audit has a line, `reset_link`, for each link that they made: make new ones for those people.

Suspending somebody does not close the invite with which they came. If it still works, revoke it too, or they can come back with another name.

## Reminders

People can ask for a reminder at the hour they like. Then, and only then, the server calls the notification service of their browser: `fcm.googleapis.com` (`jmt17.google.com` for test versions of Chrome), `*.push.services.mozilla.com`, `*.push.apple.com` or `*.notify.windows.com`, on port 443. If a firewall stops outgoing requests, let these through. The message is empty: those services learn that a browser has a reminder from your address, and nothing else. Apple only accepts them from an address with HTTPS.

## Data

Everything is in one Docker volume, called `battuta-data` in `compose.yml`. To use a folder of the host instead:

1. Create it and give it to user 65532, which the container runs as: `mkdir data && sudo chown 65532:65532 data`.
2. In `compose.yml`, replace `battuta-data:/data` with `./data:/data`.

Only the user of the container reads what is in it: a backup program on the host has to run as root, or as user 65532.

Docker puts the name of the folder with `compose.yml` in front of the name of the volume: in the folder `battuta` it is `battuta_battuta-data`. To rename or move that folder, run `docker compose down` first, then add a line to `.env` with the old name, `COMPOSE_PROJECT_NAME=battuta`, or the next start will find an empty volume. `docker compose down -v` deletes the volume, with all the backups in it.

Keep it on a local disk. SQLite can corrupt its file on network drives, so Battuta refuses to start on NFS and SMB.

## Backups

Battuta copies its database every night at three in the morning, UTC, into the folder `backup` of the volume. If it was off at that hour, it does so soon after the next start. Every copy is read again from beginning to end before it counts.

| Copies | How long they stay |
| --- | --- |
| Of the night | One for each of the last seven days, and one for each of the last four weeks |
| Made by hand, before an upgrade, before a restore | The last four of each kind, for at most four weeks |

A copy with a date in the future comes from a clock that was wrong: it goes once there are seven nights with the right one.

To make one now, press the button in the administration, or run:

```sh
docker compose exec battuta /battuta backup
```

**Keep a copy somewhere else too**: these are on the same disk as the database. The owner can download them from the administration. A script can do the same:

```sh
docker compose exec -T battuta /battuta backup - > battuta.db
```

A backup holds everything about everybody, except passwords and links, which are there only in a form that nobody can read back. Keep it as you would keep the database. Whoever erases their account leaves the copies too when these are gone, after about four weeks. Their name stays in the audit for half a year. A copy that you keep elsewhere is yours to delete.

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
- Whoever joined after the copy was made is not in it: they need a new invite, and what they typed does not come back.
- Links for a new password that were still open stop working: make new ones.
- Whatever was closed after the copy was made is open again: people who were erased or suspended, administrators who no longer were, old passwords, invites, devices. Look at those pages after a restore.

## Upgrade

To hear of new releases, some of which repair faults that matter: on the page of the repository, Watch, Custom, Releases.

Change `BATTUTA_VERSION`, then:

```sh
docker compose pull && docker compose up -d
```

Every image is signed by the workflow that built it. To check that yours comes from this repository, with the [GitHub CLI](https://cli.github.com):

```sh
gh attestation verify oci://ghcr.io/imjstnickdev/battuta:0.1.0 --repo ImJstNickDev/battuta
```

A tag can be moved, a digest cannot. To run exactly what you have checked, write the digest after the version in `.env`: `BATTUTA_VERSION=0.1.0@sha256:…`.

When a release changes the database, Battuta first makes a backup, with a name that ends in `-upgrade.db`.

## Go back to an older release

A release never opens a database made by a newer one. To go back, restore the copy made before the upgrade: whatever was saved on the server after it is lost, except what the browsers still have.

1. `docker compose stop`
2. `docker compose run --rm battuta restore <name>`, with the name that ends in `-upgrade.db`. Do this before you change the version: older releases may not have this command.
3. Set the old `BATTUTA_VERSION` in `.env`.
4. `docker compose up -d`
