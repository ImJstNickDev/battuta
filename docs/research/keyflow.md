# The two starting projects

Battuta started from two existing public repositories: [Dinoopdas/keyflow](https://github.com/Dinoopdas/keyflow) (called KeyFlow here) and `khangtu22/touch-typing-tutor`. This page records what was learned from them, what Battuta takes over as an idea, and what it does differently. All 34 findings below concern KeyFlow. The second project has no licence, so only its ideas may be used, never its code or texts. The approved plan notes that it has 35 families of metrics, few of them useful, and about 1 MB of JavaScript.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

KeyFlow was never run in a browser during this research. Its behaviour was read in the source, or obtained by running or replaying parts of it in memory. The findings describe one commit, and line numbers refer to [index.html at ead5bc2e1f][kf].

## What we decided

- KeyFlow is a checklist of features. Everything is rewritten and no code or text is copied (F01, F05, F06, F07, F30, F32).
- `khangtu22/touch-typing-tutor` contributes ideas only, because it has no licence. This rests on the plan, not on a finding of this page.
- A starting test chooses the learner's path (F02).
- The key order is computed per language and keyboard: real words as early as possible, different fingers, never two neighbouring keys together. In Italian the first lesson presents six letters in pairs: I and S, A and M, E and T. Every exercise starts with the index fingers on the F and J bumps. The classic order stays available as an option (F03, F07, F08, F12).
- Further letters arrive two at a time, when the active ones are fast and accurate enough, and in any case after 35 minutes (F04).
- At least 70% of practice is real text. Targeted exercises are complete, real sentences, and new keys are always practised inside real words. The sentences of the first lessons are picked by hand (F23, F27, F28).
- Interface language, practice language and physical keyboard are three independent settings (F07, F30).
- Layouts are built from CLDR 43.1 data compared with xkeyboard-config. At launch: Italian (Windows, Linux, macOS), US, UK and US international. The keyboard is recognised automatically in Chromium and with three key presses elsewhere, and can always be corrected by hand (F08, F09, F10, F11, F16).
- Every text is filtered by what the keyboard can type. In a learner's own text, characters that cannot be typed are flagged before starting (F10, F17).
- `keydown` is the source of input and its `event.timeStamp` is the clock. Composition events serve only dead keys, IMEs and Android (F13, F14, F15, F16).
- An error shows at once but does not block, and Backspace works. Blocking on errors is an option (F13).
- There is one element per character and positions are measured once. A keystroke changes at most two classes and one translation, with zero layout recalculations (F17, F18).
- Keyboard and fingers are drawn from the data of the learner's real keyboard, without fake keys or cartoon hands. The finger guide fades key by key and returns after a hesitation (F19, F20).
- All metrics come from a raw log of key presses through one versioned pure function, `replay()`. Error types include neighbouring key, skipped, doubled and swapped letters, and Shift. Time lost on Space is one of the reported causes (F21, F23).
- Weak points are looked for in letter pairs, which become reliable after about 20 presses. With little data the app says it is still measuring (F23).
- KeyFlow's kind of consistency percentage is dropped. Regularity appears only in the detail view, as an uncertain figure (F22).
- Points come only from characters right at the first attempt, multiplied by an accuracy factor. Speed earns nothing. The habit goal is weekly, so a missed day resets nothing. Capability is a separate grade, awarded only by an official test (F06, F25, F26).
- The first version has three games: following a rhythm, falling words, and typing a word from memory after seeing it. They use the learner's weak pairs and the same log as the lessons (F05).
- Interface text is compiled from message files, and a missing translation blocks CI (F30).
- Accessibility targets WCAG 2.2 AA. One acceptance test is a full day of use with the keyboard only (F29).
- No emoji, card grids, uppercase labels or decoration without information. Sounds are off by default (F33).
- The budget is 35 KB of compressed JavaScript up to the first typed letter (F34).

## Findings

### The code base and its features

#### F01. KeyFlow is a four-commit, single-file MIT demo, useful as a checklist and not as a code base.

`index.html` and `keyflow.html` are the same blob: 110,529 bytes, 1,376 lines, no dependencies. The repository was created and last pushed on 2026-08-12 and had 0 stars and 0 issues. The README names `smoke.js`, `handtest.js` and `gentest.js`, but they are in neither the first nor the last commit tree. The engine writes to the DOM directly, and every view is an `innerHTML` template with English text. Copying code or passages would require keeping the MIT notice, which names the copyright holder as "Your Dinoop" for 2026.

Source: https://github.com/Dinoopdas/keyflow (repository trees at HEAD and f26eb5e7fb, commits and LICENSE, read through the GitHub API).

Status: Confirmed for the licence, dates, stars and file size. Basis: measured.

#### F02. KeyFlow opens with onboarding and a dashboard, but its placement test does not place anyone.

Onboarding (lines 1314-1359) has three steps: a welcome; name, layout and experience (new, some, experienced); then a 60-second test on easy English words, which can be skipped. The experience answer is saved (1348) and never read. The result page prints a recommendation, but its start button always opens the first incomplete lesson (1357), so someone typing 90 WPM is sent to the lesson on F and J.

The dashboard (894-942) shows mean WPM and accuracy over the last 15 sessions, the streak, course progress, a continue button, the daily goal, a speed line over the last 20 sessions, minutes over 7 days, the last 6 sessions and the 4 weakest keys. The sidebar (553-570) has 8 routes, level, XP bar, streak and a skill label.

Source: [index.html][kf], lines 553-570, 894-942, 1314-1359.

Status: Not re-checked. Basis: read in a source.

#### F03. The course has 10 modules, with 38 lessons on QWERTY and 37 on AZERTY and QWERTZ.

The modules are home row (6 lessons), top row (6), bottom row (6), capitals (3), numbers (3), punctuation (3), common words (3), sentences (2), paragraphs (3) and advanced (3). A lesson is an object with `id`, `title`, `desc`, `keys` and a generator `gen(len)`.

Letter lessons add 2 keys. A drill opens with a fixed pattern alternating the two new keys, then gives groups of 5 real words if at least 6 words are typable, otherwise random strings (364-374). Each row ends with a mixed lesson. Modules 4 to 10 are fixed English content for every layout.

Source: [index.html][kf], lines 358-441; lesson counts obtained by running `buildCourse()` in memory.

Status: Not re-checked. Basis: measured.

#### F05. Practice, tests, speed levels and games cover a lot, but are separate from the course and from the learner model.

- Practice (1017-1046): a weak-key drill, an accuracy session of 4 sentences with a 97% target, free text of 10 to 1,500 characters, and a 1-minute assessment.
- Tests (961-999): timed at 15, 30, 60, 120 or 300 s, or a custom 5 to 1,800 s, with endless text; a quote (4 passages, 3 of which are also course lessons); 50 words; custom text of 10 to 1,200 characters.
- Speed (1001-1015): 5 levels, each with a personal best.
- Games (1103-1237): Word Rain and Type Attack (3 lives, speed multiplied by 1.14 every 8 words), Time Challenge (60 s), Survival (10 HP) and Key Hunter (45 s).

The games use all letters whatever the learner has unlocked, never ask for Space between words, and store empty per-key data (1111).

Source: [index.html][kf], lines 961-1046, 1103-1237.

Status: Not re-checked. Basis: read in a source.

#### F06. KeyFlow includes a statistics page, a full set of game mechanics, broad settings and JSON export and import.

- Statistics (1049-1101): ranges of today, 7, 30, 90 days and all; 8 totals; WPM and accuracy lines; minutes over 14 days; a per-key heatmap; the 6 most missed keys; the 6 most common substitutions; a hint comparing speed and accuracy.
- Game mechanics: 20 achievements (443-464); level = floor(sqrt(XP / 60)) + 1 (502); a streak on local calendar days (513-515); a daily goal of 5 to 240 minutes, 15 by default. The achievement for reaching halfway fires at 17 of 38 lessons (446).
- Settings (1259-1312): name, layout, goal, default test length, light, dark or system theme, high contrast, reduced motion, larger text, keyboard and finger-guide toggles, key and error sounds, underline or block caret, typing font of 15 to 30 px, JSON export and import, reset.

Source: [index.html][kf], lines 443-464, 502-516, 1049-1101, 1247-1312.

Status: Not re-checked. Basis: read in a source.

#### F32. Several other promises in the README and interface are not in the code, so the README is not a safe basis for planning.

- Debounced persistence: `save()` without an argument is never called. All 6 calls are the synchronous `save(true)`.
- A typing engine free of DOM assumptions: `char()` edits spans directly (767-778).
- The `autostart` setting (469) is unused, and `lastLesson` (878) is never read.
- Onboarding says the experience answer tunes the course and dashboard (1326), but that answer is unused.
- The statistics page has a label for Space (1085) that `weakKeys` can never return.
- The README mentions IndexedDB, but only localStorage is used.

Source: search counts on [index.html][kf]; README sections on engineering notes and architecture.

Status: Not re-checked. Basis: measured.

#### F34. A full tutor fits in 30 KB of brotli, and word lists are cheap when loaded per language.

The whole app, including games, charts and hands, is 110.5 KB raw, 35.2 KB with gzip -9 and 30.0 KB with brotli -11. GitHub Pages sends 35.3 KB.

| Part of KeyFlow | Raw size |
|---|---|
| CSS | 19.7 KB |
| Views | 19.1 KB |
| Engine and input | 10.8 KB |
| Games | 9.9 KB |
| Keyboard and hands | 6.9 KB |
| Course builder | 6.2 KB |

An Italian list of the top 5,000 words is 38.3 KB raw, and compresses with gzip to 13.7 KB when sorted or 17.1 KB in rank order. The top 2,000 words take 5.5 to 6.6 KB. English is almost equal. A 4-level layout is about 200 characters plus its dead-key table.

Source: Node 24 zlib and Python gzip on the raw file and on the FrequencyWords lists; response headers of https://dinoopdas.github.io/keyflow/

Status: Confirmed for the raw size (110,529 bytes) and brotli size (30,016 bytes); the other sizes were not re-measured. Basis: measured.

### Course and lesson text

#### F07. The course is built from layout data, but that data is written by hand and the words never follow the layout.

`LAYOUTS[id]` holds `name`, `rows`, `home`, `homePairs`, `topPairs` and `bottomPairs`. Each key is `[main, shifted, finger]` or `{label, cls, id}` (316-344). There are 9 finger codes and one fixed finger per key (313-315). `buildCourse` walks the three pair lists and accumulates the learned letters (382-405). Words always come from two built-in lists, 138 English words in all, filtered by learned letters (360-361).

The README says that adding one layout object is enough. In fact the 10-character home string and the three pair lists must be designed by hand, and `drillText` requires exactly two new keys. The idea worth keeping is that a course is a function of data and is never stored.

Source: [index.html][kf], lines 313-344, 358-405; README section on architecture.

Status: Not re-checked. Basis: read in a source.

#### F04. No lesson is locked, any accuracy completes a lesson, and adaptive length rarely applies.

Every lesson can be opened (951-957), and finishing it marks it done at any accuracy (877). Stars are 3 at 97% or more, 2 at 92% or more, otherwise 1, never 0 (876). The button for the next lesson is always the primary one (880). Below 90% there is only a text suggestion, and 90% is praised as great accuracy. The Learn page claims that accuracy decides when the learner advances (946), which is false.

Lesson length depends on the last accuracy in the same lesson (871-872): 150 characters below 90%, 240 from 96%, otherwise 200. 14 of 38 generators ignore it: m4l3, m5l1-3, m6l2-3, m8l1-2, m9l1-3 and m10l1-3. The retry and restart buttons reuse the old length because it is captured in a closure (874, 829), although the result text promises a shorter attempt.

Source: [index.html][kf], lines 829, 835, 870-881, 946; generators checked in memory.

Status: Confirmed, except that the count of 14 generators was not re-run. Basis: measured.

#### F12. Row-by-row order delays real words badly, while a frequency order with ergonomic limits makes them typable much earlier in both languages.

The measure is the share of running text, counting words of 2 or more letters, that can be typed in full when each lesson adds 2 keys. The greedy order puts F and J first and gives one key to each hand.

| Letters known | Italian, rows (research) | Italian, rows (review) | Italian, greedy (research) | Italian, greedy (review) | English, rows (research) | English, greedy (research) |
|---|---|---|---|---|---|---|
| 10 | 4% | 4.3% | 22% | 22.2% | 2% | 24% |
| 12 | 15% | 5.1% | 33% | 32.8% | 7% | 32% |
| 16 | 22% | 24.0% | 66% | 66.2% | 28% | 60% |
| 20 | 40% | not computed | 87% | not computed | 55% | 84% |

The review reproduced the greedy figures. Its row figures differ, above all at 12 letters, where it found 5.1% and the first version 15%; use the review's figures.

The Italian order found was `fj di al en os tu mr cp hv`. Without the F and J anchor the research reached 77% after 8 lessons and put the cost of the anchor at about one lesson. The review compared it with the two orders proposed by the other research topics. They reach 31.4% and 30.3% at 10 letters, and 77.0% and 74.5% at 16. The review concludes that putting F and J first costs 8 to 11 points until about 16 letters.

These numbers measure available text, not learning. The approved plan does not use this order: it keeps the greedy principle, drops F and J as the first letters and starts from I S A M E T. For its own order it gives about 60 words in 100 of an Italian text with 14 letters, against at most 30 with the classic order.

Source: computed from https://github.com/hermitdave/FrequencyWords, `content/2018`, Italian and English 50k lists (OpenSubtitles; content licence CC-BY-SA-4.0).

Status: Confirmed for Italian by an independent simulation, with the different row figures shown above; the English figures were not recomputed. Basis: measured.

#### F27. The course is far too small to form a habit, and rare keys are barely taught.

Every lesson once at default length adds up to 7,903 characters. That is 79, 53 or 40 minutes at 20, 30 or 40 WPM, after which the course is complete. Over the whole QWERTY course the presses are Z 9, Q 11, X 17, V 47, B 52 and E 631.

In the lessons for X and full stop, and for Z and slash, no word after the opening pattern contains a new key. For Q and P the share is 7%, for C and comma 8%. The cause is that the 138 easy and medium words contain no q, x or z. The first five lessons are random strings, about 14 minutes at 15 WPM. There is no spaced review and no training on letter pairs. The characters `~ @ [ ] { } < > _ = +` are never practised.

Source: in-memory run of `buildCourse()` and `gen(200)`, 400 to 2,000 repetitions; [index.html][kf], lines 345-441.

Status: Not re-checked. Basis: measured.

#### F28. The lesson text is of poor quality.

- Drills are cut at a fixed length, so 14 to 43% of word-based drills end on a broken word (373).
- Digit lessons are 74 characters and identical every time, because the shuffle receives an array of one element (413-414). Paragraph lessons are also fixed.
- Lesson m6l1 places commas and full stops by word index, with lowercase after full stops (418).
- Lesson m4l3 strips punctuation and leaves ungrammatical sentences (410).
- 14 sentences feed 5 places (410, 428, 429, 1004, 1039), so scores soon measure memory.
- The semicolon is taught in lesson 4, before E, T or O.

Source: [index.html][kf], lines 345-356, 364-381, 407-420; broken-word rate measured in memory.

Status: Not re-checked. Basis: measured.

### Keyboard layouts

#### F08. The two non-US layouts already show the approach failing: some letters are never introduced and some physical keys are missing.

The AZERTY and QWERTZ home pairs omit G and H (332, 341). Every drill in modules 2 and 3 therefore skips words containing them, and the pool of real words ends at 89 instead of 138. AZERTY never practises é è ç à ù, and QWERTZ never practises ß ü ä.

Missing from the model are the `²` and `*`/`µ` keys on AZERTY, the `#`/`'` key on QWERTZ, and the ISO `<`/`>` key on both. On QWERTZ the apostrophe has no key, so in 2 of 5 symbol lines the target and finger hint go blank. Counting `#`, the same happens in 3 of 5 advanced lines.

Source: [index.html][kf], lines 326-343; in-memory run of the generators; real key positions from the xkeyboard-config symbols files `fr` and `de`.

Status: Not re-checked. Basis: measured.

#### F09. Adding Italian the way KeyFlow prescribes gives a wrong course and a wrong stroke rule.

An Italian layout object was added in memory following the README. Over the whole course à è é ì ù get 0 presses and ò gets 54. The letters j k w x y take 653 of 7,899 presses (8.3%), although they are 0.44% of the letters in Italian text.

Line 611 maps every capital to Shift plus its lowercase key. È is therefore shown as Shift+è, which really types é. The same rule already makes AZERTY show É as Shift+é, which types 2. The characters `@ # [ ] { }` and `€` have no key because only two levels exist.

Source: [index.html][kf], lines 596-598, 607-621; in-memory simulation with rows taken from the CLDR file `it-t-k0-windows`.

Status: Not re-checked. The review confirmed only the premise that Shift+è gives é on Windows and Linux Italian layouts, not the simulation. Basis: measured.

#### F10. The Italian layout is really several layouts: AltGr, dead keys and even the set of typable characters depend on the operating system.

- Windows: 49 keys. AltGr adds only `€ [ ] @ #`, and AltGr+Shift adds `{ }`. There are no dead keys, so È À Ò Ù Ì É, `~` and the backtick cannot be typed. The review counted 6 AltGr entries and 2 with Shift+AltGr.
- Linux, XKB `it(basic)`: four levels. A dead grave accent is on AltGr+ù, so AltGr+ù then Shift+E gives È. A dead acute is on AltGr+comma, `~` on AltGr+ì and the backtick on AltGr+apostrophe.
- macOS, "Italian - Pro": 53 dead-key transforms, and the backslash and `<` keys are swapped. The XKB variant named `mac` is a QZERTY layout.

The layout model must therefore combine national layout and system variant, with 4 levels, dead-key tables, and a list of strokes per character that can be empty.

Source: https://github.com/unicode-org/cldr/blob/release-43-1/keyboards/windows/it-t-k0-windows.xml and `keyboards/osx/it-t-k0-osx-extended.xml` in the same release; the xkeyboard-config symbols file `it`; the X11 Compose table.

Status: Confirmed for the AltGr counts, the absence of dead keys on Windows, the 53 macOS transforms and the Linux dead grave. Basis: read in a source.

#### F11. Machine-readable layouts per operating system exist, but only in a frozen CLDR release.

CLDR release-43-1 has 209 Windows layout files plus macOS and ChromeOS folders, in XML, with modifier maps and dead-key transforms. On Windows the transforms number 41 for French, 35 for German, 54 for Spanish, and 0 for English and Italian. From release-44 on those folders are gone. Only the new 3.0 format remains, with about a dozen layouts and no Italian. XKB is the live source for Linux.

Source: https://github.com/unicode-org/cldr, `keyboards` folder at release-43-1, 44, 45 and 49, and `keyboards/3.0` on main, read through the GitHub API.

Status: Confirmed for the folders, present at release-43-1 and gone from 44. Basis: measured.

### Input

#### F13. KeyFlow takes characters from `beforeinput` on an off-screen input, and uses `keydown` only as support.

`keydown` (838-849) handles Esc, blocks Tab, shows the Caps Lock warning and flashes keys. Text comes from `beforeinput` with type `insertText`, which is always cancelled, with one engine call per character (853-855). There are two fallbacks: the `input` event if `beforeinput` never fired (856), and `e.key` when focus is elsewhere (848).

An error advances the cursor, and there is no mode that stops on errors or requires correction. Backspace steps back one character. Ctrl+Backspace is cancelled and does nothing. Auto-repeat is not filtered, so a held key runs forward. The last character ends the lesson even if wrong. When focus is lost a veil appears, but the clock keeps running and keys still type behind it (848, 858).

Source: [index.html][kf], lines 304, 762-783, 837-861.

Status: Confirmed for the cancelled `beforeinput`, the advancing errors and the missing stop-on-error mode. Basis: read in a source.

#### F14. Characters made with dead keys on macOS and Linux, by an IME or by a composing phone keyboard never reach the engine, contrary to the README.

W3C UI Events (working draft of 21 February 2026, section 4.3.2) says that macOS and Linux use input methods for dead keys, and that any dead key press must dispatch composition events. Input Events Level 2 (working draft of 20 November 2026) lists `insertCompositionText` as part of composition and not cancelable.

KeyFlow has no composition listener and no branch for that input type (853-855), and its input fallback is off after the first `beforeinput` (856). AltGr characters and direct è à ò should work, because they arrive as `insertText`. Dead-key behaviour in Windows browsers was not verified.

Source: [index.html][kf], lines 853-857, with 0 occurrences of "composition"; https://www.w3.org/TR/uievents/ ; https://www.w3.org/TR/input-events-2/

Status: Confirmed from the source code and specification, not in a browser. Basis: read in a source.

#### F15. Backspace very likely does nothing in Safari during a KeyFlow lesson.

The hidden input is always empty because every insertion is cancelled. After the first character `biSupported` is true, so `keydown` ignores Backspace (847) and relies on `beforeinput`. In WebKit main, `TypingCommand::deleteKeyPressed` returns at line 807 when there is nothing to delete, before the `beforeinput` dispatch at line 810. Chromium dispatches before checking (`editor_command.cc:2229`), and so does Firefox (`EditorBase.cpp:5284`).

An app that listens this way must handle Backspace in `keydown`, or keep a sentinel character in the field.

Source: [index.html][kf], lines 847, 853-855; https://github.com/WebKit/WebKit/blob/main/Source/WebCore/editing/TypingCommand.cpp (lines 356-358, 683-702, 752-811).

Status: Confirmed by reading the WebKit source; nobody has tried it in Safari. Basis: reasoned.

#### F16. KeyFlow never reads which physical key was pressed or when.

There are no uses of `e.code`, `e.repeat`, `timeStamp`, key location or `keyup`. The app shows the Shift of the opposite hand as the target (620) but lights both Shift keys on a press (693), and never checks which one was used. It records no time per key and cannot notice that the chosen layout is wrong.

`keydown` carries both `code` and `key`, so pairs of the two could confirm or infer the layout silently. `navigator.keyboard.getLayoutMap()` helps only in Chromium (Chrome 69 and later; not in Firefox or Safari).

Source: searches on [index.html][kf]; lines 613-626, 692-695; `api/Keyboard.json` in mdn/browser-compat-data.

Status: Confirmed for the missing `code`, `repeat`, `keyup` and `timeStamp`. Basis: read in a source.

### Rendering and the hand overlay

#### F17. The passage is one span per character, and custom text can become impossible to type.

The whole text is inserted at once (738). Timed tests append about 180 characters when 50 remain and never trim (775-776). The caret is a class found with `querySelector('.cur')`, searching from the start of the passage. `scrollTop` is set on every key, so lines jump (746-748).

Spans are split by code point but `S.text` is indexed by UTF-16 unit (738, 764), so one emoji shifts everything after it. Custom text only has its whitespace collapsed (985, 1041). Curly quotes, long dashes and decomposed accents stay and always count as errors.

Source: [index.html][kf], lines 733-748, 762-779, 985, 1041.

Status: Not re-checked. Basis: read in a source.

#### F18. A keystroke does far more than update two spans, so the latency claim in the README is false.

With keyboard and hands shown, which is the default, each key updates 5 counters (one through `innerHTML`), the hint (`innerHTML`), the key highlights and 10 finger elements. It makes 15 geometry reads for a plain letter, 18 with Shift and 14 for Space, using `offsetTop`, `clientHeight`, `getBoundingClientRect` and `offsetWidth`. The reads are interleaved with writes, so each can force a synchronous style or layout pass.

The fingers then animate left, top and height for 170 ms (175). That is layout work on the main thread for 57% of the time at 40 WPM and 85% at 60 WPM. Each correct key also creates an oscillator and a gain node (491-496). The cost in milliseconds was not measured.

Source: [index.html][kf], lines 175, 491-496, 646-647, 668-689, 746-748, 756-761; reads counted from the source.

Status: Not re-checked. Basis: read in a source.

#### F19. The hand overlay is computed with a small set of formulas, kept here for reference.

- The overlay is 2 palms and 10 bars over the keyboard (631-643).
- Resting fingertips are the centres of the home-row keys, at 44% of key height (646-650). Thumb tips are the centre of the space bar plus or minus 22% of its width (651-652).
- Anchors (654-663): the midpoint of each hand's four home keys, moved 10 px inwards; fingers 7 px apart; thumb 34 px further in; baseline 14 px above the bottom of the overlay.
- Bar length = max(26, hypot(dx, dy)) and rotation = atan2(dx, -dy), with the origin at the bottom centre (668-674).
- The target finger reaches. With Shift, the opposite little finger goes to the other Shift (684-685). All other fingers return home on every key.
- Positions are recomputed only when the window is resized (641).

Source: [index.html][kf], lines 166-185, 627-689.

Status: Not re-checked. Basis: read in a source.

#### F20. The overlay teaches wrong positions and hides the letters.

The layout was rebuilt numerically at a width of 760 px. Rows are stretched flex rows, so the stagger is wrong. On AZERTY the number row sits 1.72 key units left of its letters instead of 0.5, because the `²` key is missing. On AZERTY and QWERTZ, L is drawn 0.43 units left of O when it should be 0.25 units right of it.

The space bar is 14 key units wide, against a real 6.25 to 7. Thumb tips therefore land at x = 213 and 547, outside the index fingers at 271 and 434. At rest, 12 of 30 letter-block legends are at least half covered, including all 8 home keys. Fingers are single telescoping bars, and reaching a digit stretches them by 42 to 63%, although the README describes a reach with two links.

Source: [index.html][kf], lines 146-175, 599-606, 648-674; numerical reconstruction of the CSS flex layout, not a rendered screenshot; XKB geometry `pc105` for real offsets.

Status: Not re-checked. Basis: measured.

### Metrics and statistics

#### F21. WPM counts retyped text twice, and one skipped letter ruins accuracy and key statistics.

`S.correct` grows on every correct keystroke, including characters retyped after Backspace (768), and WPM is `S.correct / 5 / minutes` (788). The rules were replayed on a 19-character phrase. An error noticed 6 characters later, erased and retyped, gives 25 correct characters for 19 advanced (32% more). It also gives a higher accuracy (96.2%) than leaving the same error in (94.7%).

There is no realignment after an omitted letter. One omission gives 17 false errors in 19 keystrokes and 10.5% accuracy, each error blamed on a different innocent key (766-773). Uncorrected errors are computed (787) but never shown or subtracted. The clock never pauses, so idle time counts.

Source: [index.html][kf], lines 749-779, 784-795; engine rules replayed in memory.

Status: Confirmed for the double counting and the missing realignment. Basis: measured.

#### F22. The consistency score measures speed, not rhythm.

The score is 100 minus the coefficient of variation of keystrokes per one-second bucket (750-754, 790-792). A perfect metronome scores 55% at 10 WPM, 65% at 15, 72% at 20, 86% at 40 and 94% at 100. With the same relative rhythm (35% variation), the mean score rises from 55% at 15 WPM to 87% at 100. Beginners are marked down whatever they do.

The research suggested computing the score from intervals between keys instead. The review warns that the ratio of the 90th to the 50th percentile, proposed by another research topic, also follows speed (correlation -0.78). For this reason regularity is a detail figure in Battuta.

Source: [index.html][kf], lines 750-754, 790-792; formula replayed in Node.

Status: Confirmed; the metronome figures were recomputed. Basis: measured.

#### F23. The weak-key model is noisy, never forgets, and builds drills that ignore what the learner knows.

A key's weakness is its lifetime errors divided by attempts. It needs at least 5 to 8 presses depending on the screen (the review cites 8) and a rate above 2%, and keys are sorted by raw rate (540-542). There is no timing, decay or confidence. A normal key with 3% errors pressed 6 times has a 17% chance of showing 17% and outranking a true 10% key. A key with 100 errors in 500 presses needs 4,500 perfect presses to leave the list.

`T` and `t` are separate entries with the same label. Space is excluded (541, 772), so thumb errors stay hidden. The drill accepts any word with a weak key (885): for a learner who knows only the home row, 67% of its words contain unseen letters. For weak q, z, x and j only 4 real words exist.

Source: [index.html][kf], lines 526, 540-542, 766-772, 882-891; simulation in Node and Python.

Status: Confirmed for the lifetime rate, the missing decay, and the figures of 17% and 4,500 presses. Basis: measured.

#### F24. The statistics can mislead the learner.

- Averages and charts give drills, paragraphs, custom text and tests equal weight (504-507, 1064-1075), so moving to harder lessons looks like getting worse.
- The accuracy axis runs from 0 to 100, so 92% and 98% are 8.6 px apart on a 144 px plot (577, 1075). The horizontal axis is the session index, with no dates.
- On the heatmap `T` and `t` share one key. The later one overwrites the colour and prints a second number on top (1097-1100).
- If accuracy is equally poor at every speed, the page tells the learner there is room to go faster (1058-1059).
- The all-time range covers only the last 600 sessions and 120 days (525, 531).

Source: [index.html][kf], lines 504-531, 573-585, 1047-1101.

Status: Not re-checked. Basis: read in a source.

### Rewards and grades

#### F25. The reward mechanics push learners towards bad habits.

XP = correct / 5 + 0.4 x WPM + a bonus of 18 at 97% accuracy or more, or 9 at 90% or more (533).

| Case | Reward |
|---|---|
| 208-character lesson, 25 WPM at 99% | 41 XP per minute |
| 208-character lesson, 53 WPM at 85% | 68 XP per minute |
| 208-character lesson, 65 WPM at 70% | 73 XP per minute |
| 5-minute test at 40 WPM | 47 XP per minute |
| 10-character custom text | 36 XP in 3 s |

Any 5 keystrokes extend the streak (798, 529). The daily goal counts wall-clock time, so starting a 30-minute test, typing 5 keys and leaving meets it (755, 530). Achievements for WPM have no accuracy floor and can be won in games. Those for accuracy can be won by waiting for 60 s to pass (452-457). Speed levels keep the best WPM at any accuracy (1007).

Source: [index.html][kf], lines 443-464, 513-539, 755, 798, 1007, 1106-1112; formula replayed in Node.

Status: Confirmed for the XP formula and the rates of 41, 68 and 73. Basis: measured.

#### F26. Grades and skill labels contradict the stated principle of accuracy first.

A grade requires speed first (802). 18 WPM at 100% accuracy gets D, with advice to slow down and type cleanly. 34 WPM at 100% gets C. 50 WPM at 93% gets A and is praised for precision.

Skill is mean WPM x accuracy squared + 0.6 per completed lesson (510-512). After 38 lessons, 22 WPM at 95% is labelled Advanced, while a new user at 40 WPM and 95% is Intermediate. The course alone adds 22.8 points, enough for Novice at 0 WPM.

Source: [index.html][kf], lines 510-512, 801-803; formulas replayed in Node.

Status: Not re-checked. Basis: measured.

### Accessibility, localisation, data and appearance

#### F29. Accessibility is weak, and much of the app cannot be used from the keyboard.

- Onboarding choices, test modes, durations, speed levels and game cards are `div` elements that respond only to clicks (968-971, 1010, 1232, 1330-1333). Only lesson rows work with keys (952-957).
- Tab is blocked while typing (845), and Esc is the only way out.
- After a lesson focus is not moved (the file has one `focus()` call, at 742), so going on needs the mouse.
- Contrast of untyped text is 2.98:1 in light and 3.67:1 in dark. White on the ring-finger colour is 2.26 and 1.90.
- High contrast gives typed and untyped text the same colour (39, 127, 130).
- The larger text setting changes only the body size, while components use px (285).
- The modal has no dialog role or focus trap. Charts have `role=img` and no name. The focused input is `aria-hidden` (304).

Source: [index.html][kf], lines cited; contrast computed from the colour tokens at 16-38.

Status: Not re-checked, except for the single `focus()` call, which the review confirmed. Basis: measured.

#### F30. There is no localisation layer: English is built into templates, data and logic.

About 332 distinct interface strings (roughly 1,265 words, estimated with a regular expression) sit inside templates, lesson builders and achievements. `lang='en'` is fixed (2). Session labels are stored as English text (523), and speed bests are looked up by such a label (1007, 1014). Weekday names and plurals are hard-coded (928, 908), and decimals use `toFixed`, while dates follow the browser language. Practice language and interface language are not separate concepts anywhere.

Source: [index.html][kf], lines 2, 443-464, 523, 908, 928, 1007, 1014.

Status: Not re-checked. Basis: read in a source.

#### F31. Stored data lacks context, and profile import is unsafe.

Lessons and key statistics are global, not per layout (471), and changing layout only rebuilds the course (1299). As a result the QWERTY lesson m1l5 on G and H counts as the AZERTY lesson on the full home row. Sessions store no layout, language, text or settings (523-524). Sessions that are quit are discarded (800), and nothing is saved before the end.

`importData` checks a handful of top-level fields (1253; the review counted five), then `deepMerge` walks all keys. A `__proto__` entry polluted `Object.prototype` in an in-memory test. `streak.count`, `rec.best`, `bestGame` and session `acc` go into `innerHTML` unescaped (567, 954, 1234, 933), so a shared profile file can run script. The README claims the opposite.

Source: [index.html][kf], lines 465-480, 518-531, 567, 933, 954, 1234, 1251-1258; `deepMerge` executed in memory.

Status: Confirmed for the unguarded merge; the review did not trace the `innerHTML` insertions. Basis: measured.

#### F33. A few recurring choices make the interface look generic, and serve as a list to avoid.

- 57 emoji used as icons, badges and decoration.
- 36 `.card` blocks, so every idea is the same white rounded box.
- Two rows of four statistic tiles (905, 1063).
- Small uppercase labels with wide letter spacing (82, 105, 124, 193).
- One orange accent on grey, and a greeting with the user's name (903).
- The typing area, which is the core of the product, is one more card.
- The declared idea of retro keycaps (10) survives mainly as a thick bottom border on buttons and keys.
- A square-wave beep plays on every correct key by default (468, 496).

Source: [index.html][kf], lines cited; emoji and card counts by regular expression.

Status: Not re-checked. Basis: measured.

## Parameters

These values come from the approved plan. The finding column names the KeyFlow behaviour each one answers or relates to. Learning and metric thresholds belong in `shared/params.json`; the plan calls its starting thresholds provisional because they come from practised typists writing in English.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Letters in the first lesson | 6 | letters | F12 | In Italian: I S, A M, E T |
| Letters per later addition | 2 | letters | F03, F12 | |
| Latest time for the next addition | 35 | minutes | F04 | Provisional; earlier if the active keys are fast and accurate enough |
| Minimum share of real text | 70 | % | F27, F28 | |
| Presses before a letter pair is judged | about 20 | presses | F23 | Provisional |
| Accuracy below which points are zero | 90 | % | F25 | First-attempt accuracy |
| Accuracy from which points are full | 97 | % | F25 | First-attempt accuracy |
| Points required for level n | 100 x n² | points | F06, F25 | Levels 0 to 100 |
| Daily time that earns points | 60 | minutes | F25 | Upper limit |
| Weekly goal | 4 of 7 | days | F06, F25 | Default, can be changed |
| Timed test lengths | 15, 30, 60, 120 | seconds | F05 | |
| Word test lengths | 25, 50, 100 | words | F05 | |
| Layout levels | 4 | levels per key | F10 | Plus dead-key tables; from the finding, not the plan |
| Layout data release | 43.1 | CLDR version | F11 | Compared with xkeyboard-config |
| Layout recalculations per key | 0 | count | F18 | Blocks CI |
| Own work per key | 1 | ms, p95 | F18 | Provisional, to be calibrated in phase 0 |
| Key to screen at 60 Hz | 32 | ms, p95 | F18 | Provisional, to be calibrated in phase 0 |
| Contrast of text to type | at least 7:1 | ratio | F29 | |
| Size of text to type | at least 32 | px | F06 | |
| Slant of finger lanes | 5:12 | ratio | F20 | |
| JavaScript to the first typed letter | 35 | KB, compressed | F34 | Upper limit |
| Word pack per language | about 11 | KB | F34 | 5,000 words with frequency; the first 300 are already in the page |

## Options discarded

- Forking KeyFlow. Its engine contains DOM code, its logic contains English, and its key model has only two levels (F01, F09, F30).
- Copying anything from `khangtu22/touch-typing-tutor`. It has no licence.
- Row-by-row order as the default. It delays real words (F12). It stays available as an option.
- F and J as the first letters, which this research recommended. They cost 8 to 11 points of typable text until about 16 letters. The bumps are used as the starting position instead (F12).
- `beforeinput` as the main source of input. It loses the physical key, needs separate composition handling, and WebKit sends nothing for Backspace in an empty field (F13, F15, F16).
- Layouts written by hand. The AZERTY and QWERTZ ones in KeyFlow both miss real keys (F08).
- Locking lessons behind an accuracy threshold and a minimum number of presses, which this research recommended. In the plan new letters arrive after 35 minutes at the latest, so nobody stays stuck (F04).
- Pseudo-words when real words run out, which this research recommended. The plan practises new keys always inside real words.
- KeyFlow's XP formula, 5-keystroke streak and goal in wall-clock time. They reward speed without accuracy, or mere presence (F25).
- Letter grades based on WPM, the skill-label formula, and a star for any completion. They contradict accuracy first (F04, F26).
- The daily streak. The weekly goal replaces it, so a missed day resets nothing.
- Highlighting the best score. Over 20 attempts the best exceeds real speed by about 16% by chance alone. The speed test shows the recent median.
- Consistency per one-second bucket and lifetime error rates (F22, F23).
- Keeping all five KeyFlow games. The plan has three, all tied to weak pairs. Key Hunter as a drill for key positions is not among them (F05).
- A beep on every correct key by default, emoji icons and rows of statistic tiles (F33).

## Risks and open points

- Nothing was run in a browser. The latency of KeyFlow, the real look of its overlay, Backspace in Safari and Android input are derived from source and specifications. Before 1.0 the plan requires a manual test with real keyboards on Linux, on Windows (Firefox included) and, if possible, on macOS with Safari. The research suggests testing è, é, @, € and, where a dead key exists, È.
- 19 of the 34 findings were not re-checked. Repeat a measurement before relying on it, especially F08, F09, F18, F20, F27 and F29.
- The coverage figures in F12 come from OpenSubtitles word lists of 2018, which are colloquial and contain many names and loan words. The plan excludes FrequencyWords from the shipped content because of its licence, so the figures must be recomputed on the shipped list.
- F12 shows how early real words become typable, not that people learn faster. No study was found that proves which order teaches better, and one review of the literature notes that the home row is easier at the start.
- CLDR layouts per operating system stop at release 43.1. Besides the planned comparison with xkeyboard-config, the research asks for a check against real `keydown` captures.
- The overlay figures in F20 are a numerical reconstruction at 760 px, not a screenshot.
- The plan does not say whether the clock pauses when the learner is idle or what Ctrl+Backspace does. The research recommends pausing, and handling Ctrl+Backspace in `keydown` (F13, F21).
- The plan covers export but does not describe importing a profile. If an import is added, every record needs strict schema validation on client and server (F31).
- The review noted that nobody compared building a new app with extending or contributing to an existing open source tutor.
- If any KeyFlow code or passage is ever reused, its MIT notice must ship with Battuta (F01).

[kf]: https://github.com/Dinoopdas/keyflow/blob/ead5bc2e1f/index.html
