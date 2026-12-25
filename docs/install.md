# Install

Battuta is one container with one volume. It serves the web app and the API on port 8080, and expects a reverse proxy with HTTPS in front. HTTPS is required: passkeys and secure cookies do not work without it.

You need Docker with Compose, a domain that points to your server, and a reverse proxy in Docker. This guide uses [Nginx Proxy Manager](https://nginxproxymanager.com); any other one does the same with [these headers](#another-proxy).

Only want to have a look? `http://localhost` works without HTTPS: the [README](../README.md#try-it) has one command for your own computer.

## Start

1. Make a folder on the server, with [`compose.yml`](../compose.yml) and [`.env.example`](../.env.example) in it, the second one under the name `.env`:

   ```sh
   mkdir battuta && cd battuta
   curl -O https://raw.githubusercontent.com/ImJstNickDev/battuta/main/compose.yml
   curl -o .env https://raw.githubusercontent.com/ImJstNickDev/battuta/main/.env.example
   ```

2. Write your values in `.env`:

   | Variable | Meaning |
   | --- | --- |
   | `BATTUTA_VERSION` | [Release](https://github.com/ImJstNickDev/battuta/releases) to run, such as `0.9.0` |
   | `BATTUTA_URL` | Address people open, such as `https://battuta.example.com`. No path after the domain |
   | `PROXY_NETWORK` | Docker network of the proxy: `docker network ls` lists them. If Nginx Proxy Manager is in a folder called `npm`, it is `npm_default` |

3. Start it. Every command of this guide is for this folder:

   ```sh
   docker compose up -d
   ```

4. In Nginx Proxy Manager, add a proxy host for your domain:

   - Scheme `http`, forward host `battuta`, forward port `8080`.
   - **Cache Assets: off.** It removes the cache headers Battuta sends, and pages load slower.
   - **Websockets Support: on.** Live races need it: without it nobody gets into a room.
   - In the SSL tab: a certificate, Force SSL, HTTP/2 support and HSTS.

5. Open the address. The page asks for a token, so that only somebody who can read the log of the server becomes the owner. This shows it:

   ```sh
   docker compose logs battuta
   ```

   It works once, and lasts until it is used. If the log no longer has it, this prints it again:

   ```sh
   docker compose exec battuta /battuta setup-token
   ```

Everybody else joins with an invite, which you make in **Admin**. That link is at the top of the first questions. After them, it is in **Settings, Your account**.

### When it does not open

| What you see | Why |
| --- | --- |
| `network … declared as external, but could not be found` | `PROXY_NETWORK` in `.env` is not the name of a network |
| 502 in the browser | The proxy does not reach Battuta. `docker compose ps` says whether it runs; if it does, the two are not on the same network |
| 502 right after an upgrade | Battuta may still be [writing its database](#upgrade). `docker compose logs battuta` says `ready` when it has finished |
| `restarting` in `docker compose ps` | The last line of `docker compose logs battuta` says what is wrong |
| The page opens, but takes neither the token nor a password | The address in the browser is not the one in `BATTUTA_URL` |

### Other settings

These have a default inside the image and rarely need a change:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BATTUTA_LISTEN` | `0.0.0.0:8080` | Address and port inside the container |
| `BATTUTA_DATA` | `/data` | Folder of the database |
| `BATTUTA_LOG` | `info` | `error`, `warn`, `info`, `debug` or `trace` |

To change one of them, add it under `environment` in `compose.yml`: that file passes only `BATTUTA_URL` from `.env` to the container.

## The proxy

Battuta limits the password attempts from each IP address, and keeps the addresses only in memory. The proxy may write them in its own log: how long they stay there is up to you. Battuta takes that address from the last entry of `X-Forwarded-For`, and only when the request comes from a private network, such as the one of Docker. Do not publish the port of Battuta beside the proxy: whoever reaches it from a private network can write any address in that header. If there is another proxy in front of this one, configure this one to restore the real address, or everybody will share one limit. When Battuta limits an address of a private network, its log says so. A browser in which somebody has signed in before has a limit of its own.

### Another proxy

It has to forward to `battuta:8080` over HTTP/1.1, pass `X-Forwarded-For` with the address of the visitor as its last entry, pass `Upgrade` and `Connection` for the live races, and let requests of 2 MB through.

### Visitors over IPv6

A Docker network has no IPv6 unless somebody asks for it. If your domain has an `AAAA` record, Docker then hands every such visitor to the proxy with one address of its own, such as `172.18.0.1`, and they all share one limit. Look for that address in the log of the proxy. If it is there, either remove the `AAAA` record, or give the network of the proxy IPv6: `enable_ipv6: true` in its `compose.yml`.

### More than one Battuta

On one proxy network every installation answers to the name `battuta`, and the proxy would reach now one and now the other. Forward to the name of the container instead, such as `school-battuta-1` for the one in the folder `school`.

## Forgotten passwords

Battuta sends no e-mail. An admin makes a link on the **People** page. For the owner, or when no admin can sign in, make it on the server, also while Battuta is running:

```sh
docker compose exec battuta /battuta reset-link Ada
```

The link works once, for 24 hours. Using it closes every session of that person and removes their passkeys.

Whoever has the link chooses the password, so an admin could use it before the person does. Whoever uses it can read everything in the account. For a month Battuta tells that person that a link was used, when, and who made it, and opens that page when they sign in again. Somebody whose password came from another admin's link cannot become an admin until they have used a new one made by the owner.

Suspending an admin closes their sessions, their links and their invites, but they may still know a password that they gave to somebody. The **Log** page has a line for each link that they made. Make new ones for those people.

Suspending or deleting somebody does not close the invite with which they joined. If it is still open, the page says so. Revoke it too, or they can join again with another name.

## Reminders

People can ask for a reminder at the hour they like. Then, and only then, the server calls the notification service of their browser: `fcm.googleapis.com` (`jmt17.google.com` for test versions of Chrome), `*.push.services.mozilla.com`, `*.push.apple.com` or `*.notify.windows.com`, on port 443. If a firewall stops outgoing requests, let these through. The message is empty: those services learn that a browser has a reminder from your address, and nothing else. Apple only accepts them from an address with HTTPS.

## Changing the address

The data stays, but passkeys, installed apps and links belong to the old address. Tell everybody some days before:

- **Open Battuta once more at the old address, online.** Exercises done offline are only in that browser until then. Whoever plays without an account has all of them there, and needs an invite, used in that same browser.
- **Know your password.** No passkey works at the new address: everybody signs in with the password, then makes new passkeys in **Settings, Your account**. For a forgotten password, [make a link](#forgotten-passwords) after the change.
- **Install the app again.** The one on the phone or computer stays at the old address, and so do its reminders: delete it, then choose the hour again at the new one. If the old reminders still arrive, **Sign out all the others**, in **Settings, Your account**, stops them.
- **Links have the address in them.** Make new invites, links for a password and links to a challenge.

Then point the new domain to your server, add it to the proxy with its certificate, change `BATTUTA_URL` in `.env`, and run `docker compose up -d`. From then on nobody can sign in at the old address.

## Privacy

If you give accounts to people outside your family, you answer for their data. [privacy.md](privacy.md) has a notice to fill in, in English and in Italian.

## Data

Everything is in one Docker volume, called `battuta-data` in `compose.yml`. To use a folder of the host instead:

1. Create it and give it to user 65532, which the container runs as: `mkdir data && sudo chown 65532:65532 data`.
2. In `compose.yml`, replace `battuta-data:/data` with `./data:/data`.

Only the user of the container reads what is in it: a backup program on the host has to run as root, or as user 65532.

Docker puts the name of the folder with `compose.yml` in front of the name of the volume: in the folder `battuta` it is `battuta_battuta-data`. To rename or move that folder, run `docker compose down` first, then add a line to `.env` with the old name, `COMPOSE_PROJECT_NAME=battuta`, or the next start will find an empty volume. `docker compose down -v` deletes the volume, with all the backups in it.

Somebody who types five stops a day adds about 5 MB a year, or 10 MB if they type fast. With all the backups, the volume takes about twelve times the size of the database.

Keep it on a local disk. SQLite can corrupt its file on network drives, so Battuta refuses to start on NFS and SMB.

## Backups

Battuta copies its database every night at three in the morning, UTC, into the folder `backup` of the volume. If it was off at that hour, it does so soon after the next start. Every backup is read again from beginning to end, and discarded if it is damaged.

| Backups | How long they stay |
| --- | --- |
| Automatic | One for each of the last seven days, and one for each of the last four weeks |
| Manual, before an upgrade, before a restore | The last four of each kind, for at most four weeks |

A backup with a date in the future, made while the clock was wrong, is deleted after seven nights with the right time.

To make one now, use the **Backups** page, or run:

```sh
docker compose exec battuta /battuta backup
```

**Keep one on another disk too**: these are on the same disk as the database. The owner can download them from the **Backups** page. A script can do the same:

```sh
docker compose exec -T battuta /battuta backup - > battuta.db
```

A backup contains everybody's data. Passwords and links are in it only as hashes. What somebody deletes, or a whole deleted account, stays in the backups for about four weeks. The name of a deleted account stays in the log for six months. Battuta cannot delete the backups that you keep elsewhere.

## Restore

Stop the server first.

```sh
docker compose stop
docker compose run --rm battuta restore battuta-2026-12-25-030000-night.db
docker compose up -d
```

The names are on the **Backups** page, and `docker compose run --rm battuta restore` without a name lists them. For a file that is not there, such as one you downloaded, use this second line instead:

```sh
docker compose run --rm -T battuta restore - < battuta.db
```

- A file that is damaged, or not from Battuta, is refused, and nothing changes.
- The database that was there before goes into `backup`, with a name that ends in `-restore.db`. If it was too damaged for a normal backup, it goes there as it is, and its name ends in `-damaged.db`.
- If the power goes in the middle, the next start finds either the old database or the new one, whole.
- What people typed after the backup comes back from their browsers, when they next open Battuta.
- Official tests taken after the backup do not come back, because only the server can judge them: a rank won with them has to be won again.
- What people deleted after the backup is there again. A browser in which they are still signed in deletes it once more, when they next open Battuta. The others have to delete it again.
- Whoever joined after the backup is not in it: they need a new invite, and what they typed does not come back.
- Links for a new password that were still open stop working: make new ones.
- Whatever was closed after the backup is open again: deleted and suspended accounts, former admins, old passwords and passkeys, invites, sessions. Check people and invites after a restore.

## Upgrade

To hear of new releases, some of which repair faults that matter: on the page of the repository, Watch, Custom, Releases.

Change `BATTUTA_VERSION`, then:

```sh
docker compose pull && docker compose up -d
```

Every image is signed by the workflow that built it. To check that yours comes from this repository, with the [GitHub CLI](https://cli.github.com):

```sh
gh attestation verify oci://ghcr.io/imjstnickdev/battuta:0.9.0 --repo ImJstNickDev/battuta
```

A tag can be moved, a digest cannot. To run exactly what you have checked, write the digest after the version in `.env`: `BATTUTA_VERSION=0.9.0@sha256:…`.

When a release changes the database, Battuta first makes a backup, with a name that ends in `-upgrade.db`.

The first start after 0.9.0 writes the whole database again, to make it smaller, and the old file becomes that backup. Each gigabyte takes a few seconds on a fast disk, and more than a minute on a slow one, such as a memory card. Until it has finished the server does not answer, and the log says `writing the database again`. You can stop it in the middle: nothing is lost, and the next start does it from the beginning. It needs as much free space as the database takes. Without it, everything works as before, and the next start tries again.

## Go back to an older release

Set the old `BATTUTA_VERSION` in `.env`, then run `docker compose up -d`. If Battuta opens, that is all, and nothing is lost. From 0.9.1 to 0.9.0 it does.

A release never opens a database whose tables a newer one has changed. It stops without touching it, and the log says `the database is at version …`. Then restore the backup made before the upgrade: whatever was saved on the server after it is lost, except what the browsers still have.

1. `docker compose stop`
2. `docker compose run --rm battuta restore <name>`, with the latest name that ends in `-upgrade.db`.
3. `docker compose up -d`
