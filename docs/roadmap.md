# Roadmap

Each phase ends with something that can be checked, not with a date.

Phase 0 is finished: it is release [0.1.0](https://github.com/ImJstNickDev/battuta/releases/tag/v0.1.0). Phase 1 is under way.

| Phase | Contents | Finished when |
| --- | --- | --- |
| 0. Foundations | Repository, licences, CI, images, a page and an API that talk to each other, latency bench | `v0.1.0` can be downloaded, starts with `compose.yml` and stays within its limits |
| 1. Look | Two visual directions as prototypes to type in: session, home, results | one is chosen and written down in `DESIGN.md` |
| 2. Engine | Typing, keyboards, Italian and English words, key log, metrics | every character of the Italian keyboard passes the tests within the latency limits |
| 3. Guided path | First test, generated path, daily session, advice, results | simulated learners with different weaknesses move forward and get the right exercise |
| 4. Server | Accounts, passkeys, invites, sync, admin panel, guests, export, backups | two browsers agree after working offline, and a backup can be restored |
| 5. Modes | Speed tests, official tests, levels, grades, leaderboards, own texts, code, games | the server rejects an inconsistent key log |
| 6. Polish | Personal settings, offline use, WCAG 2.2 AA, phone view of the progress | a whole day of practice works offline and with the keyboard alone |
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
