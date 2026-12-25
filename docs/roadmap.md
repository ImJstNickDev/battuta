# Roadmap

Version 1.0 has everything that was planned for it: nothing was left for later. What comes next are the languages and the keyboards that people bring ([how](translate.md)), and what they ask for in the [issues](https://github.com/ImJstNickDev/battuta/issues). [What is not there yet](translate.md#what-is-not-there-yet) says which languages need more than a folder.

| Part | Contents | How we know that it works |
| --- | --- | --- |
| The path | Typing, keyboards, key log, course, texts, lesson, the path as steps or as a road | made-up learners with different weaknesses reach the end of the path, and every character of the Italian keyboard passes the tests |
| Accounts | First start, sign in, passkeys, invites, sync, administration, guests, export, backups | two browsers agree after working offline, and a backup can be restored |
| The game | Points, levels, streak, shop, ranks and seasons | the server gives the same numbers as the browser from the same key logs |
| Branches | Typing, code, books, office, numbers, tongue twisters, terminal, names and places | every branch can be typed on every keyboard of its language |
| With others | Speed tests, own texts, games, leaderboards, challenges, live races | the server rejects an inconsistent key log |
| Everywhere | Offline use, WCAG 2.2 AA, reminders, progress on the phone | a day of practice works offline and with the keyboard alone |
| Guides | Installation, backup and translation | an installation that follows the guide runs behind a proxy |

## Limits checked at every change

| What | Limit |
| --- | --- |
| JavaScript before the first key can be typed, compressed | 120 KB |
| Everything a first visit downloads, compressed | 180 KB |
| Course and words of the first lesson, compressed | 40 KB |
| Fonts of a first visit | 50 KB |
| The largest typeface of the shop | 40 KB |
| Our own work per key press (p95) | 1 ms |
| Layouts per key press | 0 |
| Docker image | 30 MB |
| Memory when idle | 20 MB |
| Time to stop | 3 s |

The weights are in [`tools/budgets.json`](../tools/budgets.json), what a key press costs in `web/bench/run.ts`, the image in `tools/image.ts`.
