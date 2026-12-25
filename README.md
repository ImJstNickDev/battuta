# Battuta

A self-hosted web app that teaches you to type without looking at the keyboard, as a game: a ball bounces along the words and climbs a flight of steps.

[Leggi in italiano](README.it.md)

![The path: one step for each exercise, and the ball on the step of today](docs/pictures/path.png)

- **A long path, in small steps.** From F and J to whole pages, in stops of one to three minutes. Press the space bar and the next one starts. Whoever already knows a part takes its challenge and jumps over it.
- **Then it forks.** Typing, code, books, office, numbers, tongue twisters, terminal, names and places.
- **A game all the way.** Stars, points, a shop, days in a row, ranks and seasons, challenges against a friend, live races. Nothing costs real money, ever.
- **Honest.** How much you practised and how well you type are two separate scales, and progress is announced only when it is larger than the noise.
- **Fast and light.** Nothing between the key and the screen: no network, no framework. A first visit downloads less than 180 KB, and it works offline.
- **Private.** Your key timings are yours: download or delete them at any time. Admins never see them in the app. No telemetry, and no external service unless somebody asks for a reminder.
- **Italian and English**, for the interface and for the words you type, as two separate settings. [New languages need no code](docs/translate.md).

Each choice has its reasons and its sources in [docs/research](docs/research/README.md).

## Run it

You need a small server with Docker, a domain, and a reverse proxy with HTTPS such as Nginx Proxy Manager. It is one container of about 20 MB, with its data in one folder: no other database, no e-mail.

[The guide](docs/install.md) takes you from an empty folder to your first invite, and then through backups, upgrades and restores.

To have a look on your own computer, clone the repository and run this, then open <http://localhost:8420>:

```sh
docker compose -f compose.dev.yml up --build
```

## Work on it

```sh
docker compose -f compose.dev.yml up --build --watch web server # reloads at every change
```

Without Docker you need [pnpm](https://pnpm.io) and [Rust](https://rustup.rs). [CONTRIBUTING.md](CONTRIBUTING.md) explains the rest.

| Folder | What is inside |
| --- | --- |
| `web/` | The app: Svelte 5, with a typing engine in plain TypeScript |
| `server/` | The API, the SQLite database and the embedded web app, in Rust |
| `content/` | Words, sentences, books and keyboards, each with its own licence |
| `shared/` | Numbers and examples on which browser and server have to agree |
| `tools/` | Build and check scripts |
| `docs/` | Installation, architecture, roadmap, research, and [what was checked for accessibility](docs/accessibility.md) |

## Licence

The code is under the [AGPL-3.0](LICENSE): if you change Battuta and let others use it over a network, share your changes with them. Words and sentences keep the licences of their sources, listed next to each file in `content/`.

Battuta starts from ideas of two projects: [keyflow](https://github.com/Dinoopdas/keyflow) and [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). It contains no code from either.
