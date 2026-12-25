# Roadmap

Each group ends with something that can be checked, not with a date. Version 1.0 has all of them: nothing is left for later.

Release [0.1.0](https://github.com/ImJstNickDev/battuta/releases/tag/v0.1.0) holds the foundations: repository, images, a page and an API that talk to each other, the latency bench. The look is approved and written down in [DESIGN.md](../DESIGN.md).

| Group | Contents | Finished when |
| --- | --- | --- |
| 1. The path | Typing, keyboards, key log, course, texts, lesson, the path as steps or as a road | simulated learners with different weaknesses reach the end of the path, and every character of the Italian keyboard passes the tests within the latency limits |
| 2. Accounts | First start, sign in, passkeys, invites, sync, administration, guests, export, backups | two browsers agree after working offline, and a backup can be restored |
| 3. The game | Points, levels, streak, shop, ranks and seasons | the server gives the same numbers as the browser from the same key logs |
| 4. Branches | Typing, code, books, office, numbers, tongue twisters, terminal, names and places | every branch can be typed on every keyboard of its language |
| 5. With others | Speed tests, own texts, games, leaderboards, challenges, live races | the server rejects an inconsistent key log |
| 6. Everywhere | Offline use, WCAG 2.2 AA, reminders, progress on the phone | a whole day of practice works offline and with the keyboard alone |
| 7. Version 1.0 | Guides for installation, backup and translation | `v1.0.0` runs behind a proxy, installed by following the guide |

## Limits checked at every change

| What | Limit |
| --- | --- |
| JavaScript before the first key can be typed, compressed | 35 KB |
| Everything a first visit downloads, compressed | 110 KB |
| Fonts | 40 KB in two files, plus 12 KB in the code section |
| Our own work per key press (p95) | 1 ms |
| Layouts per key press | 0 |
| Docker image | 12 MB |
| Memory when idle | 20 MB |
