# Roadmap

Version 1.0 has everything that was planned for it. [PRODUCT.md](../PRODUCT.md) says what that is, and the [releases](https://github.com/ImJstNickDev/battuta/releases) say which version is the latest. After it come the languages and the keyboards that people [bring](translate.md), and what they ask for in the [issues](https://github.com/ImJstNickDev/battuta/issues).

## What we do not know yet

- **How it works with real keyboards on Windows and macOS.** The [keyboards](../content/layouts) come from the data of the systems. The tests press the keys of a US keyboard in Chromium, Firefox and WebKit, and those of an Italian one in Chromium only. Nobody has tried them by hand on those two systems yet. If a key is wrong, [say which one](https://github.com/ImJstNickDev/battuta/issues/new?template=problem.yml).
- **How people learn with it.** The [numbers about the course](research/course.md) come from made-up people. How long a stop lasts, how many reviews it asks for and which thresholds are right, in `shared/params.json`, wait for real exercises.
- **How it works for somebody who uses a screen reader every day.** [What was checked](accessibility.md) comes from the browser and from a program that used Orca. No person has tried it yet.

## Not in 1.0

- Languages written from right to left, alphabets whose letters join, Chinese, Japanese and Korean: [what is not there yet](translate.md#what-is-not-there-yet).
- Lessons on a touch screen. On a phone you read your progress and change your settings; with a keyboard connected to it you can type.
- E-mail. Links for invites and for new passwords are sent by hand.

## Limits checked at every change

| What | Limit |
| --- | --- |
| JavaScript before the first key can be typed, compressed | 120 KB |
| Everything that a first visit needs before the first key, compressed | 180 KB |
| Course and words of the first lesson, compressed | 40 KB |
| Fonts of a first visit | 50 KB |
| The largest typeface of the shop | 40 KB |
| Our own work per key press (p95) | 1 ms |
| Layouts per key press | 0 |
| Docker image | 30 MB |
| Memory when idle | 20 MB |
| Time to stop | 3 s |

The weights are in [`tools/budgets.json`](../tools/budgets.json), what a key press costs in `web/bench/run.ts`, the image in `tools/image.ts`.
