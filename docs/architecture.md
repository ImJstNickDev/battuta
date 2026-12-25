# Architecture

How the parts of Battuta fit together. Read it before you change something that another part uses.

## The idea

- **The browser does the work.** Lessons, metrics, points, streak and path are worked out where you type, offline too. No key press waits for the network.
- **Facts are kept, everything else is worked out again.** A finished exercise becomes a *run*, which never changes. A purchase becomes an *event*, which never changes either. Path, level, streak, balance and advice are pure functions of runs and events: two devices with the same facts show the same page.
- **The server keeps the facts, and judges what others can see.** Ranks, points of the week and streaks in the leaderboards come from the raw key log, typed again on the server.

## Folders

| Folder | What it holds | May import |
| --- | --- | --- |
| `web/src/model.ts` | the shape of the data that travels between the parts | nothing |
| `web/src/engine/` | typing: input, marks, key log, replay, score. No framework, no layout for each key | `model` |
| `web/src/metrics/` | what a key log says: pairs, lost time, progress, advice | `engine`, `model` |
| `web/src/learn/` | course, texts, path, keyboards, words and sentences | `engine`, `metrics`, `model` |
| `web/src/game/` | points, levels, streak, ranks, seasons, shop, weekly challenge | `model` |
| `web/src/store/` | IndexedDB, outbox, sync | `model`, `api` |
| `web/src/api/` | requests, and the types that Rust writes | nothing |
| `web/src/state/` | the only bridge between the pure parts and Svelte | all of the above |
| `web/src/look/` | the look: theme, ball, steps, space bar, stars, fields, hands | nothing of the app but its words; the hands read `learn/layouts` |
| `web/src/app/` | the frame: addresses, header, page, who may open what | all of the above |
| `web/src/pages/<area>/` | pages, one folder for each area, loaded when they are opened | all of the above |
| `web/messages/<locale>/<area>.json` | the words of the interface, keys start with the area: `path_start` | |
| `server/src/wire.rs` | every JSON shape of the API; `cargo test` writes the TypeScript ones | |
| `server/src/engine/` | the same typing, replay and rules as in the browser, checked on the same examples | |
| `server/src/{accounts,admin,sync,exams,races,push}/` | one folder for each part of the API | `engine`, `wire`, `db` |
| `shared/` | `params.json`, the thresholds; `vectors/`, examples that both sides must agree on | |
| `content/` | words, sentences, books, code, keyboards ([rules](../content/README.md)) | |

The pure parts (`engine`, `metrics`, `learn`, `game`) know no clock, no storage, no chance: whoever calls them gives them the time and the seed.

## Data

### Run

What somebody typed in one go. `web/src/model.ts` has the exact type.

| Field | Meaning |
| --- | --- |
| `id` | UUID version 7, made by the browser |
| `at`, `day` | Unix time in milliseconds of the first key, and the local day, `2026-12-25` |
| `place` | where it was typed, see below |
| `language`, `layout` | what was typed, on which keyboard |
| `lines`, `glue` | the text, and what stands between two lines: a space in prose, a line feed in code, nothing in the rain |
| `manner` | what a mistake does: `stop`, `flow` or `word` |
| `score` | what came out: letters met, letters right at the first strike, letters right in the end, milliseconds |
| `grain` | precision of the clock of that browser, in milliseconds |
| `keys` | the raw key log, packed. Missing once the person has erased it |

`place` is a short text, so that the database can look for it:

| Place | Where |
| --- | --- |
| `stop:it.fj.3` | a stop of the path, or of a branch: `stop:it.code.rust.simple.2`. The last one is `stop:it.fj.challenge` |
| `review:it.fj.3` | the review that a bad stop added |
| `skip:it.fj`, `skip:it.home` | the challenge that jumps over a unit, or a section |
| `hard:it.home`, `hard:it.2026-W52` | a hard challenge: of a section, or of a week. Won, it gives a pause |
| `repair:2026-12-24` | the long exercise that saves the streak of that day |
| `book:it.pinocchio.3.120` | a page of a book, from that paragraph and that character |
| `exam:<id>` | an official test |
| `test:60s`, `test:50w`, `text:<id>`, `game:rain` | speed tests, own texts, games on their own |
| `duel:<code>`, `race:<code>` | against somebody |
| `start:it` | the first test |

