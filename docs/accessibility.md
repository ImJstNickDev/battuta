# Accessibility

Battuta aims at WCAG 2.2, level AA. This is what was checked, how, and what is not there.

**Nobody who uses a screen reader every day has tried it yet.** Orca was, by a program that pressed the keys and read what Orca said. If you use Orca, NVDA, JAWS, VoiceOver or TalkBack, please tell us what is wrong: that is worth more than this page.

## How it was checked

In a browser, on the real pages, in light and dark: the path, a lesson and its end, the games, the shop, ranks, challenges, practice, progress, settings, administration, setup and a live race.

- Only with the keyboard, writing down where the focus goes and whether it can be seen. The main line was also walked in Firefox and WebKit.
- With Orca 48, in Firefox and in Chromium: the first visit, a wrong password, the path, a stop and its end. A program typed the whole stop only from what Orca said.
- The names, roles, headings and landmarks of every page, and every sentence that the page gives to a screen reader while it is used.
- Contrast on the pixels of the pages: all of them in the plain colors, the largest ones in every set of the shop. In a lesson several layers of text lie over each other and pixels say little: there `colours.test.ts` works it out from the colors.
- A window of 320 by 256, which is a page enlarged four times. Letters, words and lines spaced as the guidelines ask. Forced colors. Less motion.
- The path, a lesson, its end and the shop as people see them who do not see red, green or blue, or no color at all.
- With [axe-core](https://github.com/dequelabs/axe-core) 4.14, all its rules for WCAG 2.2 A and AA and for good practice, on 50 pages: light and dark, computer and phone. It found nothing. It cannot judge the contrast where layers lie over each other: the pixels above did.

`web/tests/access.spec.ts` repeats a part of it at every change, and `colours.test.ts` checks every set of colors.

## How it works

- **Keyboard.** Everything that can be pressed is reached with Tab. Arrows are a shorter way in the shop, never the only one. Space presses the one big button of the page, unless the focus is on something that uses it. In a lesson Tab goes on, as everywhere, and Esc pressed twice leaves.
- **A lesson, listened to.** When a line begins the whole line is said, then the key to press and its finger. Groups that are not words are spelled. After that something is said only after a pause of half a second: what was pressed by mistake, what goes there. The same mistake twice is said twice, and a word that comes back in the echo is said again. In a race a voice says when to begin.
- **What went wrong, and what has changed,** is said from a `div` with `aria-live` that is on the page before its words are. Orca in Firefox stays silent for a `role="alert"` that arrives with its text, and for a `role="status"` when something else changes at the same moment.
- **A new page** puts the focus on its title. At the end of a stop the title carries points, stars and what comes next.
- **Color** never says anything alone. A mistake has a line under the letter and a sentence, a day has its name and state, a star that is missing says so.
- **A step taller than the window** shows its top, where its name is, when the keyboard reaches it.
- **Spaced letters.** The drawings measure how much room the person puts between letters, and make place for it.

## Criterion by criterion

| Criteria | |
| --- | --- |
| 1.1.1, 1.3.1, 1.3.2 | Drawings that say something have a name, the others are hidden. Headings, lists, groups and landmarks are real ones |
| 1.3.4, 1.3.5 | Any orientation. Fields for name and password say what they are to the browser |
| 1.4.1 | Checked for the three kinds of color blindness, and without color, on the pages named above |
| 1.4.2 | Sounds are short, and off until somebody switches them on |
| 1.4.3, 1.4.11 | Text is at 4.5 or more, the text to type at 7. Two things stand out less. A wrong letter already typed is at 3 in the dark, and is always 24 pixels or more. The fill of the steps and of the bars, which goes down to 1.3 against the ground: what it means is also written, or told by shape or place |
| 1.4.4, 1.4.10, 1.4.12 | Checked at 320 by 256 and with spaced text. At that size some numbers inside the charts go away: they are written below |
| 1.4.13 | Nothing appears only under a pointer |
| 2.1.1, 2.1.2, 2.1.4 | No trap. No single letter is a command outside a lesson |
| 2.2.1, 2.2.2 | See below for the games against time. What moves without being asked stops by itself within five seconds, except the ball of the beat, which is the game |
| 2.3.1 | Nothing flashes more than three times a second |
| 2.4.1 to 2.4.7, 2.4.11 | Titles, order, visible focus, never covered |
| 2.5.1 to 2.5.8 | Steps can be swiped and a file can be dropped, and both have a button too. What can be pressed is at least 24 pixels |
| 3.1.1, 3.1.2 | The text to type has its own language |
| 3.2.1 to 3.2.6, 3.3.1 to 3.3.8 | Mistakes in a form are said in words and take the focus. A password can be pasted, or replaced by a passkey |
| 4.1.2, 4.1.3 | Names, roles, states and messages, read from the accessibility tree |

## What is not there

- A lesson needs a keyboard with keys: it teaches to type. It was not made for voice control or switches, and not tried with them.
- The rain and the beat follow the pace of who plays, and the echo waits, but all three were made to be seen: a screen reader has little time to say the next letter. They are stops of the path. Any result there is enough to go on, or "I know this already" jumps over the whole unit.
- The sprint, the tests in seconds, the race and the rain have a time that cannot be made longer.
- While somebody else races, a screen reader says the place at every quarter of the text, not how far the others are.
- The view of the path as a road has the same words and buttons as the steps, and nothing about the drawing.
- With Orca the space bar presses the big button also while somebody reads the page. Other screen readers may keep that key for themselves: the button is there with its whole name, and Enter presses it. This was not tried.
- At the end of a stop Orca in Firefox does not always say the title by itself. The focus is on it: the key that reads the current line says it.
- There is no easy-to-read version.
