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
| `web/src/learn/` | course, texts, path, keyboards, words and sentences | `engine`, `metrics`, `model`, the days of `game` |
| `web/src/game/` | points, levels, streak, ranks, seasons, shop, weekly challenge | `model` |
| `web/src/store/` | IndexedDB, outbox, sync | `model`, `api`, the key log of `engine`, the days of `game` |
| `web/src/api/` | requests, and the types that Rust writes | nothing |
| `web/src/state/` | the only bridge between the pure parts and Svelte | all of the above, and the sounds of `look` |
| `web/src/look/` | the look: theme, ball, steps, space bar, stars, fields, hands | `model`, the types of `game`, and the words of the interface; the hands read `learn/layouts` |
| `web/src/app/` | the frame: addresses, header, page, who may open what | all of the above |
| `web/src/pages/<area>/` | pages, one folder for each area, loaded when they are opened | all of the above |
| `web/src/learners/` | only for tests: made-up people who live the whole course ([what they show](research/course.md)) | the pure parts |
| `web/tests/` | the app in real browsers. `app.ts` has what they share, and its `test` fails when the security policy stops something | types of the app, and `learn/zip-fixture` |
| `web/worker/` | the service worker, see [Offline](#offline) | nothing of the app |
| `web/messages/<locale>/<area>.json` | the words of the interface, keys start with the area: `path_start` | |
| `server/src/wire.rs` | every JSON shape of the API; `cargo test` writes the TypeScript ones | |
| `server/src/engine/` | the same typing, replay and rules as in the browser, checked on the same examples | `wire` |
| `server/src/content.rs` | the sentences and the keyboards of `content/`, built into the server, and which sentences are hidden | |
| `server/src/{accounts,admin,sync,exams,races,push}/` | one folder for each part of the API | `engine`, `wire`, `db` |
| `server/src/doors.rs` | only for tests: every address of the API, and who may ask for it | |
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
| `test:60s`, `test:50w.sentences` | a speed test |
| `test:60s.again` | the same text once more: it says nothing about the usual speed |
| `text:<id>.3.120` | a page of a text of one's own, from that paragraph and that character |
| `game:rain.7` | a game on its own, at that level |
| `duel:<code>`, `race:<code>` | against somebody |
| `pairs:it.ch-h%C3%A9` | pairs of letters that somebody wants to train, written as in an address |
| `words:it.sempre-perch%C3%A9` | words that somebody wants to train |
| `code:python` | code, apart from the branches |
| `start:it` | a line in one’s own way; `start:it.covered` is the next one, with the hands covered |

### Key log

`{"k": ["i", "l", "\b", …], "t": [0, 182, …], "h": [96, 0, …]}`: what each press typed, the milliseconds since the press before, how long the key stayed down (0 when unknown). `\b` is Backspace, `\u007f` erases a word. Packed: this JSON, compressed with raw deflate; in Base64 when it travels.

Times are exact to a tenth of a millisecond, and the browser writes whole milliseconds: no keyboard tells more, and the rest would be noise. Presses that did nothing are in the log too, except the spaces and the Backspaces before the first letter, and the spaces and the Tab that somebody presses where a line of code is indented by itself.

`replay(text, manner, strokes, glue)` types the log again on an empty text and says what every press did, where `text` is the lines joined by `glue`. Every number comes from there, in the browser and on the server, so a better formula also improves the past. `shared/vectors/typing.json` holds the examples that both have to agree on. `pnpm check` makes two thousand more by chance; after a change in either engine, `pnpm compare` makes twenty thousand.

### What the server believes

The server types every key log again when it arrives, and `server/src/engine/check.rs` says whether a pair of hands could have made it. It refuses only what is certainly false, because an honest person must never lose a result:

- the text is not the one that was given, or the score is not what the log gives;
- more than 25 characters a second, for longer than it takes to slide one long word on a phone;
- the times between two keys, or those that a key stays down, are nearly all the same: 98 out of 100, when there are at least 150. Backspace is left out, because it repeats itself.

An official test, a race or a challenge that is refused does not count. A run of practice stays, because it is what the person has, but it is worth nothing in the leaderboards: its `points` are empty, as when it has no key log. So are those of the runs that come after five seconds of typing again in one request: an honest browser needs a fraction of one, and logs made to be slow must not keep a processor busy.

### Event

`{id, at, day, kind, data}`, for the facts that are not typing: `buy` (`{item, price}`), `start` (`{language, unit}`, where the first test put somebody), `erase` (`{before}`, key logs older than that are gone), `reset` (`{before}`, everything older than that is gone), `text` (`{id, title, author, body}`, a text that the person brought), `drop` (`{id}`, that text is gone).

The first `text` event has the `id` of the text itself, and its `body`: packed like a key log, in UTF-8, one paragraph on each line, with `# title` before a chapter. Another one with the same `id` in its data, and no body, only gives new names. Bodies are large, so both sides keep them apart from the events, and the pages ask for one when somebody types it.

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
- Then all the presses of the doubt are read again with the fewest mistakes possible. A letter skipped, added, or swapped with its neighbor is one mistake, and the letters after it are innocent. A skipped letter stays wrong; the one that met a character too many is right in the end.
- Backspace stops at the last place put right. It also forgives the letters that were only out of place, once they are erased.
- Near the end there are no three letters left to wait for: the last letter ends the text even when the one before it was skipped.

The spaces at the beginning of a line of code are never typed and never counted. In prose, Enter is as good as a space.

## Numbers

`numbersOf(run, sort, strokes)` in `web/src/metrics/run.ts` reads a key log once and gives `Numbers`: sums only, under 4 KB for a long run. Everything else is read from those, so nobody has to type a log again to show a page.

- **Who works them out.** Only the latest runs matter for pairs, letters and advice: `recentNumbers`, in `web/src/state/numbers.ts`, takes about 12,000 letters. Unpacking and reading their logs takes some tens of milliseconds, so they can be worked out when a page needs them, and kept in memory by the id of their run. They are never stored: they hold times, and erasing the key logs has to be enough.
- **What a run is good for.** `sortIn(course)` in `web/src/learn/measure.ts` says it from the place: `text` is real language with the whole alphabet, on the path and in the sentences and pages of the branch about typing, and only that says how fast somebody is; `practice` is every other exercise; in `paced` runs a game sets the time, and only the mistakes count.
- **The keyboard comes from outside.** `metrics` knows no layout: `handOn(layout)` tells it which keys and fingers give a character. Numbers of different keyboards are never mixed; those of different languages can be, the fingers do the same.
- **What to ask.** `lostTime`, `mistakesOf`, `specialsOf`, `slipsByFinger`, `slipsByLetter` and `rhythmOf` add up the runs that they get, one or a thousand. `costOf` says what a mistake costs, `alongOf` whether the speed changes from the beginning to the end of a text. `timesOf` gives pairs, letters, fingers, hands, rows and words, `slowPairs` the pairs that a text should be made of, `keysMet` everything about each key of the keyboard, `adviceOf` one advice or nothing. Words and `alongOf` need real language, so the pages ask them about the latest 12,000 letters of `text` only. Usual speed, progress and days come from the runs alone, without any key log: `comparableOf`, then `typicalOf` and `progressOf`; `daysOf`.
- **What is missing is not known yet.** A pair that is not in the list, a rhythm that is `undefined`, a progress that is `measuring`: the page says that it is still measuring, never zero.

[The research page](research/metrics.md#in-the-code) has every threshold, and how often the advice is right about simulated people.

## Content

`web/content-parts.ts`, a plugin of Vite, cuts `content/` into parts: files with a hash in their name, downloaded once and only when a page needs them. The languages and the keyboards on offer are read from the folder too, so a new one needs no change to the code: [the guide](translate.md) says how to bring it. `web/tests/invented.ts` makes one for the browser tests, and so says at once when a language is written into the code.

| Part | What it leaves out, or cuts |
| --- | --- |
| the course, each keyboard | nothing |
| the early words | nothing: the most frequent come first. With the course and a keyboard, they are all that the first lesson needs |
| words | the frequency, because it is only their order. The first thousand are apart |
| sentences, one part for each file | the address that proves a fact: it is in a part of its own, for the administrators |
| branches, code, numbers, names, words that stand alone | nothing |
| books | the list of the chapters, then a part for each chapter |

A text comes out of `textFor`, in `web/src/learn/texts.ts`, with the same words every time that course, stop, keyboard, speed, seed, slow pairs, old characters, hidden sentences and past runs are the same. The seed is how many times the stop has been typed: each stop goes on through its lists from there. For a speed test it is how many speed tests of any length there were: two of them never begin with the same words. Out of what comes next, it takes first what the last 500 runs do not have, then what they had longest ago (`web/src/learn/seen.ts`), because all units take their sentences from the same few thousand. A third of the list is only for challenges. A list that is over begins again in another order. A review has two halves, each on lines of its own: a unit just before, and the one fourteen units back. Where it has single words, three in ten have a letter that the language hardly uses, such as J and K in Italian: nothing else would bring them back.

**Code of a sentence.** Eight characters: FNV-1a on 32 bits of its UTF-8 bytes, as it is written in its file, then the final mix of MurmurHash3, in lower-case hexadecimal with its leading zeros. The browser and the server check it on `shared/vectors/codes.json`. The administrators hide a sentence by this code. In the branches a letter, a story and a rhyme have one code for all their lines, joined with a line feed, and are hidden whole; in a list of sentences each has its own (`hideableIn` in `web/src/learn/records.ts`).

**What a keyboard lacks.** In a language whose `language.json` has `missing`, a text is written as people write it on that keyboard. If the keyboard cannot type the whole text, each sign of `missing` that it lacks becomes its word: `€` is `euro`. Then each letter that it lacks, at the end of a word and with a grave or an acute accent, becomes the bare letter and the mark of `accent`: `perché è` is `perche' e'`. What still cannot be typed is left out. It goes for sentences, messages, numbers, tests and exams, never for lists of words or for books. The code of a sentence stays the one of its text as it is in the file. `web/src/learn/typable.ts` and `server/src/content.rs` do it, and `shared/vectors/accents.json` has examples, with `null` for what is left out. The text of a live race is the same for everybody: it has only sentences that every keyboard types as they are.

**A page of a book** is whole sentences and ends with its chapter at the latest. A paragraph begins on a new line of it. The paragraphs of a book, joined with a space, are one long text: the next page starts after as many characters as the lines of the last run have, counted from its place. So whatever takes the place of a character has the same length: `È` becomes `E` on a keyboard without it. Whoever leaves in the middle keeps what they typed, up to the last whole word: a run with shorter lines, and the next page starts there.

## Path

`content/languages/<code>/course.json` holds sections, units and branches. A unit has a kind, and the recipe of that kind gives its stops. A stop has a length in minutes: its text is as long as the person needs that time for, at the usual speed. Texts are made when a stop opens, from its id and a seed, so that the same seed gives the same text.

- Stops open in order. The challenge at the end of a unit opens the next one: 90 letters right out of 100 while the alphabet is still to come, then 95. Every try that fails lowers that, the first by `challenge.easier` and each one by as much more: 90, 88, 84, 78. So nobody stays before a challenge for ever. Jumps and hard challenges always ask for the same.
- Whoever already knows a unit, or a section, can take its challenge at once and jump over it.
- A stop whose first try is under 85 out of 100 gives one star, and adds a review two stops later, always before the challenge. It keeps to the new keys of that unit and to the pairs that went wrong. If that place is already behind, because the bad run came late from another device, there is no review.
- The path never moves back: nothing before the last challenge passed is asked for again, not even a unit that a later version of the course has put there. Only a new `start` event moves its beginning.
- Stars: one for the end, one for precision (95), one for speed (as fast as usual, in whole words a minute). In a game the last one is for 90 words in 100 taken from the rain, or for 80 words remembered, or letters on the beat, in 100: there a single mistake loses the word. Code, commands and numbers each have a usual speed of their own, because signs take longer than words.
- `courseFor` gives the path on the keyboard in use: the first rows teach the keys where the fingers go, and units about characters that the keyboard does not have are left out. A `start` event that names one of those begins from the unit after it.
- The setting `fingers` holds the fingers that somebody does not use, from 0, the left little finger, to 9, the right one. `app.keyboard()` puts them in the layout as `out`, and `fingerOf` and `describe` in `learn/layouts.ts` decide from there: the drills, the hands, the words and the numbers by finger all follow. The keys of a finger that is out go to the nearest one of the same hand.
- With one hand, the fingers rest on F G H J and each has the columns under it, the outer two everything beyond. Whatever has to be held is pressed before, one key at a time, with the Shift at the side of the key: that is what sticky keys are for. A drill about the two hands is then about the two halves of the keyboard, and a unit whose name would be wrong has another in `alone`. On the keypad it is the right hand that types, or the left one when it is alone: `padFinger` in `look/keypad.ts`.
- Every typing language has its own path, from the first keys. Points, streak and shop belong to the person.
- After the last unit the path forks into branches. Each remembers its place.

## Streak

A day counts when at least one run was finished in it. A text that the clock ends, such as the rain, is no run when nobody was there to type it. A missed day is saved by a pause, if there was one before that day ended, and spends it by itself. A saved day keeps the streak together, but it does not add to its days. Pauses are won with hard challenges, one for each section of a path and one for each week, at 95 letters right out of 100; or they are bought. Three can be put aside: more are neither taken nor paid. Without pauses, whoever comes back the next day finds a page that offers to save the streak with a long exercise: about ten minutes, and it is the effort that counts. It is offered from two days in a row on, once a day, and whoever says no finds it again below the week until midnight. After two missed days the streak starts again; the longest one stays. Only the day of a fact matters, not when it arrived: a run typed offline can bring a streak back.

## Points, level, shop

One point for every letter right at the first strike, up to sixty minutes of typing a day. In a longer day the best sixty minutes count: if the first ones did, a run that arrives late from another device could take points away. The level counts all the points ever earned: level *n* needs 100 × *n*². Points are also money, and spending them never lowers the level.

## Ranks and seasons

The rank says how fast somebody writes. It comes only from official tests: two minutes on a text that the server chose and that the person has not typed before, at least 40 letters (four words a minute, or the lowest ranks would be for nobody), at least 92 letters right out of 100, on a connection. A season lasts a quarter of the year. In each one, the first three tests decide the rank (the middle one of the three); then two of the last three tests above a threshold give the next division. The next rank opens with two out of three as well, but there two slow ones clear the row, and the next test is the first of three again. A test without enough precision does not count, and every new place starts with no tests behind it. It never goes down inside a season. One rank for each pair of language and keyboard.

### Official tests

1. `POST /exams` gives a text of 3,000 letters, more than anybody types in two minutes: real sentences of the reserve (`exam` in [content](../content/README.md)), which nothing else in the app uses, without the hidden ones and the ones that the keyboard cannot type. First those that the person has never typed, then those typed longest ago. A language that keeps none aside uses all its sentences. A text that was given and never handed in counts as seen. Where there is a reserve, only the tests say what was typed: a browser could say anything about the rest, and choose its own text.
2. The text is good for ten minutes and for one run: `valid` says how long is left, and the browser counts it from when it asked, because its clock may be wrong. A page where nobody has begun closes while there is still time for the two minutes. Asking for another text closes the one before.
3. The browser types it in `flow`, stops after `seconds` from the first key, and sends the run to `POST /exams/{id}`, with the place `exam:<id>` and its key log. If the answer is lost, the same run gets the same answer again.
4. The server types the log again. Speed is the letters right in the end over the whole two minutes, so whoever stops early gains nothing, and what comes after the end is left out. The season is the one of the `day` in the run, `at` is the clock of the server.

In the browser the two minutes never stand still, not even when the window loses the focus. A test that is over waits in `localStorage` (`battuta-exam`) until the server has judged it: if the network is away the browser tries again every ten seconds, on any page and after a reload, for as long as the text is good. Whoever leaves halfway loses only that text.

| Answer | When |
| --- | --- |
| `inconsistent` | another text, place, language, keyboard or manner; a score that the key log does not give; a rhythm that no hand has; longer than the time since the text was given; a day that it cannot be anywhere; the id of another run. The text stays open |
| `expired` | after ten minutes, after another text was asked for, or after another run |
| `not_found` | the text of somebody else, or of nobody |
| `full` | the person has no room left, see the limits of the [sync](#sync). The text stays open |

A test that is too short or not precise enough is not refused: `counts` is false. It has no `seq`, so it never comes with a sync, and whoever works out a rank from the exams that they have does not need to know the rule. Its run is practice like any other.

### Leaderboards

Only between the people who have switched on the setting `boards`, are not suspended, and only if the installation wants them. Everybody else gets `forbidden`, and whoever leaves is gone from the next answer on. An administrator can take somebody out, because a well imitated way of typing deceives the server: they get `unlisted`, keep everything else, and only an administrator can put them back. Each has the first fifty, and whoever is asking with their own place if they come later.

- **Rank**: the highest one of this season, whatever the keyboard. Among people with the same one, the best speed of the tests that gave it.
- **Week**: points since Monday, by the rules of the day. No run is counted as shorter than its letters take at 25 a second, or thousands of very short ones would never fill the hour that a day has.
- **Streak**: the ones still alive.

Points and days count only when the key log was typed again and believed. That happens once, when a run is stored, and `run.points`, `run.typed` and `run.time` keep what came out, also when the person erases the key log. The week and the season are those of `day`, the local day of whoever is asking, or the one in Greenwich if it is missing.

## API

Everything is below `/api`, JSON in and out, never cached. A wrong answer is `{"error": "<code>"}`: the page translates the code. Requests that change something must come from the same origin with `Content-Type: application/json`. Those that only read are refused too when a browser says that another site has asked. `too_many_requests` comes with `wait`, in seconds. A person can have sixteen requests open at a time, an export until its last byte: one more waits three seconds, then gets that answer. A body has at most 64 KB for the account, 8 MB for a sync, 512 KB for a challenge and 256 KB for everything else.

| Request | What it does |
| --- | --- |
| `GET /info` | version, whether the owner still has to be created, settings of the installation, hidden sentences, who is signed in, its own time |
| `POST /setup` | creates the owner, with the token printed in the log of the container |
| `POST /login`, `POST /logout` | signing in, here and with `setup`, `join` and a passkey, sets the cookies and answers with the person: `me` has `reset`, for a month, if a link gave them a new password: when the last one was used, who made it, and how many in that month |
| `POST /token` | what an invite, a reset link or the token of the first start is for, before it is used |
| `POST /join`, `POST /reset` | uses an invite, or a reset link. A reset closes every session and removes the passkeys: sign in afterwards |
| `POST /name`, `POST /password`, `GET /sessions`, `DELETE /sessions/{id}`, `POST /leave` | own account. Another name asks for the password, and the old one is free again at once. A new password closes the other sessions and gives this one another cookie; `leave` erases everything |
| `POST /passkeys/login`, `POST /passkeys/login/{id}` | sign in with a passkey: the question, then the answer, within five minutes. Their bytes travel as Base64 for addresses, and `not_found` means that this address cannot have passkeys |
| `GET /passkeys`, `POST /passkeys`, `POST /passkeys/{id}`, `DELETE /passkeys/{id}` | own passkeys: list, question, answer, remove. The question asks for the password: a passkey outlives a new one |
| `POST /sync` | sends new facts and brings the missing ones |
| `GET /runs/{id}/keys` | the key log of one run |
| `GET /export` | everything about the person, in one file |
| `POST /exams`, `POST /exams/{id}` | asks for an official test, hands it in |
| `GET /boards?language=it&day=2026-12-25` | the three leaderboards, for whoever has joined |
| `GET /duels`, `POST /duels`, `GET /duels/{code}`, `POST /duels/{code}` | one-to-one challenges: own list, new one, its text, the answer |
| `POST /races`, `GET /races/{code}` (WebSocket) | live races: a new room, the way in |
| `GET /push` | the key to subscribe with, and the hour that the person has chosen |
| `POST /push`, `DELETE /push` | reminders on this browser; no more of them here, or on all browsers |
| `GET /admin/users`, `PATCH /admin/users/{id}`, `DELETE /admin/users/{id}`, `POST /admin/users/{id}/reset` | people: role, suspension, leaderboards, the way out, a link for a new password |
| `GET /admin/invites`, `POST /admin/invites`, `DELETE /admin/invites/{id}` | invites: list, new, revoke |
| `GET /admin/platform`, `PATCH /admin/platform`, `POST /admin/hidden` | settings of the installation, sentences to hide |
| `GET /admin/backups`, `POST /admin/backups`, `GET /admin/backups/{name}` | backups: list, make one now, download |
| `GET /admin/audit?before={id}` | what administrators did, the latest first, fifty at a time |

### Accounts

- **Two cookies.** One is the session, for 90 days after the last visit; a person has fifty at most, the ones used last. The other, `…-known`, stays after signing out and opens nothing. It has a seal made with the hash of the password, and says that whoever has this browser knew it.
- **Guessing.** Failures are counted for each address and for each name, and the waits grow. With a true `-known` cookie only the failures of that browser count: strangers make nobody wait in their own browser. Links and passkeys cannot be guessed, so nothing is counted there. A right password does not empty the count of the name, or the waits would say who signs in. Names of nobody in a challenge, and codes of rooms that are not there, are counted for each person.
- **Links for a new password.** An administrator makes them, and could use one. So the person is told, a reset leaves nothing of what was there before, and whoever got their password from another administrator can become one only after a link of the owner.
- **A right taken away in the middle.** A request can take minutes to send its body. So whatever changes something asks again who is there, inside its transaction (`Signed::write`): somebody signed out, suspended or erased in the meantime gets `unauthorized`, and nothing is stored. Two answers do not ask again, because nothing is left of them: the question for a new passkey, and a room for a race, which nobody can enter without a session.
- **Names.** They are the same without case, accents put together in another way, and letters of other alphabets that look alike (`fold`). A new one is also refused when it looks like that of somebody else at a glance, such as `AIdo` and `Aldo` (`outline`), or when it mixes alphabets. `Gaia` and `Gala` are two names.

### Administration

No answer below `/admin` holds anything that comes from practice, except the last day in which somebody opened the app.

- Nobody changes the owner. Only the owner changes administrators, makes them, and invites them. So nobody can suspend or erase themselves here.
- Suspending closes the sessions at once, and a change asks again who is there inside its own transaction: a request that was already on its way does not get through. Whoever is suspended, erased, or no longer an administrator also loses the links that they made. Whoever becomes an administrator loses their sessions, and the reset links that others made for them.
- Only the owner downloads a backup: it holds everything about everybody. The others see its size in whole megabytes, or it would say how much somebody has typed since the last one.
- Every action leaves a line in the audit, with names and never with secrets, in the same transaction. A command typed on the server signs with its own name, such as `$ battuta backup`, which nobody can have. Lines and links are deleted after half a year.

### Backups

`server/src/backup.rs` makes every copy: at night, by hand, before a migration, before a restore. A copy gets its name only after it was read again, and [the guide](install.md#backups) says how long it stays. A restore writes the new database next to the old one and checks it; the rename to `battuta.db.restored` is the moment when it happens. Whoever opens the folder next, the command itself or a server after a power cut, removes the log of the old database and puts the new one in its place. A database with pages of another size, such as one of 0.9.0, is written again at the start in the same way, and its old file becomes a backup.

### Sync

`POST /sync` sends what the server has not confirmed yet and brings what is new. Asking twice does no harm, so the browser repeats a request until an answer arrives.

**What travels.** The request carries

- `user`: whose facts these are. The number is chosen at random when somebody joins, up to 2⁵³ − 1, and is never given to anybody else. If somebody else has signed in from another tab in the meantime, the answer is `unauthorized` and nothing is stored;
- `cursor`: where the last answer ended, or 0;
- `latest`: what that answer said of itself, or 0: the place of the last fact that the server had then. It is after the cursor when there are more pages;
- `count` and `digest` of the runs that the server has confirmed to this browser;
- `runs`, `events` and `settings` that are still in the outbox. A run carries its `keys` if the browser has them.

The answer carries `runs` (without `keys`), `events`, `settings` and `exams` that came after the cursor, the new `cursor` and `latest`, and three things to look at: `refused`, `more` and `again`.

**Order of the facts.** Every person has a clock on the server that moves forward at each fact stored: to the time in milliseconds, or by one if it is already there. The fact keeps that value, and the cursor is one of them. A fact never moves; a setting that changes takes a new place at the end. A fact born on the server, such as an official test, takes its value from `sync::store::tick`, and its `at` is never before the `before` of the last `reset` (`sync::store::bounds`): the clock of a browser that asked for it can be hours ahead, and an older fact would disappear from every browser and still count on the server.

**Digest.** The sum, modulo 2³², of one 32-bit number for each run id: FNV-1a of its lower-case text, then the final mix of MurmurHash3. `shared/vectors/digest.json` has examples. Events, settings and exams are not in it.

**The browser, step by step**

1. It makes a fact: it stores it and puts it in the outbox, in one transaction. `at` is the time of the device, but never before the `before` of a `reset` that it knows; `day` follows from `at`. For a setting, `at` is also at least one millisecond after the `at` of the value that it replaces.
2. It sends at most 200 runs, or about 1 MB, in one request: `erase` and `reset` first, then the other events and the settings, then runs. While it has more to send, it goes on with another request. What it has already sent in this round does not have to be sent again, but stays in the outbox.
3. It applies the answer in one transaction, and only if the cursor in its store is still the one that it sent. If not, another tab was faster: the answer is thrown away.
4. If `again` is true, a backup was restored on the server. There is nothing else in the answer. The browser forgets the exams, puts every run, event and setting that it has back in the outbox, sets the cursor to 0 (`latest`, `count` and `digest` are 0 too, because nothing is confirmed now) and starts from step 2.
5. A fact leaves the outbox when it comes back in an answer, never before: the backup restored after that answer may not have it. What comes back replaces what is there, except for the key log that the browser already has.
6. A setting comes back too, with the value and the `at` of whoever won. The browser takes it, unless its own is still in the outbox, was not sent in this round as it is now, and has a later `at`.
7. What is in `refused` (ids of runs and events, keys of settings) is not valid for the server. It leaves the outbox and stays in this browser only, so it does not enter `count` and `digest`. It is sent again after an `again`, and once at the start of every visit, because it may come from a clock that ran ahead.
8. While `more` is true, or the outbox has something that was not sent in this round, the browser asks again at once.

**What a guest did** goes to the account that is opened next in the same browser, and to no other: its name is written down before anything moves. The page asks first whether it is theirs: a no erases it with its settings, and whoever goes away without an answer keeps it. The answers of a first visit left halfway go the same way. An `erase` or a `reset` of the guest stays behind, or it would apply to the account as well. The settings of the guest travel with `at` 1, so they fill what is still empty and change nothing.

**When the page goes away**, the facts of this visit that nobody has confirmed leave with one last request (`keepalive`), up to 60 KB. The rest waits for the next visit. Nobody reads that answer.

**The latest setting wins.** The server compares the `at` of the two. One that is ahead of the clock of the server is stored with the time of the server, so a device with a wrong clock does not win for ever. The browser takes the `at` that comes back.

**Erasing.** `erase` and `reset` are events: both sides apply them by the same rule, on what they have and on what arrives later. So their runs stay the same, and so do count and digest.

- `erase {before}` removes the key log of every run with `at < before`. The runs stay. On the server the ghosts of the challenges that the person made are emptied too: they are times of keys. What counts is when the text was typed (`duel.typed_at`), not when the challenge was made. A run that arrives later with an older `at` is stored without its key log.
- `reset {before}` removes every run and exam with `at < before`, every event with `at < before` that is not itself an `erase`, a `reset` or a `drop`, and on the server also the duels. Settings stay. A fact with an older `at` that arrives later is dropped without a word, even if it is still in the outbox of a device that was off: that device empties its outbox when the `reset` reaches it.
- The browser applies its own `erase` or `reset` when it makes it, and one from another device when it arrives. To erase everything, `before` is the time of the device or one millisecond after the latest `at` that it has, whichever is later.
- `drop {id}` removes the `text` events with that `id` in their data, and the body. The runs typed from it stay, for their points and days, without `lines` and key log: both would tell its words. One that arrives later is dropped without a word, and a run of it is emptied. A `reset` does not take it away: a device that knew neither of the two may type that text again, and its words must go all the same. A new name and a `drop` are always later than what they change, whatever the clock says, or an old name would come back.
- `before` can be one day ahead of the clock of the server at most, like the `at` of runs and events. An `erase` or a `reset` that was refused is forgotten by the browser, or it would go on applying it alone; the runs come back by themselves, because count and digest no longer match.
- After an `erase`, a `reset` or a `drop`, the server answers, to a repeated request too, when the data is gone from the pages of its file and from the write-ahead log too. Backups made earlier still have it. If one is restored, the browsers that know the `erase` or the `reset` send it again after an `again`.
- In a browser the rows are gone from IndexedDB at once. The files of the browser may keep the bytes until it tidies them up: no page can change that.

**Signing out.** The browser sends what is waiting, and then forgets the person: facts, texts and key logs. If something could not be sent, or was refused because the clock here runs ahead, it keeps all of it for the next time they sign in there, and says so. The other tabs hear that somebody has gone, or come, and ask the server who is here. A session that expired, or was closed from elsewhere, takes nothing away: that browser may have the only copy.

**When `again` is true.** The server looks at two things:

- The cursor and `latest` are 0, or values that a fact has or had. After a restored backup they are not: the facts stored since then have later values, because the clock follows the time. The cursor alone does not say it of a browser that is between two pages: it is old, and the backup may have it. But a setting that moved ahead after that backup is back at its old place there, and the browser has already passed it. A `reset` also takes away the values of its facts, and then a browser starts again with little to send, because the first answer brings the `reset`.
- Count and digest of the runs up to the cursor are the ones that the browser says. The server knows those of all the runs and takes away what comes after the cursor. It does not compare while there are more pages, nor when a `reset` is in the answer: the browser has not applied it yet, and the next request will do.

Key logs that a backup lost come back only from the browser that has them, if it is told `again`.

**Limits.** What stands in front of the server should let 2 MB through. If it takes less and answers 413, the browser sends less at once; after a failure it does so as well, for a slow network. The body is at most 8 MB, also after decompression, and may come with `Content-Encoding: deflate` (`CompressionStream("deflate")`). A request with more than 1000 facts is answered `too_large`. The server reads one sync of a person at a time, and opens eight of all: whoever waits longer than three seconds is answered `too_many_requests`. A body has a minute to arrive. If the session is closed while a request is on its way, the answer is `unauthorized` and nothing is stored. A fact is refused by itself, and the others are stored, when

- its text in the request is longer than 3 MB for a run, 512 KB for a setting and 32 KB for an event, without the body of a text, which can take 3 MB: it is not even opened;
- its `id` is not a lower-case UUID of version 7, or its `at` is not a whole number, or is more than a day ahead;
- its `day` does not match its `at`: no more than 26 hours from noon UTC of that day;
- the kind of its `place` is not in the table above, or a name (`place`, `language`, `layout`, key of a setting) is empty, longer than 120 characters or has something else than visible ASCII in it;
- the text of a run is longer than 256 KB, or `score` has numbers that cannot be: `right` and `kept` are at most `typed`, `time` is a day at most;
- `keys` is not Base64 with padding, does not decompress to at most 2 MB, comes after 32 MB of them in the same request, has something after its end, or is not `{k, t, h}` with three lists of the same length, keys of 1 to 64 bytes and times from 0 to 366 days: a lesson can stay open over a holiday;
- the `data` of an event is longer than 4 KB, without the body of a text, or not what its kind asks for; a setting is longer than 64 KB, or is the 501st;
- the facts of the person take more than 500 MB already, about twelve years at an hour a day: then only `erase`, `reset` and `drop` are stored, up to 50 MB more. The database counts the bytes itself (`user.bytes`);
- the title or the author of a text is longer than 480 bytes; its body is longer than 2 MB packed or 16 MB unpacked, or is not UTF-8; or the person has 20 texts already, or the request brings more than that.

An answer holds at most 2000 facts, or about 1 MB, and travels with `Content-Encoding: deflate` to whoever accepts it. `GET /runs/{id}/keys` gives the key log of one run: `{"keys": "<Base64>"}`, or `{}` if there is none.

### Export

`GET /export` is a file, `battuta-2026-12-25.json`, with one fact on each line:

```json
{
  "app": "battuta", "format": 1, "version": "0.1.0", "at": 1798150000000,
  "person": {"name": "…", "role": "user", "created_at": …, "seen_day": "…", "runs": 1200,
             "password": {"changed_at": …, "given_at": …, "given_by": "…"}},
  "sessions": […], "passkeys": […], "reminders": […],
  "settings": […], "events": […], "exams": […], "duels": […],
  "texts": [{"id": "…", "text": "…"}], "runs": […]
}
```

A guest gets the same from their browser, without what only the server has. Settings, events and runs have the shape that they have in a sync. The body of a text is not in its event but in `texts`, unpacked. There are two differences in a run: `keys` is the key log itself, `{"k", "t", "h"}`, so that no tool is needed to read it, and `points` is what the server has worked out, or `null`. Exams and duels also have their texts. Of the password there is when it was changed, and who made the last link that gave one. Secrets are left out: no password, no passkey, no address for reminders. The audit is left out too: its lines have only names, and a name can go to somebody else later.

### One-to-one challenges

A run that somebody has just typed becomes a text for somebody else. The server types it again and keeps the text, the speed, and the *ghost*: when each letter was reached, to a quarter of a second, as often as the page looks at it. The exact times would show the other person how somebody types. A text left in the middle ends with its last whole word.

- `to` is a name. One that does not exist, somebody who is suspended, and somebody who has switched off the setting `duels` all give `not_found`. Without a name, the first one who answers through the link is the other.
- Only the two people of a challenge see it, or anybody signed in while it waits for whoever has the link. For everybody else it is `not_found`.
- A text of one's own (`text:`) is never a challenge: it would show it to others. Nor is a run older than an `erase` or a `reset`: its times are gone.
- Only prose in a language of `content/`, without characters that nobody sees and without words longer than a line, and the answer is the whole text typed in `flow`: `inconsistent` if it is not.
- `me.duels` of `GET /info` says how many wait for this person: the header shows it on every page.
- A text with accents goes to a keyboard without them too: there the plain letter types the accented one, `?` any other sign that it lacks, and the key log says what the text has.
- The first answer counts. The same person who sends one again gets the row as it is, so a page can repeat a request that was lost.
- Somebody can have fifty challenges open, five of them for the same person, and five hundred with the answered ones: then `full`, whether the name exists or not. After 60 days they go away.
- The runs of one person are typed again one at a time, those of a sync and of an official test too, and the leaderboards wait for the same turn.

### Live races

A room lives in memory only: its code is five letters to say aloud, without vowels and without those that look alike. Everybody hears `room` when they come in, with the language of the race, and the others at most ten times a second; whoever made it comes in first and is the host. The host sends `start`, and everybody gets the text with `room` and then `count`. When the count is over, `room` says `running`: from then on positions travel, at most ten times a second. At the end each sends the run.

- **Places come from the server.** It types the run again and measures the time from the start of the race until the run is here, whatever the run says. Who lost the connection in the meantime is believed as far as the times of the log go, or the network would have typed for them. The most letters a minute, right in the end, win: a masher who arrives first has few of them. A run that began before the text was there, that was not typed in `flow`, or that no hand has typed, gets no place.
- A race is over when everybody has arrived or left, three minutes after the first arrival, or after ten minutes. Then the host can start another, with a text that the room has not seen.
- Whoever comes during the count takes part. Later they watch, and are in the next race.
- Whoever loses the connection has 20 seconds to come back, with the same place in the room; in the middle of a race also later. Closing the socket on purpose, without a code or with 1000, leaves at once. When the host leaves, the one who has been here longest is the next.
- A room with nobody inside goes away after a minute. There are a hundred rooms at most, three for the same person.
- The server asks for a sign of life every 20 seconds, so proxies do not close a quiet room.

After any other number, or none, the network is gone: the page goes back in by itself, and the text goes on in the meantime. Browsers do not tell a page why a WebSocket was refused, so the server opens it and closes it again with a number:

| Code | Why | What the page does |
| --- | --- | --- |
| 4000 | a message that nobody understands: the page is older than the server | says so, and loads itself again when asked |
| 4001 | signed out, or suspended: at most twenty seconds later | asks who is there |
| 4004 | there is no such room | says so |
| 4009 | the room is full | says so |
| 4010 | the same person came in from another window | says so, and does not come back by itself, or the two would push each other out for ever |
| 4029 | too many messages, or none read for too long | says so, and goes back in when asked |
| 4030 | this person has tried too many codes of rooms that are not there | says so |

### Reminders

The server knows no time zones: the browser works out the moments of the next 30 days, each with its local day, and sends them again at every visit, also from a browser without reminders of its own, with `null` as subscription. A person has one hour, on every browser that asked for reminders and is still signed in, up to the ten used last. A moment has to be in its day. At most one reminder a day goes out, none on a day that already has a run, and none more than an hour late or after midnight. It is an empty message, so the notification service learns nothing: the service worker writes the text. Until somebody asks for a reminder there is no key, and no request to anybody.

## Offline

`web/worker/` is the service worker. The page starts it three seconds after it is ready, so that the first visit does not pay for it.

- `worker/build.ts` writes `sw.js` after the build, with the list of all files and their sizes. All the pages and all the looks are kept at once, but not the administration, and with them the keyboards and what the first units of every language need. The page asks for what the next five units, the games, the speed tests, the exercises on slow words, the challenge of the week and the save of a day are made of (`app/quiet.ts`), again whenever the person, the unit or the keyboard changes. The other texts are kept when they are used, or all together if the person asks for it, or opens the installed app for the first time. A page of a book brings the whole book.
- Every file below `/assets/` has its hash in its name, so the page decides the version: parts of two versions never meet. The page is kept only together with all the files it needs.
- The files of `looks/` keep their names, so the version of the worker is worked out from what they hold too, and a new one asks for them again.
- A new version may be opened without a network. So its worker takes what was used in the version before and every text that the stops ask for, also the ones that the version before did not have. When something does not arrive, the version before stays in its place, and the browser tries again at the next visit.
- Then the new worker takes over at once, but the page that is open stays as it is, with its own files. It takes the new version when it goes to another page (`renew` in `app/router.svelte.ts`), never in the middle of a stop. Files of the version before go when no other page is open.
- When the server no longer has a file, the page loads itself again, from the server.
- Answers of `/api` are never kept: the facts are in IndexedDB.

A reminder reaches the worker without any text. The page leaves the words for it in the cache, in the language of the interface. A visit takes away the reminder that is still on the screen.

The icons come from `node tools/icons.ts`.

## State

`web/src/state/app.svelte.ts` holds the facts in the memory of the page, and pages read everything from there. What follows from the facts is worked out when somebody reads it, and again only after one of its inputs has changed.

- **At the start** the last answer of the server says who is here, their facts are read from the disk, and the page is shown. Then the server is asked. Only a browser that has never had an answer waits for it, four seconds at most, because it decides which page comes first. A new device also waits for the past of its person: four seconds for the first answer, then as long as there is more, and the page counts the runs that arrive (`arriving`). When the network goes away before the end, `whole` stays false and the header says that something is missing. `change` remembers the new answer at once: after signing out, a start without a network must not show the pages of whoever has gone away.
- **A clock that is wrong** gives wrong days. Every answer of `GET /info` has the time of the server: when the two are half a day or more apart, the header says so, and until then nothing there or on the path speaks of days in a row. They are right again once the clock is.
- **A session that ends elsewhere**, because it is old or somebody has closed it, takes nobody by surprise: the person stays in the memory of the page until they sign in again or choose to play as a guest. What they are typing is kept for them, and every other page is the question to sign in (`app.gone`). If they sign in from another tab, this one goes on. When it is somebody else who signs in, the question stays until their own facts are here.
- **After a run** `finish` gives back what it has changed. Its day is the one of its first press: whoever began before midnight has saved that day. The runs in memory have no key logs; `strokes` and `withKeys` fetch them.
- **Settings** that this version does not know, or that make no sense, count as not chosen, and stay as they are where they are kept. `web/src/state/settings.ts` has a check for each. Until somebody chooses them, language and keyboard are a guess.
- **The language of the interface** is the setting `locale`. Paraglide remembers it in the browser; on another device it is taken over at the next start, never in the middle of a page.
- **A text** comes from `exerciseAt(place)`, in `web/src/state/exercise.ts`: all that a lesson needs, for each place that the browser can resolve. A review is made of the pairs that went wrong in the run that asked for it.
- **How much somebody looks at the keys** is in two lines, `start:it` and `start:it.covered`. The first visit asks for them, and the page `/free/covered` whenever somebody wants: `web/src/learn/look.ts` puts them together. They are no part of the usual speed, but for the covered one that comes before anything else: it is the first of the usual speeds, and the stars of the first stops are counted with it. What is typed with the hands covered is no part of the mistakes and of the times of the keys. Runs at `test:60s.sentences.covered` come from version 0.9.0, which had them as speed tests: they stay in the list of the exercises, and are no part of the usual speed either.
- **What has not been typed for long comes back.** `web/src/learn/due.ts` works out from the runs which characters are due, and `exerciseAt` gives them to `textFor`. A stop of words or sentences, or a review, begins with three of them at most, and `Text.back` names them. The page of the keys announces them until the last unit of the path, because its texts and most of those of the branches are typed as they are written, and says since when each key was not pressed. [The rule](research/metrics.md#what-has-not-been-typed-for-long).
- **Half of the slow pairs have no exercises**, unless the setting `compare` is off: `web/src/learn/turns.ts` says which, from the pair and from the number of the two weeks alone, so every computer leaves out the same ones and nothing is stored. The halves change places every second Monday. Only what the app chooses leaves them out, the texts and the advice: what somebody asks for (`pairs:`) and the pairs that went wrong before a review are always given. The page of the slow pairs says [whether exercises help](research/metrics.md#do-the-exercises-on-slow-pairs-help), once `web/src/metrics/compare.ts` can tell.
- **The slow pairs** of the person come from `web/src/state/numbers.ts`, which reads each key log once and keeps its numbers only in the memory of the page. `recentNumbers` gives those that advice wants, `numbersIn` those of any runs. A text waits a fifth of a second for them, then does without: so they are worked out before the text is made ahead. The words and the sentences of the unit about them begin with a line that names the four slowest.

Tests of `.svelte.ts` files begin with `// @vitest-environment client`: otherwise Svelte prepares them for a server, where nothing is remembered.

## Screens

The address says what is on the screen, without any language in it. `web/src/app/routes.ts` lists all of them; every page is a part of its own, loaded when needed. The first visit to the path has to stay within [the budgets](../tools/budgets.json).

- **Who may open what** is decided in one place, `web/src/app/gate.ts`. Whoever has to sign in finds the question at the address they wanted: once `app.change` knows who they are, the page is there. The page itself does not change the address. The question never takes the place of a lesson that has begun: it waits for the next page.
- **A page stays until the next one is here.** Then its title takes the focus, unless the new page has already put it somewhere. A page that is empty without something else exports `ready`, and the one before it waits for that too: the text of a lesson, the chapter of a book. When it takes more than a third of a second (`hold`), the ball of the name in the header bounces, or three points stand after the name with less motion. A page that can only ask the server once it is open shows `web/src/app/Wait.svelte` meanwhile.
- **The text of the space bar is made ahead**, while somebody looks at the path, at the end of a stop, at the last question of the first visit or at the page Free: `prepare` waits until the ball has landed, and `readyAt` keeps the text for as long as nothing that it is made of changes (`web/src/pages/lesson/ahead.ts`).
- **A new version** is taken at the next change of page, never in the middle of one: when `info.version` changes, `go` reads the address again instead of changing it. A part of the app that is gone after an update does the same, once.
