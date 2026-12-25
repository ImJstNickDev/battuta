# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who want to type without looking at the keyboard, at any starting level:

- **Starting from zero.** They may look at their hands during the first hours.
- **Fast, but looking at the keys.** They will be slower than before for weeks. They need to know it in advance, and they need two separate curves: the old way is the finish line, not the daily comparison.
- **Already typing without looking.** They skip the letters and work on slow pairs, accents, digits and symbols.

They practice at a computer with a physical keyboard, a few minutes a day. On a phone they only read their progress and change settings.

A second person matters: the administrator who installs Battuta on their own server for family, friends, a class or a small group. They invite people, and the administration never shows them how anyone performs. Whoever holds the server has its files, and an administrator who gives out a new password could use it first: that person is told.

## Product Purpose

Teach people to write without looking at the keyboard. That is the certain benefit. Speed comes with hours and is not promised to everyone.

Success means that a person keeps their eyes on the screen in everyday writing, and can tell whether they are improving from numbers that are larger than the noise.

## Positioning

A long path in the classic order, from F and J to whole pages, cut into stops of one to three minutes: press the space bar and the next one starts. It is a game all the way: a ball that climbs, stars, points, a shop, days in a row, ranks and seasons. And it is honest: practice and ability are two separate scales, so time spent never passes for skill, and progress is announced only when it can be measured.

## Operating Context

- Self-hosted: one container behind a reverse proxy, no e-mail, no telemetry. Only reminders use an outside service, the one of the browser.
- The work happens in the browser, offline too. The server keeps the data and syncs it at the end of a session.
- Three independent settings: interface language, language of the words, physical keyboard.
- Italian and English at launch, for the interface and for the words. New languages must not need code.
- Keyboards at launch: Italian (Windows, Linux, macOS), US, UK, US International.

## Capabilities and Constraints

- The path: about 70 units and 600 stops for each language to type, the same for everybody. F and J, then D and K, S and L, the little fingers, the whole home row, the row above, the row below, words, accents, capitals, marks, digits, real texts. Whoever already knows a part takes its challenge and jumps over it.
- Then it forks, and several branches can be followed at once: typing, code, books, office, numbers, tongue twisters, terminal, names and places.
- Two views of the same path, as steps or as a road of keys. The person chooses.
- The length of a stop follows the speed of the person: the minutes stay the same, the text grows.
- In lessons a mistake stops the ball until the right key comes. In the settings: go on, or restart the word. In speed tests the text goes on, and a skipped or added letter never spoils the rest.
- Speed tests, own texts, games, one-to-one challenges, live races for up to eight people.
- Four headline numbers: typical speed with its range, accuracy at the first strike, time lost per minute by cause, minutes of practice. Everything else is in the details.
- Level, from 0 to 100: practice only. Names from Novice to Master (Novizio to Maestro). It counts all the points ever earned.
- Points are also money: balls and metronomes, colors, key sounds, trails, celebrations, typefaces, titles, plates, pauses. Spending never lowers the level. Some looks can only be won. Nothing costs real money, ever.
- Rank, from Largo 1 up to Prestissimo: ability only, earned with official tests on unseen text. Seasons last a quarter of the year; three tests place everybody at the start of each. Inside a season it never goes down.
- Streak: days in a row, and one stop is enough for a day. Pauses save a missed day; they are won with hard challenges, or bought. Without pauses, a long exercise the day after saves it: the effort counts, not the result. No lives, no guilt.
- Reminders only for whoever switches them on, at the hour they choose. Sounds are off until somebody wants them.
- Leaderboards only for people who join them. Guests only if the administrator allows them.
- Key timings are kept until the person deletes them, and are never shown in the administration.
- Light, without counting bytes: no heavy libraries, less than 180 KB to start typing. No layout per key press: that one is measured at every change.
- Oldest browsers: Chrome 123, Firefox 128, Safari 18. Every page was tried in each of them on 25 December 2026, with the images of Playwright 1.42 and 1.46.

The look is decided and written down in [DESIGN.md](DESIGN.md).

## Brand Commitments

- The name is **Battuta**: in Italian a keystroke, a line on stage, a bar of music and a witty remark.
- Rank names are musical tempo markings and stay the same in every language.
- Plain words. The interface tells no story about itself and praises only what was measured.
- Every mark on the screen carries information. If removing it loses nothing, it goes.

## Evidence on Hand

- The research behind the method, the metrics and the design, with sources and with the claims nobody checked twice: [docs/research](docs/research/README.md).
- No users yet: no testimonials, no usage data, no measured learning results. Never invent them. Simulated data is labeled as simulated.

## Product Principles

1. The text to type is the most important thing on the screen.
2. Say what is known, how well it is known, and nothing more.
3. Real text first; exercises are the side dish.
4. The person decides: pace, helps, what is kept and what is shown to others.
5. Nothing waits for the network, and nothing slow stands between the key and the screen.

## Accessibility & Inclusion

- WCAG 2.2 AA, with at least 7:1 for the text to type.
- Meaning never depends on color alone.
- People can say which fingers they use, and the course follows.
- Everything works from the keyboard, with a screen reader, with reduced motion, in forced colors and at 400% zoom.
- No more than five thick stripes side by side on more than a quarter of the screen, for photosensitive people.
- Level names have masculine, feminine and neutral forms in Italian.
