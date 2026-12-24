# Battuta

A self-hosted web app that teaches you to type without looking at the keyboard.

[Leggi in italiano](README.it.md)

> **Early days.** The foundations are here: server, build, tests, images. The lessons are not. What works today is a page with one line to type. The [plan](docs/roadmap.md) says what comes next.

## What it will be

- **Guided.** A twelve-minute session is ready every day. It picks what to practise from your own typing.
- **Honest.** Progress is announced only when it is larger than the noise. Two scales stay separate: how much you practised and how well you type.
- **Fast.** No network and no framework between the key and the screen. Everything is worked out in the browser; the server only keeps your data.
- **Light.** At most 35 KB of JavaScript before the first key, checked at every change.
- **Private.** Your key timings are yours: download or delete them at any time. Administrators never see them. No telemetry.
- **Italian and English**, for the interface and for the words you type, as two separate settings. New languages need no code.

Each choice has its reasons and its sources in [docs/research](docs/research/README.md).

## Run it

You need Docker, a domain with HTTPS and a reverse proxy such as Nginx Proxy Manager.

```sh
curl -O https://raw.githubusercontent.com/ImJstNickDev/battuta/main/compose.yml
curl -o .env https://raw.githubusercontent.com/ImJstNickDev/battuta/main/.env.example
# edit .env, then:
docker compose up -d
```

One container serves the web app and the API on port 8080, for the proxy only. [docs/install.md](docs/install.md) has the details, backups included.

## Work on it

```sh
docker compose -f compose.dev.yml up --build            # the real image, on http://localhost:8420
docker compose -f compose.dev.yml up --watch web server # reloads at every change
```

Without Docker you need [pnpm](https://pnpm.io) and [Rust](https://rustup.rs). [CONTRIBUTING.md](CONTRIBUTING.md) explains the rest.

| Folder | What is inside |
| --- | --- |
| `web/` | The app: Svelte 5, with a typing engine in plain TypeScript |
| `server/` | The API, the SQLite database and the embedded web app, in Rust |
| `content/` | Words, sentences and keyboards, each with its own licence |
| `shared/` | Constants and test cases used by both sides |
| `tools/` | Build and check scripts |
| `docs/` | Installation, roadmap and research |

## Licence

The code is under the [AGPL-3.0](LICENSE): if you change Battuta and let others use it over a network, share your changes with them. Words and sentences keep the licences of their sources, listed next to each file in `content/`.

Battuta starts from ideas of two projects: [keyflow](https://github.com/Dinoopdas/keyflow) and [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). It contains no code from either.
