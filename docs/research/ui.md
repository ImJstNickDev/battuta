# What makes these interfaces look generic, and what to do instead

This page covers why the two reference projects, touch-typing-tutor and keyflow, and the typing genre around them look interchangeable, what is known about reading text while typing, which fonts and colours were examined, and which visual directions were proposed. It also records which parts of the first proposal were later replaced. In the findings, "the tutor" means touch-typing-tutor.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

## What we decided

Fixed rules, valid for any visual direction:

- Every mark on the screen carries information. If removing it loses nothing, it is removed (A7).
- The text to type is the most readable thing on the screen: at least 32 px, with a contrast of at least 7:1. Text already typed recedes but stays easy to read (B1, E2, E4).
- While somebody types, one number at most: the words right in a row, or the speed, or nothing. It is a setting (A3, A6).
- The caret, a ball, jumps together with the letter, and nothing else moves while the user types (A3, E3).
- No gradients, blurs, shadows, pills, card grids, emoji or uppercase labels (A1, A2, A4, A6).
- An error is recognisable by its shape, never only by its colour. The same holds for every other piece of information (E8).
- The keyboard and the fingers are drawn from the data of the user's real keyboard, without fake keycaps (A5, B3, E7). The first version of this rule also banned drawn hands. The app has them, flat and with the letters on the nails: they say which finger moves without a word.
- Light and dark are designed together, and the default follows the operating system (E1).
- Never more than five thick stripes side by side over more than a quarter of the screen. This is the strictest limit in the ITU-R BT.1702 guidelines for photosensitive people. It comes from the approved plan and rests on no finding on this page.

The product follows a guided path: the next stop is always ready (B4).

Two directions were built as prototypes in which people can really type. The project owner found both confusing, and a third one replaced them: see [Visual directions considered](visual-directions.md). The two were:

- Two inks (Due inchiostri), the recommended direction. It uses a blue sheet, a black ink and a red ink. The home screen is the user's alphabet drawn from the user's data: the width of a letter is time, the thickness is confidence. Red has one meaning, "to be typed again". The typing page shows six lines from start to end and never scrolls, and a wrong key is printed small under the correct letter (A7, E2).
- Lines (Linee), the alternative. Each finger has a line with the real slant of the keys, and that line serves as caret, keyboard, path and chart. It is the lightest and simplest to build, but its line numbers and chart have to be learned. It must drop every name, enamel colour and word that recalls the Milan Metro (C5).

### What replaced the first colour and font proposal

The first proposal was the direction called Quattro colori (C1), with four finger inks and the fonts Intel One Mono and Familjen Grotesk. The approved plan replaced it with the two prototypes above. Three corrections made by the reviewer concern that earlier proposal.

| Correction | What still holds | What was replaced |
|---|---|---|
| Finger inks: yellow is 1.83:1 on white and 1.26:1 on the body colour, green is 2.09:1 on the body colour. Outline keys and caret in ink, and either relax the 7:1 rule for the letter on the caret or darken red and green. | Check every ink against its background, not only the letters printed on it. The 3:1 minimum for non-text elements in WCAG 2.2 SC 1.4.11 applies to any palette. | The four finger inks and the coloured block caret. In Two inks, red marks what has to be typed again. |
| Fonts: ship the unmodified Fontsource files of Intel One Mono and Familjen Grotesk, 39.7 KB together, which avoids subsetting and renaming. | Check reserved font names before subsetting any font (E6). The limit of 40 KB in two files still applies. | The font pair. Two inks uses Asap for reading and Inconsolata for the alphabet, 36 KB in total. |
| Light and dark are equals, because the evidence for a light default concerns text smaller than the proposed 28 to 32 px. | All of it. The default follows the system. | The light default. |

## Findings

### Why the two reference projects look generic

#### A7. In both projects colour, motion and shape carry no information, so any other theme would fit equally well