### Key log

`{"k": ["i", "l", "\b", …], "t": [0, 182, …], "h": [96, 0, …]}`: what each press typed, the milliseconds since the press before, how long the key stayed down (0 when unknown). `\b` is Backspace, `\u007f` erases a word. Packed: this JSON, compressed with raw deflate; in Base64 when it travels.

Times are exact to a tenth of a millisecond, and the browser writes whole milliseconds: no keyboard tells more, and the rest would be noise. Presses that did nothing are in the log too, except the spaces and the Backspaces before the first letter.

`replay(text, manner, strokes, glue)` types the log again on an empty text and says what every press did, where `text` is the lines joined by `glue`. Every number comes from there, in the browser and on the server, so a better formula also improves the past. `shared/vectors/typing.json` holds the examples that both have to agree on.

### Event

`{id, at, day, kind, data}`, for the facts that are not typing: `buy` (`{item, price}`), `start` (`{language, unit}`, where the first test put somebody), `erase` (`{before}`, key logs older than that are gone), `reset` (`{before}`, everything older than that is gone).

### Setting

`{key, value, at}`. The latest change wins, on a clock that the server never lets run ahead.

## Mistakes

A letter counts as right only at its first strike, whatever happens afterwards.

- **`stop`**, in lessons: the ball does not move until the right key comes.
- **`flow`**, in speed tests, official tests, races, and in lessons for whoever wants it: the text goes on. When a letter was skipped or added, the engine notices within a few letters, at the latest at the next space, and puts the place right: one mistake stays one mistake. After three wrong presses in a row that it cannot explain, it waits for the right key.
- **`word`**: a mistake takes the ball back to the beginning of the word.

How `flow` puts the place right, in `web/src/engine/typing.ts`:

- A wrong press opens a doubt, and three right ones in a row close it. The presses of an open doubt can still be read in another way.
- At every wrong press it looks for a place, up to three letters ahead or back, and further while the ball waits, where the last three characters typed agree with the text. Among several, the one that needs the fewest mistakes wins, then the nearest.
- While the ball waits, three characters are weak proof: rubbish finds them somewhere by chance. They move the ball ahead only when more was typed than is missing. Twelve in a row are believed up to 200 letters ahead, so whoever skips a line, or types without looking, is always found again.
- A space does not have to wait for three characters: it goes to the nearest end of a word. It jumps over missing letters only when more of the word was typed than is missing.
- Then all the presses of the doubt are read again with the fewest mistakes possible. A letter skipped, added, or swapped with its neighbour is one mistake, and the letters after it are innocent. A skipped letter stays wrong; the one that met a character too many is right in the end.
- Backspace stops at the last place put right. It also forgives the letters that were only out of place, once they are erased.
- Near the end there are no three letters left to wait for: the last letter ends the text even when the one before it was skipped.

The spaces at the beginning of a line of code are never typed and never counted. In prose, Enter is as good as a space.

## Path

`content/languages/<code>/course.json` holds sections, units and branches. A unit has a kind, and the recipe of that kind gives its stops. A stop has a length in minutes: its text is as long as the person needs that time for, at the usual speed. Texts are made when a stop opens, from its id and a seed, so that the same seed gives the same text.

