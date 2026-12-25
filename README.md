# Battuta

Battuta teaches you to type without looking at the keyboard, as a game: a ball bounces along the words and climbs a flight of steps. It runs in the browser, in Italian and in English, and you install it on your own server.

[Leggi in italiano](README.it.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/path-dark.webp">
  <img src="docs/pictures/path.webp" alt="The path: a flight of steps, one for each exercise. The ball stands on the next one, which has a button to start." width="100%">
</picture>

## What is in it

- **The path**: 70 units, from F and J to whole texts, in stops of one to three minutes. If you already know a unit, win its challenge to skip it.
- **The branches after it**: typing, code in nine languages, whole books, office, numbers, tongue twisters, the terminal, names and places.
- **Points and a shop**: balls, metronomes, colors, sounds and typefaces, bought with the points of your exercises. There is nothing to pay.
- **Official tests**: two minutes on a text that you have never typed. They give you a rank, from Largo to Prestissimo, and a new season begins every three months.
- **The others on your server**: one-to-one challenges, live races for up to eight people, and leaderboards for whoever joins them.
- **Practice**: speed tests, three games, code, and texts of your own.
- **Your numbers**: speed, letters right out of 100, slow pairs of letters, and where the time goes.
- **Your fingers**: you can say that you use fewer than ten, or one hand. The path and the drawn hands follow.
- **Nine keyboards**: Italian, UK, US and US International, each for the systems where it differs.

The path works offline too. Less than 180 KB is enough to start typing.

| A lesson | The end of a stop |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/lesson-dark.webp"><img src="docs/pictures/lesson.webp" alt="A lesson: the line to type, the ball on the next letter, and two hands that show which finger to use."></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/end-dark.webp"><img src="docs/pictures/end.webp" alt="The end of a stop: three steps with a star each, and the points inside the ball."></picture> |

| A rank | A live race |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/rank-dark.webp"><img src="docs/pictures/rank.webp" alt="The ranks: each step has an emblem and the words a minute that it asks for."></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/race-dark.webp"><img src="docs/pictures/race.webp" alt="A live race: four people type the same text, and a ball for each shows where they are."></picture> |

## Try it

With Docker, on your own computer:

```sh
docker run --rm -p 8420:8080 -e BATTUTA_URL=http://localhost:8420 -v battuta:/data ghcr.io/imjstnickdev/battuta:latest
```

Then open <http://localhost:8420>: the page asks for a token, which is in the terminal. What you do stays in the volume `battuta`.

To build it yourself, clone this repository and run `docker compose -f compose.dev.yml up --build`. The first time takes some minutes.

## Install it

You need a small server with Docker, a domain, and a reverse proxy with HTTPS, such as Nginx Proxy Manager. Battuta is one container, 10 MB to download, with one volume for its data.

[The guide](docs/install.md) goes from an empty folder to the first invite. Then it explains backups, upgrades and how to change the address.

**What it keeps.** Your exercises, with the time of every key, stay on your server. You can download or delete them. Admins do not see in Battuta what people type or how well, but whoever has access to the server can open its files. There is no telemetry and no e-mail. Only reminders use an outside service, the one of your browser, and only if you ask for them. If you install it for others, there is a [privacy notice](docs/privacy.md) to fill in.

## Change it

| You want to | Read |
| --- | --- |
| correct a sentence, or the code | [CONTRIBUTING.md](CONTRIBUTING.md) |
| add a language or a keyboard, without code | [docs/translate.md](docs/translate.md) |
| know how it is made | [docs/architecture.md](docs/architecture.md) |
| know why it teaches this way, with the sources | [docs/research](docs/research/README.md) |
| know what was checked for accessibility | [docs/accessibility.md](docs/accessibility.md) |
| know what is missing | [docs/roadmap.md](docs/roadmap.md) |
| report a security fault | [SECURITY.md](SECURITY.md) |

The server is written in Rust with SQLite, the app in TypeScript with Svelte.

## License

The code is under the [AGPL-3.0](LICENSE): if you change Battuta and let others use it over a network, share your changes with them. Words, sentences and books keep the licenses of their sources, written next to each file in `content/`.

Battuta starts from ideas of two projects: [keyflow](https://github.com/Dinoopdas/keyflow) and [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). It contains no code from either.
