# Latency bench

`pnpm bench` types 200 characters on the page of a lesson, the same component as in the app, with its hands, its counters and its sounds on, and counts what the browser does for each key. CI runs it at every change. It fails when a key press causes a layout, changes the style of more than 24 elements before its frame, or takes more than 1 ms of our own code at the 95th percentile. A slow result is measured up to three times, because a busy machine is slow now and then and slow code always is. The same limits hold for a text of 1,200 letters and for code, in the largest letters and with the speed counted beside them.

The counts come from a text without mistakes. After a mistake a line says in words what happened, and those words take room: they come after the frame that turns the letter red, so nobody waits for them. The times are those of a text where one press in twenty is wrong.

Counts come from Chromium traces and are exact. Times depend on the machine, so they are only meaningful next to the `blank` row, which listens to the same keys and draws nothing. On 25 December 2026, on a machine that was busy with other work, a lesson took 0.29 ms at the median and 0.63 ms at the 95th percentile, `blank` 0.17 and 0.31.

## With the looks of the shop

The gate wears the ball with the most lines in its drawing, and the typeface of the highest level. `pnpm bench looks` wears every ball in turn, with one typeface after the other, and fails when one of them causes a layout or changes more elements than the rest. On 25 December 2026 none did: 17 to 18 elements for each key, no layout, and 0.41 to 0.53 ms of our own code at the median, `blank` 0.29 on the same busy machine. The keys came every 25 to 45 ms, faster than anybody types. Trails and celebrations play only when nobody types.

## Why one element per letter

There are three common ways to draw a text while someone types it:

- **spans**: one element per letter, whose class changes;
- **highlight**: one text node, colored through the CSS Custom Highlight API;
- **canvas**: everything drawn by hand.

The rule we set before measuring: keep spans, the simplest and the most accessible, unless another way is at least 1 ms faster at the 95th percentile in every browser. The code of the comparison is in version 0.9.0, among the files of the bench.

Measured on 24 December 2026 on a desktop Linux machine: Chrome 160 and Firefox 162 directly, WebKit 27.2 in Playwright's Ubuntu container, all headless. Each row is 200 key presses, 25 to 45 ms apart. "Work" is our own code. "Painted" goes from the key press to the end of the frame that shows it.

| Browser | Text | Surface | Work p95 (ms) | Painted p50 (ms) | Painted p95 (ms) |
| --- | --- | --- | --- | --- | --- |
| Chromium | 300 | blank | 0.05 | 1.64 | 15.29 |
| Chromium | 300 | **spans** | 0.11 | 3.38 | 16.27 |
| Chromium | 300 | highlight | 0.12 | 1.68 | 16.40 |
| Chromium | 300 | canvas | 0.11 | 1.58 | 15.46 |
| Chromium | 1,500 | blank | 0.05 | 1.83 | 16.03 |
| Chromium | 1,500 | **spans** | 0.11 | 2.15 | 16.53 |
| Chromium | 1,500 | highlight | 0.11 | 2.15 | 16.53 |
| Chromium | 1,500 | canvas | 0.19 | 2.72 | 16.33 |
| Firefox | 300 | blank | 0.04 | 0.30 | 0.46 |
| Firefox | 300 | **spans** | 0.14 | 1.14 | 1.62 |
| Firefox | 300 | highlight | 0.18 | 0.98 | 1.52 |
| Firefox | 300 | canvas | 0.36 | 0.56 | 0.78 |
| Firefox | 1,500 | blank | 0.04 | 0.32 | 0.52 |
| Firefox | 1,500 | **spans** | 0.12 | 2.12 | 2.92 |
| Firefox | 1,500 | highlight | 0.18 | 1.20 | 2.32 |
| Firefox | 1,500 | canvas | 0.80 | 1.06 | 2.54 |
| WebKit | 300 | blank | 0.06 | 8.14 | 16.10 |
| WebKit | 300 | **spans** | 0.10 | 8.66 | 16.46 |
| WebKit | 300 | highlight | 0.12 | 10.06 | 16.20 |
| WebKit | 300 | canvas | 0.26 | 7.96 | 16.12 |
| WebKit | 1,500 | blank | 0.06 | 9.14 | 16.26 |
| WebKit | 1,500 | **spans** | 0.10 | 8.42 | 16.12 |
| WebKit | 1,500 | highlight | 0.12 | 9.74 | 17.54 |
| WebKit | 1,500 | canvas | 0.46 | 8.86 | 16.42 |

**Result: spans stay.** No alternative is 1 ms faster at the 95th percentile, in any browser. In Chromium and WebKit the waiting is for the next frame of the screen, and the blank page waits just as long.

## What it does not measure

- The keyboard, the operating system and the screen add their own delay, usually more than all of the above.
- Headless browsers have no real screen: "painted" ends when the page has finished its frame, not when the light changes.
- One machine, one run per row. Differences below a millisecond between rows can be noise.