- Stops open in order. The challenge at the end of a unit opens the next one: 90 letters right out of 100 while the alphabet is still to come, then 95.
- Whoever already knows a unit, or a section, can take its challenge at once and jump over it.
- A stop whose first try is under 85 out of 100 gives one star, and adds a review two stops later, always before the challenge. If that place is already behind, because the bad run came late from another device, there is no review.
- The path never moves back: nothing before the last challenge passed is asked for again, not even a unit that a later version of the course has put there. Only a new `start` event moves its beginning.
- Stars: one for the end, one for precision (95), one for speed (as fast as usual).
- `courseFor` gives the path on the keyboard in use: the first rows teach the keys where the fingers go, and units about characters that the keyboard does not have are left out. A `start` event that names one of those begins from the unit after it.
- Every typing language has its own path, from the first keys. Points, streak and shop belong to the person.
- After the last unit the path forks into branches. Each remembers its place.

## Streak

A day counts when at least one run was finished in it. A missed day is saved by a pause, if there was one before that day ended, and spends it by itself. A saved day keeps the streak together, but it does not add to its days. Pauses are won with hard challenges, one for each section of a path and one for each week, at 95 letters right out of 100; or they are bought. Three can be put aside: more are neither taken nor paid. Without pauses, whoever comes back the next day finds a page that offers to save the streak with a long exercise: about ten minutes, and it is the effort that counts. After two missed days the streak starts again; the longest one stays. Only the day of a fact matters, not when it arrived: a run typed offline can bring a streak back.

## Points, level, shop

One point for every letter right at the first strike, up to sixty minutes of typing a day. In a longer day the best sixty minutes count: if the first ones did, a run that arrives late from another device could take points away. The level counts all the points ever earned: level *n* needs 100 × *n*². Points are also money, and spending them never lowers the level.

## Ranks and seasons

The rank says how fast somebody writes. It comes only from official tests: two minutes on a text that the server chose and that the person has not typed before, at least 200 characters, at least 95 letters right out of 100, on a connection. A season lasts a quarter of the year. In each one, the first three tests decide the rank (the middle one of the three); then two of the last three tests above a threshold give the next division, and three texts in a row, two of them above, open the next rank. A test without enough precision does not count, and every new place starts with no tests behind it. It never goes down inside a season. One rank for each pair of language and keyboard.

## API

Everything is below `/api`, JSON in and out, never cached. A wrong answer is `{"error": "<code>"}`: the page translates the code. Requests that change something must come from the same origin with `Content-Type: application/json`.

| Request | What it does |
| --- | --- |
| `GET /info` | version, whether the owner still has to be created, settings of the installation, hidden sentences, who is signed in |
| `POST /setup` | creates the owner, with the token printed in the log of the container |
| `POST /login`, `POST /logout` | signing in, here and with `setup`, `join` and a passkey, sets the cookie and answers with the person |
| `POST /token` | what an invite or a reset link is for, before it is used |
| `POST /join`, `POST /reset` | uses an invite, or a reset link. A new password closes every session: sign in afterwards |
| `POST /password`, `GET /sessions`, `DELETE /sessions/{id}`, `POST /leave` | own account; `leave` erases it |
| `POST /passkeys/login`, `POST /passkeys/login/{id}` | sign in with a passkey: the question, then the answer, within five minutes. Their bytes travel as Base64 for addresses, and `not_found` means that this address cannot have passkeys |
| `GET /passkeys`, `POST /passkeys`, `POST /passkeys/{id}`, `DELETE /passkeys/{id}` | own passkeys: list, question, answer, remove. The question asks for the password: a passkey outlives a new one |
| `POST /sync` | sends new facts and brings the missing ones |
| `GET /export` | everything about the person, in one file |
| `POST /exams`, `POST /exams/{id}` | asks for an official test, hands it in |
| `GET /boards?language=it` | the three leaderboards, for whoever has joined |
| `GET /duels`, `POST /duels`, `GET /duels/{code}`, `POST /duels/{code}` | challenges at a distance |
| `POST /races`, `GET /races/{code}` (WebSocket) | live races |
| `GET /push` | the key to subscribe with, and the hour that the person has chosen |
| `POST /push`, `DELETE /push` | reminders on this browser; no more of them here, or on all browsers |
| `GET /admin/users`, `PATCH /admin/users/{id}`, `DELETE /admin/users/{id}`, `POST /admin/users/{id}/reset` | people: role, suspension, the way out, a link for a new password |
| `GET /admin/invites`, `POST /admin/invites`, `DELETE /admin/invites/{id}` | invites: list, new, revoke |
| `GET /admin/platform`, `PATCH /admin/platform`, `POST /admin/hidden` | settings of the installation, sentences to hide |
| `GET /admin/backups`, `POST /admin/backups`, `GET /admin/backups/{name}` | backups: list, make one now, download |
| `GET /admin/audit?before={id}` | what administrators did, the latest first, fifty at a time |

