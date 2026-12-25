# Contributing

Bug reports, translations and code are welcome. For anything larger than a fix, open an issue first: it saves both of us work.

## Set up

You need [pnpm](https://pnpm.io) 10 or later and [rustup](https://rustup.rs). Both read the exact versions from the repository, Node.js included, and download them on first use.

```sh
pnpm install
pnpm dev      # http://localhost:8420, reloads at every change
pnpm check    # the quick checks; CI also runs the browser tests, the bench and the image check
```

The project uses pnpm only. Do not add files of npm or Yarn.

| Command | What it does |
| --- | --- |
| `pnpm check web`, `pnpm check server` | half of the checks |
| `pnpm format` | formats TypeScript, CSS and Rust |
| `pnpm build` | builds the web app into `web/dist` |
| `pnpm e2e` | builds the web app, then tests it on the real server in Chromium, Firefox and WebKit |
| `pnpm bench` | types 200 characters and counts what the browser does for each |
| `STORIES=50000 pnpm --filter @battuta/web stories` | looks for faults of the sync in as many random stories as you like |

Browser tests need the browsers once: `pnpm --filter @battuta/web exec playwright install`. Add `--project chromium` to use only one.

## Rules worth knowing

- **Know where things go.** [docs/architecture.md](docs/architecture.md) says what each folder holds and what the parts promise each other; [DESIGN.md](DESIGN.md) says how a page looks.
- **Nothing slow between the key and the screen.** Code that runs on a key press lives in `web/src/engine`, without Svelte, and never causes a layout. `pnpm bench` fails if it does.
- **Limits are limits.** If a change goes over a budget in `tools/budgets.json`, make it smaller: CI refuses it, while `pnpm check` on your computer only says so. Raising a budget needs its own discussion.
- **New dependencies need a reason.** Versions must be at least seven days old; pnpm and Cargo enforce it.
- **API types come from Rust.** `cargo test` writes them to `web/src/api/generated`. Commit them with the change.
- **Migrations are never edited** once released: add a new file in `server/migrations`.
- **Claims need sources.** If you change how the app teaches or measures, update the page in `docs/research`.

## Translate the interface

1. Copy the folder `web/messages/en` to `web/messages/<code>` and translate the values. Plurals use the [ICU format](https://unicode-org.github.io/icu/userguide/format_parse/messages/).
2. Add the code to `locales` in `web/project.inlang/settings.json`.
3. Run `pnpm check web`: it lists what is missing.

## Commits

[Conventional Commits](https://www.conventionalcommits.org), in English: `fix(server): ...`, `feat(web): ...`. One change per commit.

By contributing you agree that your work is released under the [AGPL-3.0](LICENSE), or under the licence stated next to the file for anything in `content/`.
