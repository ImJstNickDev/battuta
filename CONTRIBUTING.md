# Contributing

Bug reports, translations and code are welcome. For anything larger than a fix, open an issue first: it saves both of us work.

## Set up

You need [pnpm](https://pnpm.io) 10 or later and [rustup](https://rustup.rs). Both read the exact versions from the repository, Node.js included, and download them on first use.

```sh
pnpm install
pnpm dev      # http://localhost:8420, reloads at every change
pnpm check    # the quick checks; CI also runs the browser tests, the bench and the image check
```

The first `pnpm dev` compiles the server, which takes some minutes. Then the page asks for a token: it is in the terminal, after `paste this token`. To look around without an account, open <http://localhost:8420/?as=sixtieth>: [somebody who has typed for sixty days](#see-a-page-with-a-past). Your data is in `target/dev-data`.

The project uses pnpm only. Do not add files of npm or Yarn.

| Command | What it does |
| --- | --- |
| `pnpm check web`, `pnpm check server` | half of the checks |
| `pnpm format` | formats TypeScript, CSS and Rust |
| `pnpm build` | builds the web app into `web/dist` |
| `pnpm e2e` | builds the web app, then tests it on the real server in Chromium, Firefox and WebKit |
| `pnpm bench` | types 200 characters and counts what the browser does for each |
| `pnpm compare` | lets the engine of the browser type 20,000 random texts and checks that the server finds the same results; `pnpm check` does it with 2,000 |
| `node tools/load.ts` | after `cargo build --release --package battuta`: lets 3,000 people with a month behind them use that server for a minute, and prints how long its answers take and how large its data is |
| `STORIES=50000 pnpm --filter @battuta/web stories` | looks for faults of the sync in as many random stories as you like |
| `LEARNERS=100 pnpm --filter @battuta/web learners` | lets as many made-up people live a year of the course, and prints [their numbers](docs/research/course.md) |

Browser tests need the browsers once: `pnpm --filter @battuta/web exec playwright install`. Add `--project chromium` to use only one. To run one file, write its whole path, `pnpm --filter @battuta/web exec playwright test tests/ranks.spec.ts`: a single word is looked for in the names of the folders above too.

## See a page with a past

Most pages say something only to whoever has typed for a while. With `pnpm dev`, or with Vite alone and no server, add `?as=` to any address:

| Address | Who you are |
| --- | --- |
| `/?as=nobody` | a guest who has never typed |
| `/?as=first` | the first day, three stops done |
| `/?as=twentieth` | the twentieth day: a pause spent this week, today still to come |
| `/?as=measured` | four months in which exercises on slow pairs have helped. It takes some seconds |
| `/?as=sixtieth` | the sixtieth day: official tests, a rank, a few things of the shop |
| `/?as=finished` | the path is over, and a branch has begun |
| `/?as=saving` | yesterday was missed: only the long exercise saves the streak |
| `/?as=rich` | many points, things bought and worn |

Their texts, runs and points come out of the same functions as everybody's (`web/src/state/people.ts`), in the language and on the keyboard that the browser suggests. They ask nothing of the server, and the last ones need a few seconds. What you do as one of them is gone when the page is read again. The tab remembers who you are: `/?as=` makes you yourself again. A build has none of this.

## Rules worth knowing

- **Know where things go.** [docs/architecture.md](docs/architecture.md) says what each folder holds and what the parts promise each other; [DESIGN.md](DESIGN.md) says how a page looks.
- **Nothing slow between the key and the screen.** Code that runs on a key press lives in `web/src/engine`, without Svelte, and never causes a layout. `pnpm bench` fails if it does.
- **Light, without counting bytes.** The budgets in `tools/budgets.json` are there to notice a heavy library, not to save the last kilobyte: clear code comes first. CI refuses what goes over them.
- **New dependencies need a reason.** Versions must be at least seven days old; pnpm and Cargo enforce it.
- **API types come from Rust.** `cargo test` writes them to `web/src/api/generated`. Commit them with the change.
- **Migrations are never edited** once released: add a new file in `server/migrations`.
- **Claims need sources.** If you change how the app teaches or measures, update the page in `docs/research`.

## Correct a sentence

- **A text to type** is in `content/languages/<code>/sentences/`, one sentence on each line. Change it, then run `node tools/content.ts check <code>`. [content/README.md](content/README.md) has the rules.
- **A text of the interface** is in `web/messages/<code>/`, one file for each part of the app. Change every language that says the same thing. The rules are in [DESIGN.md](DESIGN.md#words).

## Bring a language

A translation of the interface, a language to type and a keyboard need no code: [docs/translate.md](docs/translate.md) has a guide for each.

## Commits

[Conventional Commits](https://www.conventionalcommits.org), in English: `fix(server): ...`, `feat(web): ...`. One change per commit.

## Releases

1. Change `version` in `Cargo.toml` and in the examples: `.env.example`, `compose.yml`, `docs/install.md` and `.github/ISSUE_TEMPLATE/problem.yml`. Run `cargo update --workspace`, and commit.
2. Push a signed tag with the same number, such as `v1.2.3`. [release.yml](.github/workflows/release.yml) runs every check again, builds the images for amd64 and arm64, and creates the release.

A number with a hyphen, such as `v1.2.3-rc.1`, is a candidate: the image tags `latest` and `1.2` stay where they are.

By contributing you agree that your work is released under the [AGPL-3.0](LICENSE), or under the license stated next to the file for anything in `content/`.