The tutor shows this itself. It has five themes (purple, amber CRT with scanlines, cyberpunk in #00F0FF and #FF007F, botanical, Tokyo) that recolour one structure, and its design document says that all of them share the same structure and control states. The test proposed for a design: if a colour, a line or a movement can be swapped without the user learning less, remove it. Published lists of the signs of AI-made interfaces are not enough on their own. One of them says that a list of bans removes faults and protects a minimum level but gives no aesthetic direction.

Source: touch-typing-tutor `styles/themes.css` (lines 387-426, 490-515, 703-728, 914-939) and `docs/design-system.md:48`; https://yage.ai/share/llm-ui-smells-two-step-audit-en-20261212.md ; https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design

Status: Not re-checked. Basis: reasoned. The reviewer calls it a judgement and did not open the theme lines.

#### A1. touch-typing-tutor follows the first wave of AI templates: Inter, blue-black surfaces, a purple accent with a teal partner, a glass header and glow tokens

A comment in its main stylesheet describes a premium dark interface with subtle glassmorphism. Surfaces are #0F1117, #151923, #1B2030 and #232A3E. The accent is #7C5CFC, with its own glow token, next to teal #00D4AA, amber #FFB86B and coral #FF5C7A. The fonts are Inter and JetBrains Mono, and the header uses a 20 px blur.

Counts over its 16 stylesheets (11,801 lines, 301,646 bytes):

| Pattern | Count |
|---|---|
| Gradients | 79 |
| `box-shadow` | 233 |
| `text-shadow` | 42 |
| `backdrop-filter` | 14 |
| Mentions of "glow" | 80 |
| Distinct hex values | 233 |
| Distinct rgba values | 316 |
| `!important` | 185 |
| `transition: all` | 43 |

All 16 stylesheets block rendering, and the page also loads 9 Google Fonts weights.

Source: https://github.com/khangtu22/touch-typing-tutor , `styles/main.css` (lines 3-34, 98-99, 213-215) and `index.html` (lines 14-32); pattern count over `styles/*.css`.

Status: Not re-checked. Basis: measured.

#### A2. In the tutor everything is a card or a pill, so nothing has rank

There are 307 `border-radius` declarations, 66 of them full pills, on a radius scale of 8, 16, 24 and 9999. The home screen stacks a hero card with a 135-degree gradient and a radial glow, three status pills, target pills, a glowing call to action, an auto-fit card grid with a hover lift, and six hover glows tinted by mode. There are 54 distinct font sizes, and 257 of 516 pixel sizes are 12 px or less. Weight 800 is used 77 times and weight 400 only 3 times. The project's design document reserves pills for badges, and the code ignores that rule.

Source: touch-typing-tutor `styles/dashboard.css:14-398`, `styles/main.css:72-79`, `docs/design-system.md:26`.

Status: Not re-checked. Basis: measured.

#### A3. The tutor's typing screen competes with the text, and it overrides the user's reduced-motion setting

Seven blocks are stacked on the screen: toolbar, race track, live figures card, cue, text card, footer and keyboard, with live speed, accuracy and combo pills. Typed text turns bright teal. Errors glow and shake, the combo pill pulses without end, and the progress bar is a gradient from purple to teal. The caret glides for 160 ms inside a glowing box. Under `prefers-reduced-motion`, the stylesheet forces that glide back on with `!important`.

Source: touch-typing-tutor `styles/typing-area.css:147-467` (the override is at lines 453-467), `index.html:253-350`.

Status: Not re-checked. Basis: read in a source.

#### A4. Emoji stand in for icons, and the copy is shaped like slogans

The tutor contains 339 emoji, 88 of them distinct: 168 in `js/ui.js`, 45 in the arcade games, 41 in the command palette and 39 in the achievements. The favicon and the race markers are emoji too. Its copy uses words such as "premium" and "muscle memory", a sentence built as "it isn't X, it's Y", a three-icon feature grid, a small heading in spaced capitals and an arrow on the button that starts the lesson. Keyflow contains 45 emoji, used for achievements, medals, onboarding and a greeting message, and welcomes the user back by name.

Source: touch-typing-tutor `js/ui.js:940-963` and `:1339-1394`, `index.html:6-9` and `:272-285`; keyflow `index.html:444-463`, `:903-937`, `:1332`, `:1358`.

Status: Not re-checked. Basis: measured.

#### A5. The drawn hands are the weakest part of both projects

The tutor draws photorealistic hands in WebGL, with gradients for palm volume and knuckles and a glossy fingernail, in one fixed skin tone from #dca88b to #986149. It gives nine unrelated colours to the fingers: the left ring finger is orange #FF8E53 and the right ring finger is purple #7C5CFC, so the learner has to memorise nine arbitrary facts instead of five. Keyflow lays rounded rectangles with a gradient over the keys at 62% opacity, which hides the legends they should point to.

Source: touch-typing-tutor `js/hand-renderer.js:2` and `:208-272`, `js/finger-mapping.js:15-87`, `styles/hand-guide.css:19-22`; keyflow `index.html:167-186`.

Status: Not re-checked. Basis: read in a source. The reviewer did not open the lines.

#### A6. Keyflow names a concept in a comment and then ships the usual dashboard template

The comment promises a retro keycap look and a signal orange taken from the Esc key. In the CSS the idea survives only as the accent #e8590c and a 3 px bottom border. The rest is one card recipe with an uppercase, spaced heading, grids of two, three and four columns, pill chips, a large monospaced number above an uppercase label, four figure cards, an S to D grade over a 3 by 3 grid of equal cells, a flame for the streak and metadata strings joined by dots.

The hierarchy is inverted. Live statistics are 30 px at weight 700, while the text to type is 21 px at weight 400, in #8b97a2 on white, which is 2.98:1.

Source: https://github.com/Dinoopdas/keyflow , `index.html` (lines 9-15, 57-59, 66, 81-105, 123, 127, 190, 567, 805-828, 903-937); contrast computed with the WCAG 2 formula.

Status: Not re-checked. Basis: measured.

### Habits of the genre

#### B1. Several typing apps dim what must be read next and highlight what is already done

| App | Untyped text | Typed text |
|---|---|---|
| monkeytype, default theme serika_dark | 2.17:1 | 8.05:1 |
| monkeytype, default light theme | 1.71:1 | 9.56:1 |
| keyflow, light | 2.98:1 | 15.17:1 |
| touch-typing-tutor | 6.91:1 | 9.20:1 |
| keybr, light | 12.88:1 | 3.86:1 |

keybr does the opposite of the others, which is the right way round. TypeRacer sets its race text in black on white, 21:1. monkeytype has a `flipTestColors` option but ships it switched off.

Source: monkeytype `frontend/src/ts/constants/default-config.ts:4,40`, `frontend/src/ts/constants/themes.ts:1843-1854`, `frontend/src/styles/test.scss:87-89`; https://www.keybr.com/assets/6d66a60158e3944c.css ; https://play.typeracer.com/assets/index-xuOjY882.css

Status: Confirmed for monkeytype's default theme, recomputed at 2.17:1 and 8.05:1. The other sites are Not re-checked. Basis: measured.

#### B2. The cliché of the genre is a dark grey page, one accent, a coding monospace and code-editor palettes

- monkeytype uses #323437, yellow #e2b714 and Roboto Mono, and offers over 180 themes.
- JetBrains Mono appears in typ.ing, NinjaType, typetest.io, TypingBIRDS and the tutor.
- Roboto Mono appears in typings.gg (#1a1a1a) and keymash (#121212).
- TypeGG uses #1f2136 with cyan #3fd2ff, and TypeThrive uses navy #0a192f with #00e5ff.
- TypeQuicker ships the Tokyo Night, Gruvbox, Catppuccin and One Dark palettes.
- Four of keybr's six finger colours equal Gruvbox "bright" values exactly (#8ec07c, #b8bb26, #fabd2f, #d3869b). A fifth differs by one digit (#83a698 against #83a598).

These products dress typing as programming, which leaves out the ordinary learner.

Source: live CSS of the named sites; monkeytype `default-config.ts:4,63`; https://raw.githubusercontent.com/morhetz/gruvbox/master/colors/gruvbox.vim

Status: Not re-checked. Basis: measured.

#### B3. Keycap colour sets are already the visual language of the genre

At least 20 monkeytype theme names match GMK keycap sets: the default family Serika, and Olivia, Botanical, 8008, Metropolis, Bento, Laser, Modern Dolch, Mizu, Striker, Nautilus, Miami, Camping, Carbon, Dots, Bushido, Taro, Oblivion, Red Samurai and Metaverse. The match of the names is measured. That the themes derive from the sets is an inference. Keyflow and the tutor also draw keycaps, so a direction led by keycaps would be less original.

Source: monkeytype `frontend/src/ts/constants/themes.ts` compared with the set list on https://matrixzj.github.io/docs/gmk-keycaps/Serika/

Status: Not re-checked. Basis: measured.

#### B4. Duolingo's single path is worth taking, its look is not

Its 2022 redesign replaced a tree of choices with one path, so that the next step is always the right one and practice also counts as progress. The look (the custom fonts Feather and Duolingo Sans, #58cc02, thick buttons with a heavy bottom border) has become a template that several sites publish as a design file for AI agents. Copying it would look generic by itself.

Source: https://blog.duolingo.com/new-duolingo-home-screen-design/ ; https://www.shadcn.io/design/duolingo ; https://open-design.ai/plugins/design-system-duolingo/ ; https://www.webdesignhot.com/design.md/duolingo/

Status: Not re-checked. Basis: read in a source.

#### B5. The newer "tasteful" AI look is already taken in this niche too

Krapka, an app for typing literature, uses Literata, IBM Plex Sans and JetBrains Mono with terracotta #e8694f on cream hsl(42 45% 94%). That is the default combination of cream, serif and terracotta. More useful references are Brilliant, with a custom typeface and one interactive canvas shared by the learner and its built-in tutor, and Melodics, which gives timing feedback for each note: green on time, orange early, purple late.

typing.com ships 5,544,872 characters of uncompressed application JavaScript plus a language bundle of 695,060 characters. For Duolingo, Brilliant and typing.com only public pages and assets were read, not the lesson screens behind a login.

Source: live CSS and assets; https://melodics.com/practice ; https://capitalandcompute.net/blog/fix-ai-slop-design/

Status: Not re-checked. Basis: measured.

### Reading while typing

#### E2. The next 3 to 8 characters are the most important ones on the screen

Typists need about 3 to 8 characters of preview. The eye runs ahead of the hand by an average of 3.35 to 4.89 characters, depending on the study. The first version said roughly 5, which is the top of that range. Three consequences follow: untyped text needs the highest contrast, a line break must not hide the next word, and text that scrolls under the eye works against the learner. The research read this in secondary sources, a review chapter and a summary of Salthouse 1984. The reviewer checked it in Salthouse's 1986 review.

Source: https://uva.theopenscholar.com/files/cogage/files/anticipatory_processing_8.pdf ; https://www.jimdavies.org/summaries/salthouse1984.html

Status: Confirmed, with the eye-hand span made more precise. Basis: read in a source.

#### E4. Text to type at 28 to 32 px leaves a margin above the smallest size for fluent reading

Fluent reading needs an x-height of about 0.2 to 2 degrees of visual angle. At a distance of 60 cm and 96 px per inch, Intel One Mono gives 0.25 degrees at 21 px (the size keyflow uses), 0.33 at 28 px and 0.38 at 32 px. So 21 px is legible but close to the floor, while 28 to 32 px leaves a margin of 1.6 to 1.9 times for tired, older or low-vision eyes. The finding also asks that every other number on the typing screen be smaller than the text.

The approved plan sets the minimum at 32 px. The angles above were computed for Intel One Mono and have to be recomputed for the font that is finally used.

Source: Legge and Bigelow 2011, PMID 21828237, PMC3428264; visual angles computed from measured x-heights.

Status: Confirmed for the 0.2 to 2 degree range. The x-height of the font was not measured again. Basis: read in a source, with calculated angles.

#### E1. Light and dark should be offered as equals, or the app should follow the system setting

Reading is better with dark text on a light background, in younger and older adults. But the studies used characters of 0.22 to 0.34 degrees and found that the benefit grows as the text shrinks. At 28 to 32 px (0.33 to 0.38 degrees) the benefit is at its smallest, so the evidence barely supports a light default here. The tasks were proofreading and acuity, not typing, so applying them to typing is an inference. For dark mode the research suggests a lighter weight, by analogy with the Milan Metro signs: Noorda shortened ascenders and descenders there because white letters on red look wider.

The first version claimed that the app should default to dark text on a light page.

Source: PMID 25141597 (Human Factors 56(5):942-51); PMID 23654206 (Ergonomics 56(7):1116-24); https://www.ilpost.it/2017/07/15/bob-noorda-design-loghi/

Status: Corrected. Basis: read in a source.

#### E3. The caret must jump, not glide

At 60 words per minute a key arrives every 200 ms, so the tutor's 160 ms glide keeps the caret moving 80% of the time. At 75 words per minute (160 ms per key) it never rests, and at 100 (120 ms) it lags behind. The rule is that letter state and caret position change in 0 ms.

The research allowed an optional glide of at most 50 ms, switched off under `prefers-reduced-motion`, while the latency research proposed 80 ms. The approved plan settles this: the caret jumps together with the letter. The research also noted that in a monospaced font the caret can be placed at column times advance, with no layout reads. The plan instead measures the positions of the characters once, and then does no layout work per key.

Source: arithmetic at 5 characters per word; touch-typing-tutor `styles/typing-area.css:381` and `:453-467`.

Status: Confirmed for the arithmetic. The reviewer adds that no perceptual study supports either choice. Basis: measured (calculation).

#### E9. Substitutions are the most common error, and their share falls as speed grows

In Dhakal et al. (CHI 2018, 136 million keystrokes, over 168,000 volunteers), substitutions lead among the 168,960 participants: 1.65%, against 0.80% and 0.67% for the other two types, insertions and omissions. Among the fastest typists they still lead or tie, at 0.84% against 0.49% and 0.50%. Only the share shifts, from 64% to 46%. So a learner's mix of errors may change with skill, but the order of the types should not be expected to reverse. The paper classifies three types and never uses the word "transposition", so a fourth class needs its own definition.

The first version claimed that insertions and omissions are more common than substitutions except among novices. That sentence is the paper citing older work, not its own result.

These figures come from a dataset with non-commercial terms. The approved plan uses it only for reasoning and ships nothing derived from it.

Source: https://www.pokristensson.com/pubs/DhakalEtAlCHI2018.pdf

Status: Corrected. Basis: read in a source.

### Fonts

#### E5. Fonts differ widely on confusable letters, and è against é is the hardest pair for Italian

Each font was rasterised at weight 400 and equal x-height, and the score is 1 minus the overlap of the two shapes. A higher score means the letters are easier to tell apart. The mean covers the pairs I/l, l/1, I/1, O/0 and è/é.

| Font | Mean score |
|---|---|
| Sometype Mono | 0.395 |
| Courier Prime | 0.369 |
| Intel One Mono | 0.354 |
| Roboto Mono | 0.351 |
| B612 Mono | 0.326 |
| Atkinson Hyperlegible Mono | 0.323 |
| Red Hat Mono | 0.313 |
| JetBrains Mono | 0.267 |
| IBM Plex Mono | 0.240 |
| Overpass Mono | 0.239 |

The pair è/é is the closest of nine pairs in 14 of 16 monospaced fonts. It scores 0.24 in M PLUS 1 Code, 0.19 in Intel One Mono, 0.14 in Atkinson, 0.13 in JetBrains Mono and 0.12 in Red Hat Mono. No font solves it, so the research proposes a treatment of its own for a slip between è and é: show both letters at twice the size. Host Grotesk scores 0.14 on I/l, so it should not be used for key legends or text to type.

This compares shapes and is not a legibility study. It understates dotted or slashed zeros.

Source: in-memory rasterisation of the glyphs of the Google Fonts builds, December 2026.

Status: Not re-checked. Basis: measured.

#### E6. Two of the shortlisted fonts must be renamed if they are subset

The OFL FAQ (2.6) treats subsetting a web font as a modification, which normally does not allow the use of reserved font names. Intel One Mono reserves "Intel" and Routed Gothic reserves "Routed Gothic", so a build that subsets them has to rewrite the name table of the font. No reserved name is declared by Atkinson Hyperlegible Mono and Next, Sometype Mono, Lekton, Host Grotesk, Familjen Grotesk, Red Hat Mono, Overpass Mono, Jost, B612 Mono or Courier Prime. All of them are under the OFL and cover the Italian accents. The licence text has to be shipped with the image.

The duty disappears if the file is shipped unmodified. Fontsource's Latin file of Intel One Mono is 20,824 bytes, and together with Familjen Grotesk it makes 39,740 bytes. The approved plan has since chosen other fonts for the Two inks prototype, so the rule still holds but these two files are no longer the choice.

Source: https://openfontlicense.org/ofl-faq/ ; google/fonts `ofl/*/OFL.txt` ; https://github.com/dse/routed-gothic `LICENSE.md`

Status: Confirmed. The reviewer names Intel One Mono, Atkinson Hyperlegible Mono, Familjen Grotesk and Lekton among the files it read. Basis: read in a source.

### Fingers, keyboard and colour

#### E7. On the Italian layout the right little finger owns all the accented vowels

The X11 `it` layout puts è/é, +, ò, à, ù, ì, the apostrophe and the hyphen on the right-hand edge. Under the usual ten-finger assignment they all belong to the little finger, together with Enter, Backspace and Shift. è and é are the same key, and é needs Shift. This is where Italian typists need most guidance, and on a board coloured by finger it would be the largest coloured area. The drawing of the keyboard and the finger map must come from layout data, never from a US picture with changed labels.

Source: xkeyboard-config `symbols/it`, keys AD11, AD12, AC10, AC11, BKSL, AE11, AE12 and AB10.

Status: Confirmed. Basis: read in a source.

#### E8. A four-ink finger code can survive colour blindness, and the codes in use today do not

The table gives the smallest CIEDE2000 distance between any two finger colours under simulated colour vision deficiencies.

| Colour set | Protan | Deutan | Tritan |
|---|---|---|---|
| Proposed inks, light | 16.9 | 14.0 | 25.2 |
| Proposed inks, dark | 15.9 | 12.1 | 15.0 |
| Alternative set | 25.9 | 24.8 | 22.0 |

The smallest distances of the existing apps are 2.6 for keybr, 4.5 for the tutor and 7.1 for keyflow, all three under deutan. The alternative set is #F2C94C, #5FA8D3, #B5532A, #23408E and #17191C. The light set also gets steadily darker from the outer to the inner finger (L* 77.5, 61.2, 45.9, 33.0, thumb 8.7). Colour is still never the only signal. In this proposal, position and the drawn finger repeated it.

The approved plan does not adopt this ink set. The method and the reference values stay useful for any direction that gives colours to fingers.

Source: computed with the Machado 2009 matrices and CIEDE2000 on nominal sRGB values.

Status: Confirmed for the three proposed sets, recomputed exactly. The distances for the three existing apps are Not re-checked. Basis: measured.

### The five directions of the first proposal

None of these five is adopted as it stands. They are recorded because later work took parts from them or may return to them. The font sizes in KB are subsets.

#### C1. Quattro colori uses colour only for fingers and draws every movement between two letters as an arc, but two of its inks are too weak against their background

This was the first recommendation, and the approved plan replaced it.

- Origin: Scheidegger's 1964 patent orders the finger zones from outside to inside as yellow, green, red and blue, with a black thumb, and says that an order from light to dark proved favourable. It also calls the colours arbitrary. Pintori's 1953 poster for the Lettera 22 links letters with arcs in blue, yellow, red and green. That both use the same four colours is an observation, not a documented link. The body colour interprets a museum record of an azure Lettera 22 with 43 square grey keys.
- Type: Intel One Mono (15.5 KB, needs renaming) or Atkinson Hyperlegible Mono (13.2 KB) for the text, Familjen Grotesk (14.7 KB) for the interface, Lekton 700 (7.0 KB) for letters and figures above 40 px.
- Light: paper #FFFFFF, body #C9D9D8, ink #17191C (17.6:1), typed text #666E73 (5.2:1), secondary text on the body #3F494C (6.4:1). Little finger #F2B600 and ring finger #4BA56B carry black letters (9.6:1 and 5.8:1). Middle finger #C8372B and index finger #1C4A9C carry white letters (5.2:1 and 8.4:1).
- Dark: paper #1B2226, body #31413F, ink #F1F3EE (14.4:1), typed text #93A0A3 (6.0:1), inks #FFCB45, #5FC28A, #EE6352 and #5B86E5 with letters in #17191C (5.0:1 to 11.6:1).
- Typing screen: white paper on the upper 60% and body colour below, two or three lines of 44 to 52 characters at 30 to 32 px, a block caret in the ink of the finger that has to move, errors as an inverse black block, results only after the last key.
- Guidance fades in steps: arc, finger, key and caret ink; then no arc; then caret ink only on weak letters; then a plain caret and no keyboard. An arc draws in 90 ms, only during pauses.
- Hands and keys: ten thick strokes with round ends that rise to the home keys, no skin and no palms. Keys are flat, only the active one is filled, and a gap of half a key marks where the hands divide (T and Y, G and H, B and N).
- Path and statistics: one line of arcs from letter to letter in learning order, arcs between key pairs that are thicker where the pair is slower than the user's median, one sortable table with every metric, and a weekly poster made from the user's letter pairs.

The omission found by the reviewer is the contrast of the inks against their background. Yellow is 1.83:1 on white and 1.26:1 on the body colour, and green is 3.05:1 and 2.09:1. Yellow fails the 3:1 of WCAG 2.2 SC 1.4.11 on both, green fails it on the body, and yellow is the little finger's colour, which covers all the Italian accents. The letter on the caret is 5.8:1 on green and 5.2:1 on red, which breaks the proposal's own 7:1 rule. The first version gave the yellow figures only as a risk, to be solved with an ink outline, and presented the palette as ready. Another stated risk was that it could look like a toy or like Google's colours.

Source: https://patents.google.com/patent/AT250408B/de ; https://www.1stdibs.com/furniture/wall-decorations/posters/original-vintage-advertising-poster-olivetti-lettera-22-typewriter-alphabet-art/id-f_37354682 ; https://www.moma.org/collection/works/8824 ; https://www.lombardiabeniculturali.it/scienza-tecnologia/schede/ST120-00076/ ; google/fonts `ofl/lekton/DESCRIPTION.en_us.html` ; https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html ; contrast and font weights measured.

Status: Corrected. The patent, the poster and the text contrasts were confirmed, and the museum record could not be reached. Basis: reasoned, with measured contrasts.

#### C2. Cembalo treats every session as a musical study in which horizontal distance is time, so rhythm becomes visible before speed

- Origin: Ravizza's 1855 typewriter was called "cembalo scrivano" and had keys like a piano. Berio's Sequenza I (1958) uses proportional notation, where space equals time. The Michela steno machine, with 20 piano-like keys, has served the Italian Senate since the 1880s. Italian tempo words work in both interface languages.
- Type: Atkinson Hyperlegible Mono (13.2 KB) and Jost (19.7 KB), 32.9 KB in total. About ten notation signs would be inline SVG taken from Bravura (OFL) instead of its 323 KB font.
- Light: page #EAF0F5, ink #0F2233 (14.1:1), typed #55697A (5.0:1), staff #8FA3B3, early #A8480B (5.1:1), late #2B62B8 (5.2:1). Dark: page #16242F, ink #E8F0F6 (13.7:1), typed #8FA5B6 (6.2:1), staff #4F6678, early #FFA25C (8.0:1), late #7FB0F5 (7.1:1). Early, late and ink stay at least 22.6 CIEDE2000 apart in every simulated deficiency.
- Screens: ordinary lines of text, piano fingering numbers above new or weak letters only, and under each finished line a strip of its keystrokes in real time proportions. The path is a thematic index with the rhythm of the user's best run for each lesson. Statistics lead with evenness. Fingering numbers replace drawn hands. A metronome tick is optional and off by default.
- Risks: it needs explaining to people who do not read music, a fingering digit can be mistaken for a digit to type, and italic serif headings would push it towards the editorial default.

Source: https://en.wikipedia.org/wiki/Giuseppe_Ravizza ; https://en.wikipedia.org/wiki/Sequenza_I ; https://www.senatoragazzi.it/media/materiali/eng_michela_impaginazione_1.pdf ; contrast and font weights measured.

Status: Not re-checked. Basis: reasoned, with measured contrasts.

#### C3. Bozze treats each session as a proof that comes back corrected, with a different proofreading mark for each kind of slip

- Origin: proof-correction symbols, standardised in ISO 5776:2022, and the red and blue pencil of Italian teachers, where the blue error is the serious one.
- Type: Sometype Mono (12.3 KB) and Familjen Grotesk (14.7 KB), 27.0 KB in total, with about eight marks as inline SVG. Sometype Mono has no weight below 400, so it cannot be made lighter in dark mode.
- Light: page #F7F9FC, ink #1A2030 (15.4:1), typed #5D6678 (5.5:1), ruled lines #C3D2E2, red #C4261D (5.5:1), blue #1C4DA1 (7.6:1). Dark: page #22302E, ink #EDF2EC (12.1:1), typed #97A8A3 (5.5:1), red #FF8B7B (6.0:1), blue #7DB0FF (6.2:1), lines #3B4D4A.
- Screens: an exercise-book page with wide line spacing. A mark is drawn in the margin in 120 ms, only after the word is finished. Red is a slip and blue a repeated error. The path is a booklet with one sheet per unit. Statistics show the last text with its annotations, then a table of error type by finger. The keyboard is a small outline at the foot of the page, and a typographic pointing hand shows the next key on request.
- Risks: it can feel punitive, and it sits close to a newspaper look that the project wants to avoid.

Source: https://www.iso.org/standard/75955.html ; https://www.internazionale.it/opinione/giulia-zoli/2012/10/30/refusi-blu ; contrast and font weights measured.

Status: Not re-checked. Basis: reasoned, with measured contrasts. It leaned on the first version of E9, which was corrected.

#### C4. Stampo lets the user build a keyboard, where every mastered letter is a cap pressed onto the board

- Origin: double-shot moulding, where the legend wears off no sooner than the key itself, and Gorton, the engraving alphabet that became the lettering of keycaps.
- Type: Routed Gothic for legends, titles and figures (needs renaming, about 9 KB by estimate, lacks the euro sign and the ellipsis) and Atkinson Hyperlegible Mono (13.2 KB) for the text, about 23 KB in total.
- Light: page #F3F6F7, plate #D6DEE2, ink #1A2126 (15.0:1), typed #5F6C74 (5.0:1). Caps in petrol #17606B (white legend, 7.2:1), saffron #E8A317 (ink, 7.5:1), coral #E8634D (ink, 4.9:1), aqua #9FD3CC (ink, 9.8:1) and graphite #2B3238 (white, 13.0:1). Dark: page #1D2529, plate #2F3A40, ink #EEF2F3 (13.8:1), typed #95A3AB (6.0:1), caps #3F9DA8, #F2B838, #F07A64, #A8DDD6 and #5C6972.
- Screens: text on an empty page above the user's own board, drawn from above in real proportions, where keys not yet learned are bare switch crosses. The path is a moulding frame with the caps still attached. Statistics are a wear map from matte to polished. Each hand is one continuous outline. A key earned is pressed on in 120 ms, never while typing.
- Risks: keycaps are the cliché of the genre (B3), a beautiful board pulls the eyes down, which is the opposite of touch typing, and it has the heaviest SVG of the five.

Source: https://aresluna.org/the-hardest-working-font-in-manhattan ; https://github.com/dse/routed-gothic ; contrast measured.

Status: Not re-checked. Basis: reasoned, with measured contrasts.

#### C5. Linea shows the text as one continuous band at eye level, so the reader stays still and the line comes in

- Origin: Noorda's signs for the Milan Metro (1964), a continuous band with the station name repeated every five metres so that it can be read from a moving train.
- Type: B612 Mono (15.8 KB, designed and tested for aircraft cockpit screens) and Host Grotesk (16.1 KB), 31.9 KB in total.
- Light: page #F1F3F2, ink #101316 (16.7:1), typed #5C6468 (5.4:1), lines #D0211C (white, 5.4:1), #1E7F4E (white, 5.0:1), #F2B200 (ink, 9.9:1), #1B4B94 (white, 8.5:1) and #8E77B5 (ink, 4.8:1). Dark: page #202427, ink #F4F5F3 (14.3:1), typed #A0A8AC (6.5:1), lines #EF5A50, #4DB583, #FFC93C, #5B8BE6 and #B7A3DA with ink legends.
- Screens: a single line about 40 px high with the caret fixed at one third of the width. The text advances word by word, in 120 ms per word, and a coloured band above it names the lesson and the next stop. The path is a line with stops, and interchanges are review sessions. Statistics are a timetable, with punctuality for consistency. The home row is drawn as a continuous handrail, and the hands as wayfinding pictograms.
- Risks: roadmaps drawn as metro maps are common, moving text is tiring over 15 minutes and disturbs the preview (E2), and the identity of the real metro must not be copied.

This is not the same proposal as Lines (Linee), the alternative prototype in the approved plan.

Source: https://www.ilpost.it/2017/07/15/bob-noorda-design-loghi/ ; https://peoplesgdarchive.org/item/22407/metropolitana-milanese-milan-metro ; contrast and font weights measured.

Status: Not re-checked. Basis: reasoned, with measured contrasts.

#### D1. The first ranking of the five directions put Quattro colori ahead, but the scores are one opinion on designs that nobody has rendered

| Direction | Readability of the text (35%) | Comfort over 15 minutes (20%) | Teaching value (20%) | Distinctiveness (15%) | Build weight (10%) | Total out of 5 |
|---|---|---|---|---|---|---|
| Quattro colori | 5 | 4 | 5 | 5 | 4 | 4.70 |
| Cembalo | 5 | 4 | 4 | 5 | 3 | 4.40 |
| Bozze | 4 | 3 | 4 | 4 | 5 | 3.90 |
| Stampo | 4 | 4 | 4 | 3 | 2 | 3.65 |
| Linea | 3 | 2 | 3 | 4 | 4 | 3.05 |

The scores are a judgement informed by E1 to E9, not a user test. The reviewer warns not to treat 4.70 against 4.40 as a result. The approved plan replaced this ranking with a later comparison of three other directions, summarised under "Options discarded".

Source: weighted sum of the scores listed, with inputs E1 to E9 and C1 to C5.

Status: Confirmed for the arithmetic only. Basis: reasoned.

## Parameters

"Plan" in the finding column marks a value set by the approved plan with no finding on this page behind it. The palette and font values belong to the Two inks prototype and are provisional until a direction is chosen.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Minimum size of the text to type | 32 | px | E4, plan | Fixed rule. The research proposed 28 to 32 |
| Minimum contrast of the text to type | 7:1 | ratio | B1, plan | Fixed rule |
| Minimum contrast of typed text | 4.5:1 | ratio | B1 | Provisional. Proposed by the research; the plan only says it must stay easy to read |
| Minimum contrast of non-text elements | 3:1 | ratio | C1 | WCAG 2.2 SC 1.4.11 |
| Duration of letter and caret changes | 0 | ms | E3 | Fixed rule |
| Preview the learner needs | 3 to 8 | characters | E2 | The next word must never be hidden |
| Range of x-height for fluent reading | 0.2 to 2 | degrees | E4 | To check the final font |
| Thick stripes side by side over more than a quarter of the screen | at most 5 | stripes | Plan | Fixed rule, ITU-R BT.1702 |
| Font budget | 40, in two files | KB, compressed | Plan | 12 KB more only in the code section |
| Lines on the typing page | 6 | lines | E2, plan | Provisional, Two inks |
| Slant of the finger lanes | 5:12 | ratio | Plan | Provisional, Two inks |
| Width range of the letters in Inconsolata | 0.25 to 1 | em | Plan | Provisional, Two inks |
| Typing speeds for which the alphabet drawing holds | 50 to 400 | keystrokes per minute | Plan | Provisional, with typical differences between letters |
| Light palette: paper, ink, red | #A8C2D1, #081018, #9C000A | sRGB | Plan | Provisional. Ink 10.3:1, red 4.7:1 |
| Dark palette: paper, ink, red | #1F1814, #C2D8E0, #EE6145 | sRGB | Plan | Provisional. Ink 11.8:1, red 5.4:1 |
| Size of the letters shown after a slip between è and é | 2 | times the text size | E5 | Provisional. A research proposal that the plan does not mention |

## Options discarded

From the later comparison of three independent directions, scored by three automated reviewers with one criterion each:

| Direction | For learners | Originality | Feasibility | Total |
|---|---|---|---|---|
| Two inks (Due inchiostri) | 77 | 70 | 72 | 219 |
| Handrail (Corrimano) | 61 | 58 | 84 | 203 |
| Weaving (Tessitura) | 69 | 55 | 58 | 182 |

- Weaving does not become a prototype, because its drawing cannot show improvements smaller than one pixel. Its best ideas moved to Two inks: the minute divided by cause, the sentence that gets shorter, and sentences dense in the pair to train.
- Handrail in its original form. The handrail is the best-known symbol of the Milan Metro, so only a cleaned version, Lines, goes to a prototype.

From the first proposal:

- Quattro colori as the only identity, with Intel One Mono and Familjen Grotesk: replaced by the approved plan. Its yellow and green are too weak against their backgrounds (C1).
- Cembalo: needs musical literacy (C2).
- Bozze: punitive, and close to a newspaper look (C3).
- Stampo: keycaps are the cliché of the genre and pull the eyes down (C4, B3).
- Linea: moving text tires the reader and disturbs the preview (C5, E2).
- Blueprint grid, split-flap board, CRT terminal, Riso grain, and steno tape as the main look: rejected earlier, on judgement.

Single choices:

- A light default: the evidence concerns text smaller than ours (E1).
- A caret glide of up to 50 ms: the plan makes the caret jump (E3).
- Errors as an inverse black block: Two inks prints the wrong key small under the correct letter, so the text stays readable.

## Risks and open points

- Which direction to adopt. Two inks and Lines were both turned down. The one that replaced them, described in [Visual directions considered](visual-directions.md), waits for the owner's approval.
- No page was seen rendered during this research, because no browser was available. Every visual judgement on this page comes from source code, live CSS and calculation. The palettes have not been seen on real screens or by colour-blind users.
- Inconsolata will be compared in the prototype with Anybody, which is more striking but has some letters that would need redrawing.
- The glyph comparison (E5) does not list Asap, Inconsolata or Anybody. How well they separate è from é, and their x-height at 32 px, still have to be measured. Their reserved font names also have to be checked before any subsetting (E6).
- The treatment of a slip between è and é is not decided.
- The contrast of typed text has no approved figure.
- The evidence transfers only in part. The polarity studies used proofreading and acuity tasks (E1), and no perceptual study supports a caret that jumps or one that glides (E3).
- The two fonts of Two inks cover languages in the Latin script, Polish and Turkish included, but not Cyrillic or Greek. Those need another font, and Arabic and Hebrew also need right-to-left writing.
- Widening letters that are typed slowly has precedents, which the project will cite: Biometric Sans by Jonathan Zong (2018) and TypeTrace.
- The Olivetti name, Pintori's posters and the identity of the Milan Metro are inspiration only. The product must not use their names, logos or reproductions.
- touch-typing-tutor has no licence, so no code, artwork or text can be copied from it. Keyflow is under the MIT licence.
- References to the past can turn into costume. The research advises against paper texture, typewriter fonts for body text, bells by default and drawings of old machines.