### Administration

No answer below `/admin` holds anything that comes from practice, except the last day in which somebody opened the app.

- Nobody changes the owner. Only the owner changes administrators, makes them, and invites them. So nobody can suspend or erase themselves here.
- Suspending closes the sessions at once, and a change asks again who is there inside its own transaction: a request that was already on its way does not get through. Whoever is suspended, erased, or no longer an administrator also loses the links that they made. Whoever becomes an administrator loses the reset links that others made for them.
- Only the owner downloads a backup: it holds everything about everybody.
- Every action leaves a line in the audit, with names and never with secrets, in the same transaction. A command typed on the server signs with its own name, such as `battuta backup`.

### Backups

`server/src/backup.rs` makes every copy: at night, by hand, before a migration, before a restore. A copy gets its name only after it was read again, and [the guide](install.md#backups) says how long it stays. A restore writes the new database next to the old one and checks it; the rename to `battuta.db.restored` is the moment when it happens. Whoever opens the folder next, the command itself or a server after a power cut, removes the log of the old database and puts the new one in its place.

### Sync

The browser sends what the server has not confirmed yet, the cursor of its last answer, and a count and a digest of the runs it believes the server has. The server stores what is new, answers with everything after the cursor, and says `again` when count or digest do not match: a backup was restored, so the browser starts from zero and sends everything it has. A run leaves the outbox only when it comes back in an answer.

The digest is the sum, modulo 2³², of one 32-bit number for each run id: FNV-1a of its lowercase text, then the final mix of MurmurHash3.

### Reminders

The server knows no time zones: the browser works out the moments of the next 30 days, each with its local day, and sends them again at every visit, also from a browser without reminders of its own, with `null` as subscription. A person has one hour, on every browser that asked for reminders and is still signed in. At most one reminder a day goes out, none on a day that already has a run, and none more than an hour late or after midnight. It is an empty message, so the notification service learns nothing: the service worker writes the text. Until somebody asks for a reminder there is no key, and no request to anybody.

## Screens

The address says what is on the screen, without any language in it. `web/src/app/routes.ts` lists all of them; every page is a part of its own, loaded when needed. The first visit to the path has to stay within [the budgets](../tools/budgets.json).

- **Who may open what** is decided in one place, `web/src/app/gate.ts`. Whoever has to sign in finds the question at the address they wanted: once `app.change` knows who they are, the page is there. The page itself does not change the address.
- **A page stays until the next one is here.** Then its title takes the focus, unless the new page has already put it somewhere.
- **A new version** is taken at the next change of page, never in the middle of one: when `info.version` changes, `go` reads the address again instead of changing it. A part of the app that is gone after an update does the same, once.

## Work in groups

1. The path: engine, course, texts, lesson, path as steps or as a road.
2. Accounts: first start, sign in, invites, passkeys, admin, sync, backups.
3. Streak, points, shop, ranks and seasons.
4. Branches: typing, code, books, office, numbers, finger twisters, terminal, names and places.
5. Speed tests, own texts, games, leaderboards, challenges, live races.
6. Offline, accessibility, reminders, progress on the phone.
7. Guides, and version 1.0.
