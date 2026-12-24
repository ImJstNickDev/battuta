# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who want to type without looking at the keyboard, at any starting level:

- **Starting from zero.** They may look at their hands during the first hours.
- **Fast, but looking at the keys.** They will be slower than before for weeks. They need to know it in advance, and they need two separate curves: the old way is the finish line, not the daily comparison.
- **Already typing without looking.** They skip the letters and work on slow pairs, accents, digits and symbols.

They practise at a computer with a physical keyboard, a few minutes a day. On a phone they only read their progress and change settings.

A second person matters: the administrator who installs Battuta on their own server for family, friends, a class or a small group. They invite people and never see how anyone performs.

## Product Purpose

Teach people to write without looking at the keyboard. That is the certain benefit. Speed comes with hours and is not promised to everyone.

Success means that a person keeps their eyes on the screen in everyday writing, and can tell whether they are improving from numbers that are larger than the noise.

## Positioning

Every day a session of about twelve minutes is ready, built from the person's own typing, and at least 70% of it is real text. Progress is announced only when it can be measured. Practice and ability are two separate scales, so time spent never passes for skill.

## Operating Context

- Self-hosted: one container behind a reverse proxy, no e-mail, no external services, no telemetry.
- The work happens in the browser, offline too. The server keeps the data and syncs it at the end of a session.
- Three independent settings: interface language, language of the words, physical keyboard.
- Italian and English at launch, for the interface and for the words. New languages must not need code.
- Keyboards at launch: Italian (Windows, Linux, macOS), US, UK, US International.

## Capabilities and Constraints

- Guided path, speed tests, own texts, code and symbols, three games.
- The daily session: warm-up, new keys or slow pairs inside real words, unseen real text, short sprints, relaxed typing, a one-screen summary with a single piece of advice.
- A mistake shows at once and does not block. Backspace works. Blocking is an option.
- Four headline numbers: typical speed with its range, accuracy at the first strike, time lost per minute by cause, minutes of practice. Everything else is in the details.
- Level, from 0 to 100: practice only. Names from Novice to Master (Novizio to Maestro).
- Grade, from Largo 3 to Prestissimo: ability only, earned with official tests on unseen text. It does not drop by itself.
- Weekly goal, four days out of seven by default. A missed day resets nothing. No lives, no guilt.
- Leaderboards only for people who join them. Guests only if the administrator allows them.
- Key timings are kept until the person deletes them, and are never shown to administrators.
- Limits checked at every change: 35 KB of JavaScript before the first key, 110 KB for a first visit, 40 KB of fonts, no layout per key press.
- Oldest browsers: Chrome 123, Firefox 128, Safari 18.

Undecided: the visual direction. Two prototypes are being compared, see [docs/research/visual-directions.md](docs/research/visual-directions.md).

## Brand Commitments

- The name is **Battuta**: in Italian a keystroke, a line on stage, a bar of music and a witty remark.
- Grade names are musical tempo markings and stay the same in every language.
- Plain words. The interface tells no story about itself and praises only what was measured.
- Every mark on the screen carries information. If removing it loses nothing, it goes.

## Evidence on Hand

- The research behind the method, the metrics and the design, with sources and with the claims nobody checked twice: [docs/research](docs/research/README.md).
- No users yet: no testimonials, no usage data, no measured learning results. Never invent them. Simulated data is labelled as simulated.

## Product Principles

1. The text to type is the most important thing on the screen.
2. Say what is known, how well it is known, and nothing more.
3. Real text first; exercises are the side dish.
4. The person decides: goal, pace, helps, what is kept and what is shown to others.
5. Nothing waits for the network, and nothing slow stands between the key and the screen.

## Accessibility & Inclusion

- WCAG 2.2 AA, with at least 7:1 for the text to type.
- Meaning never depends on colour alone.
- People can say which fingers they use, and the course follows.
- Everything works from the keyboard, with a screen reader, with reduced motion, in forced colours and at 400% zoom.
- No more than five thick stripes side by side on more than a quarter of the screen, for photosensitive people.
- Level names have masculine, feminine and neutral forms in Italian.
