# Visual directions considered

This page records the three visual directions designed for Battuta, what the reviews said about them, and the numbers needed to build the prototypes. The three were designed independently. Three automatic judges then scored them, one per criterion: how well the direction serves a learner, how distinctive it is, and how feasible it is to build. Two inks (Due inchiostri) was the recommended direction and Lines (Linee) the alternative. Both became working prototypes. Weave (Tessitura) did not. The project owner tried the two prototypes and found both confusing: a third direction replaced them, and it is described first.

| Direction | Learner | Distinctiveness | Feasibility | Total |
|---|---|---|---|---|
| Two inks (Due inchiostri) | 77 | 70 | 72 | 219 |
| Lines (scored under its first name, Corrimano) | 61 | 58 | 84 | 203 |
| Weave (Tessitura) | 69 | 55 | 58 | 182 |

The learner and distinctiveness judges preferred Two inks. The feasibility judge preferred Corrimano.

How to read this page:

- Scores are on a scale of 100. They are opinions on written proposals. Neither the designers nor the judges rendered a screen in a browser, so nothing here is a user test.
- An independent reviewer checked the research behind the project, including part of the interface research, but gave no verdict on the three proposals or on the judges' reports. Those parts are marked "Not re-checked", even where a judge repeated a calculation.
- Where the approved plan and a proposal differ, the plan is the main text and the earlier version is described as such.
- Some ratios are marked "recomputed for this page". They apply the WCAG contrast formula to colours given in the sources.

## The verdict, and the direction that replaced both

The owner typed in the two prototypes and said that both are a little confusing, that they wanted something more like a game, and that of the two they prefer Lines. The letters that widen and change weight confused them most.

What this teaches:

- A drawing that has to be explained costs an explanation at every visit. Width as time and thickness as time lost needed a legend, and people read the legend first. A number with its name beside it does not.
- The scores in the next section did not see it coming. The reviewers looked at one page at a time and compared it with its older self. The question that worked later was which of several pages, side by side, is the clearest.
- "Nothing moves" is right for the text, not for everything. A game needs something that goes somewhere.

### The ball and the steps

The prototype was in [`web/prototypes`](https://github.com/ImJstNickDev/battuta/tree/c9fe245/web/prototypes) until the real pages took its place. A unit is a flight of steps, one for each stop, and a ball climbs it. The ball is the learner: it hops over every word typed without a mistake, and ends a stop in an open hand.

Each colour has one meaning on every page, so there is no legend:

| Colour | Meaning |
|---|---|
| Ink | done |
| White | what to strike now: the row, the key, the step with the button |
| A darker shade of the ground | still to come |
| Petrol | you: the ball, the letter to type, the finger to use, the points just won |
| Yellow page | a stop is over |

There is one shape, a flat parallelogram that leans by 5 parts in 12 like the columns of a keyboard. Each unit has a ground of its own colour. What is written always stands up.

- **Path.** What to do today is the white step with the only button and three pale stars to win. Behind it the stops done, with their stars. In front the ones to come, and the letters of the next unit. A line under the title has one tab for each day of the weekly goal: the days done, today, the ones left.
- **Lesson.** Ink covers the white row letter by letter. A word with a mistake has no hop above it, and the wrong letter stays underlined on the ink. Below, two hands rest on a keyboard that has only the letters already met. The finger to use reaches the key in full colour, at once for new letters and after a wait for the others.
- **End of a stop.** Three steps, each with a big star on top and its reason below: finished, precise (95 letters out of 100), fast (at least the usual speed). The ball touches the stars that were won and flies over the others. Every right letter is a point, and the points are inside the ball. A bar says how many are left to the next level.
- **Speed.** The same steps, one for each rank from Largo 3 up, with the words a minute that it asks for. The only button starts the test. Level is practice and stands beside the name of the learner. Rank is ability and has its own page. One sentence there says so.
- **Rain.** Words fall. The ones typed in time fly up to the number that counts them. The others stay on the ground, beside the number that counts those.

### How it was chosen

Simulated readers, each with a different background, looked at anonymous pictures and put them in order. They are language models: this is not a user test. The tables add up the places, so lower is better.

Six readers, four drafts:

| Draft | Clearest | Most fun | Would open it tomorrow |
|---|---|---|---|
| A winding road of stops | 12 | 18 | 14 |
| A road over the keys | 20 | 24 | 22 |
| A hand that gives the five | 20 | 9 | 17 |
| A ball that climbs steps | 8 | 9 | 7 |

All of them said that the winding road looked the most machine-made.

Five readers, the ball after the first corrections against two of the drafts:

| Version | Clearest | Most fun | Would open it tomorrow |
|---|---|---|---|
| The ball, corrected, with the hand at the end | 5 | 10 | 6 |
| The ball, first draft | 11 | 15 | 15 |
| The hand | 14 | 5 | 9 |

They also said what they had misread, and several of them misread the same things. That is what changed last:

- Hands drawn one row too low: the fingertips now lie on the keys, with the letter on the nail.
- Points found late: they are in the ball now, where the eyes already are.
- Advice right after a celebration sounds like a reproach. It opens the next stop instead.
- "16 letters of 32", a level strip in the middle of the page, a promise on what the letters are worth: read as other things, or not at all. They are gone.
- Speed in two units on two pages: it is words a minute everywhere.

Five more readers then went through ten pictures of a whole visit, in order, and an art director looked at the same ten. All five knew at once what to press, and took the ball for themselves. What most of them misread is gone, almost always because something was taken out:

- Two boxes at the foot of the path, for the letters and for the week, looked like more things to do. The letters are gone and the week is one line under the title.
- A small hand at the end of the line that shows how much is left meant "stop". The line is a plain bar.
- Letters not met yet, pale on the keys, and white ones on the dark finger, looked like keys to press. They are not drawn.
- Words typed in time, black on the ground of the rain, were taken for the lost ones.
- "97 letters right out of 100" beside "+46 points" did not add up. Both count the same letters now.
- "Largo 1", then "Adagio 3", looked like a step back. Every rank has its step, in a row, with its speed. It is still the first thing that readers stop at.
- "Challenge" made four of them ask against whom. The step says what it opens.

Taking things out has a price. Five readers compared each page with the one from before these corrections, without knowing which was newer. The end of a stop had small stars inside black steps: it was no longer a prize, and all five missed the big ones. They came back, on top of the steps. The speed page went from two buttons to one, and the ground of the rain got its number. Then five others compared the same pages with the same old ones. The numbers say how many of the five chose the new page:

| Page | Clearer, first and then | More of a game, first and then | Would keep it, first and then |
|---|---|---|---|
| Path | 5, 2 | 0, 2 | 4, 2 |
| End of a stop | 0, 3 | 0, 5 | 1, 4 |
| Speed | 3, 2 | 1, 3 | 3, 3 |
| Rain | 1, 5 | 3, 3 | 3, 3 |

Five readers are few, and one or two of them more or less mean nothing. On the path they missed the names of the days and the stars still to win. Both are back, and nobody has compared that page again.

### What stays weak

- All ten readers stopped at the ranks, because the numbers go down (3, 2, 1) while the learner goes up. In the game that they come from, 3 is better than 1.
- Level, rank, stars and points are many things to follow: four of the last five readers said so.
- The ball makes a layout for every word, because the count of right words in a row is text. The typing itself makes none.
- The pictures were judged, not the learning. Whether the ball distracts beginners is a question for real people, and reduced motion takes the hops away.

## What the first two prototypes changed

They were in [`web/prototypes`](https://github.com/ImJstNickDev/battuta/tree/ccf234f/web/prototypes) until commit ccf234f. Where they differ from the text further down, they win: the rest of this page is the proposal as it was before anything was built.

Automatic reviewers looked at each version, typed on it and scored it from 0 to 10, without knowing the earlier scores. These are opinions of a language model, not a user test: only people who learn to type with it can say if it works.

| Version | Direction | Learner | Readability | Art director | Product |
|---|---|---|---|---|---|
| First | Two inks | 7 | 7 | 7.5 | |
| | Lines | 5 | 5.5 | 6 | |
| Second | Two inks | 6.5 | 7 | 7.5 | 7 |
| | Lines | 5.5 | 6.5 | 6 | 7.4 |
| Third | Two inks | 8.2 | 7.9 | 8.3 | 7.9 |
| | Lines | 7.7 | 8.1 | 8 | 8.1 |

In the last round two reviewers preferred Two inks and two preferred Lines, each by a small margin. Most of what they asked for was added, and nobody scored it again.

What every version kept: the caret stays below the letter, marks are quiet, a mistake is told by its shape, a letter that was typed wrong is shown next to the right one.

### Both of them

- The day has an end. The space bar closes the results on the home page, which has already moved and says what comes tomorrow. Starting again is possible, but it is not what the page asks for.
- One session, one piece of advice: what cost the most time, and one thing to try.
- While a page has new letters the finger guide stays in place, and only the key to press changes. In the second version it appeared and vanished dozens of times next to the text.
- The first mistake of the first lesson is explained in one sentence: which key was pressed instead of which, and that typing on is allowed.
- Times are compared with the learner's own pace, in words. Only the five longest waits of a page have their seconds.
- Usual differences between letters are not drawn in the results. They say nothing, and they made the page hard to read: a letter stands out from 1.3 times the usual time.
- The home shows where the learner was some weeks ago, in the drawing itself. The app will do so only above a tenth of difference.
- Each line of the results has a sentence for screen readers, with its time, its mistakes and its slowest letters.

### Two inks

- The alphabet is drawn in code, not set in a font. In Inconsolata the wide letters had visible nicks, and white opened inside the words of the results. Drawn letters take any width with the same stroke, and they save a 33 KB font: Asap alone is 16.6 KB.
- A letter never typed is a pale hairline of average width. In the first version it was as wide as a slow one, which contradicted the sentence above it.
- The size of the letters is set once, on the pace of some weeks ago. As the learner gets faster the rows end earlier, and a measure joins their end to the place that they used to reach.
- The letters of the day stand on a solid block: ink for a new letter, red for one to type again. The finger guide, which uses the same drawn letters, puts the same block on the key to press, and writes the name of the finger below the key where it rests.
- The result is the page just typed: the lines stay where they were, and the slow letters become as wide as the time they took, in red where they went wrong. The others keep at least 0.86 of their width. When every letter was as wide as its time, some got down to 0.6 and the words were hard to read.
- The dark theme is blue as well: paper `#0B2738`, ink `#C2D8E0` (10.4:1), red `#FF4D3A` (4.7:1).

### Lines

- One rule everywhere: a thicker line is time lost. In the second version thick meant fast on one page and used on another, and today's letter had the thinnest line of all.
- On the map of the keys the thickness adds up what the letters of a lane cost, so the line of the day stands out without being told to. A pale halo is as thick as the line was some weeks ago.
- A line comes down from the highest letter of its lane and shows between the letters, so the colour of the day runs from its key to the name of the finger. Letters stood between two lines in the first version and on top of them in the second. In the third a line started from the lowest letter, and the colour came out of the wrong key.
- Under the text to type, the line comes in from the edge of the window. It ends with a step as wide as the letter to type, in the colour of the finger; below a space the step becomes a tray. A mistake breaks the line, and the letter that was typed stands in the gap.
- Under the results the same line is thin where the hand kept its pace and grows downwards, letter by letter, where it lost time. A dot is a mistake that was corrected. The falling chart of the first version is gone, because everybody read it as getting worse.
- Near-white with one orange is a common look of generated pages. The ground is pink, `#F6C8BF`, with ink `#1C1016` (12.3:1) and petrol `#00606B` (4.8:1) for the finger to use. The dark theme has ground `#2B141B`, ink `#F6D5CB` (12.6:1) and `#4FC0CB` (8.0:1).

### Weight

A build with Two inks alone is about 8 KB lighter, compressed: its script is 1.5 KB larger than that of Lines, its styles are about the same, and its font takes 16.6 KB instead of 25.7 KB.

### What stayed weak

- Two inks has letters for Italian and English in lower case, and only a few capitals and signs. Exercises on capitals, digits and code need about 78 more shapes, or a second typeface there. The page to type is quiet: the drawn letters appear only in the finger guide.
- Lines reminds people of the map of an underground. Its results are nearer to a common page with marks, and on a phone the lines have no room for the names of the fingers.

## Rules for every direction

The ball and the steps changed two of them, on purpose. Rule 2: the ball moves above the words, and the right words in a row are counted. Rule 5: there are hands, drawn flat, with the letters of the real keyboard on their nails.

One rule comes before the others: every mark carries information. If removing a mark loses nothing, it is removed. The starting point was a criticism of existing tutors, whose decoration says nothing.

### 1. The text to type is the most legible thing on the screen

It is set at 32 px or more, with a contrast of at least 7:1. Text already typed steps back but stays easy to read.

- Many typing apps do the opposite. Monkeytype's default theme gives 2.17:1 to the text still to type and 8.05:1 to the text already typed.
- Typists read ahead of their fingers. Salthouse's review lists mean eye-hand spans of 3.35 to 4.89 characters, so the next few characters matter most. The first version of the research said roughly 5 characters, which is the top of that range.
- Fluent reading works between about 0.2 and 2 degrees of visual angle (PMC3428264). The reviewer puts text of 28 to 32 px at 0.33 to 0.38 degrees. That was worked out for another typeface, so it must be repeated for the one chosen.

Status: confirmed for the Monkeytype figures, the eye-hand span and the fluent range. The thresholds of 32 px and 7:1 are decisions of the plan.

### 2. Nothing moves around the text during typing

There are no live numbers by default. The caret jumps together with the letter.

At 60 words per minute a key arrives every 200 ms, so a caret that glides for 160 ms is moving 80% of the time. The research topics disagreed on an optional glide (at most 50 ms in one, 80 ms in another). The plan settles the default: no glide.

Status: the arithmetic is confirmed. The reviewer found no perceptual study that supports either choice.

### 3. No decorative effects

No gradients, blurs, shadows, pills, card grids, emoji or uppercase labels. This follows from the rule that every mark carries information.

Status: a decision of the plan.

### 4. A mistake is recognised by its shape, never by colour alone

The same applies to every other piece of information. Colour differences can shrink or vanish in colour-blind vision. In the Corrimano palette, for example, the red and the brown nearly merge under simulated deuteranopia. Lines and shapes that carry meaning also need a contrast of 3:1 against their background ([WCAG 2.2, non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).

Status: the reviewer applied the 3:1 criterion when correcting another palette. The deuteranopia simulation: Not re-checked.

### 5. Keyboard and fingers are drawn from the user's real keyboard data

There are no fake keycaps and no cartoon hands. On the Italian layout è and é (one key), +, ò, à, ù, ì, the apostrophe and the hyphen all sit on the right edge, so a US picture with replaced labels would mislead.

Status: the position of the Italian keys is confirmed.

### 6. A limit on stripes

Never more than five thick stripes side by side on more than a quarter of the screen. This is the strictest limit in the ITU-R BT.1702 guidelines for photosensitive viewers. According to the proposals, the guidance (BT.1702-3) concerns more than five pairs of stripes, with a ceiling of 40% of the screen if they are still and 25% if they move or flash. The plan applies the lower figure everywhere.

The guidance is written for television, not for the web, so staying under it is prudent but proves nothing.

Status: Not re-checked. The feasibility judge read the guidance and confirmed the figures.

### 7. Light and dark are designed together

The app follows the system setting by default. The first version of the research, and all three proposals, leaned on a light default. The studies behind that (PMID 25141597; PMID 23654206) used characters of 0.22 to 0.34 degrees, and the advantage of dark text on light grows as text gets smaller. At 28 to 32 px it is at its smallest, so the evidence barely supports a light default here.

Status: corrected by the reviewer.

### Shared by both prototypes

- The grade mark is two seconds of keystrokes at the real speed of that grade, sparse for Largo and very dense for Prestissimo.
- Volume is counted in cartelle of 1,800 keystrokes, the standard page of Italian publishing (30 lines of 60). The Italian word for one keystroke is battuta, so speeds below are in keystrokes per minute.
- Both prototypes include the session, the home page and the results, with real typing, the same Italian text, and light and dark themes. The home page is shown on day one, on day twenty and at the end of the course, with simulated data.

## Two inks (Due inchiostri)

Status: Not re-checked. The judges recomputed many of the contrasts, font measurements and coverage figures. Exceptions are noted where they appear.

### Idea

One sheet of blue paper, one black ink, one red ink. The home page is the user's own alphabet, drawn from their typing data. A slow letter is wide and a fast one is narrow. A letter the user knows little or gets wrong is thin. Red means one thing: to be typed again.

The alphabet always fills the width of the page, so as typing gets faster the letters become taller and slimmer. The Italian word svelto means both quick and slim.

The origin is the two-colour typewriter ribbon, on which a correction meant going back and striking the right letter over the wrong one. The proposal carried that story into the interface, with ribbon and paper names. The distinctiveness judge asked for it to be removed, so in the prototype the origin stays in the documentation only.

### Palette

The plan's palette:

| Role | Light | Contrast on paper | Dark | Contrast on ground |
|---|---|---|---|---|
| Paper | `#A8C2D1` | | `#1F1814` | |
| Ink | `#081018` | 10.3:1 | `#C2D8E0` | 11.8:1 |
| Red | `#9C000A` | 4.7:1 | `#EE6145` | 5.4:1 |

The dark theme is the light one reversed: a pale blue ink on a dark ground.

The distinctiveness judge, whose palette the plan adopted, also gave two light tones:

- Secondary text `#232E38`, 7.4:1 on paper.
- A struck-over letter `#B6322D`, 3.2:1 against both paper and ink.

The red is below 7:1 in both themes, so it cannot be the colour of text the user has to read and type.

The first proposal used a lighter paper and a navy dark theme. Its colours are superseded, but its method for derived tones is still useful: each tone is a mix of ink and paper, computed with `color-mix` in OKLab.

| Tone in the first proposal | Mix | Light, on `#C2D8E0` | Dark, on `#0F2839` |
|---|---|---|---|
| Ink | full | `#081018`, 12.9:1 | `#DCEBF1`, 12.4:1 |
| Red | full | `#B9020C`, 4.6:1 | `#EE6145`, 4.65:1 |
| Text to type | ink 76% | `#2D3942`, 8.0:1 | `#A6B8C1`, 7.4:1 |
| Secondary text | ink 66% | `#3F4C54`, 6.0:1 | `#90A3AE`, 5.8:1 |
| Input lines, unknown keys | ink 46% | `#64737C`, 3.3:1 | `#667B89`, 3.4:1 |
| Finger stroke | ink 14% | `#A4B8C0`, 1.39:1 | `#294050`, 1.41:1 |
| Fields and bands | ink 8% | `#B1C6CE` | `#1E3546` |
| Wrong letter under the right one | red 84% light, 86% dark | `#C04138`, 3.5:1 | `#CD5B47`, 3.75:1 |

The derived tones must be recalculated for the new paper. Several judge requests below name colours that were measured on the first one. On `#A8C2D1`, recomputed for this page, `#64737C` gives 2.64:1, below the 3:1 needed for meaningful lines, and `#2D3942` gives 6.37:1.

Rules that carry over from the proposal:

- There is no third colour and no blend mode. A second strike is painted on top of the first.
- Red never colours a button or a link. Apart from the wordmark, it marks one thing at a time.
- The main button is solid ink with paper-coloured text, 48 px high with 3 px corners. Groups are separated by white space and a shared left edge.

The proposal also claimed that text to type never fell below 7.6:1 across its 35 combinations of paper and ink. The feasibility judge found this wrong: its own dark default gave 7.41:1, and another dark paper 7.34:1. The proposed optional papers and ribbons are not part of the plan, which only requires a theme setting.

### Type

Two free typefaces, 36 KB in total according to the plan, within a budget of 40 KB in two files.

Asap sets everything that is read: exercises, interface and numbers.

- The proposal fixes its width axis at 100 and uses weights from 400 to 700.
- Its letters keep the same width between those weights. Only the backtick changes. A letter can therefore change weight without moving its neighbours, provided kerning is off.
- It was chosen by comparing glyph shapes. The proposal's shares of ink that differ between two letters, where higher is safer, are below.

| Typeface | e and o | I and l | Nearest letter, weighted by Italian frequency | x-height with 60 characters in 900 px |
|---|---|---|---|---|
| Anybody | 0.11 | 0.07 | 0.152 | 18.6 px |
| Atkinson Hyperlegible | 0.19 | 0.32 | 0.234 | 17.3 px |
| Asap | 0.23 | 0.28 | 0.246 | 18.1 px |

Inconsolata draws the alphabet.

- All its letters share one advance width, adjustable from 0.25 to 1 em. Equal time therefore gives equal width, with no new letterforms to draw. Narrow letters such as i, j and l already have slabs.
- The advance is 250, 500 and 1000 units at width settings 50, 100 and 200, and weight does not change it.
- An `avar` table bends the values in between: setting 75 gives 400 units instead of 375. If the build deletes that table, the advance is exactly 5 units per point of width, so the width setting is the slot in em multiplied by 200.
- Its x-height is 0.457 em, against 0.593 em for Anybody.

Anybody was the proposal's original display face. It is more striking, and the prototype compares the two on the same data. Its limits are known. At the same setting an m is 3.4 times as wide as an i (0.929 em against 0.272 em), so the axis would have to be solved letter by letter. i, j, l and ì need redrawing in four masters. At weight 450 f stops at 0.75 em, t at 0.82, z at 0.84 and r at 0.93. An m cannot go below 0.34 em, or 0.45 em at weight 700.

The size total needs checking on a real build. The feasibility judge estimated 23 KB for Asap and 38 to 42 KB for Inconsolata after trimming the axes of a 128-character set. The plan does not say which characters its 36 KB include. An alphabet needs far fewer than 128.

Type sizes from the proposal, as size and line height in pixels:

| Use | Size |
|---|---|
| Text to type, 1280 x 665 | 32/54 |
| Text to type, 1280 x 720 | 34/58 |
| Text to type, 1920 x 945 | 44/76 |
| Main sentence of a page | Asap 600, 30/38 |
| Body | Asap 400, 17/26 |
| Actions | Asap 600, 17/24 |
| Smallest text | 15/22 |

Alphabet line height is 0.94. Tables use tabular figures. Everything is left-aligned and in sentence case.

The proposed wordmark is battuta in lower case, with the first t in red and the second in ink struck about half a slot late, so that they share a crossbar. The favicon is the two t's alone. The red t conflicts with the rule that red means only "to be typed again", so it needs a decision if the wordmark is used.

### The typing page

The page has six lines, visible from start to end. Nothing scrolls.

```
  oggi il gatto grigio legge il giornale sul tappeto di nonna
  poi guarda la pioggia e gira la pagina con un colpo di coda
                   h
  a giugno la luna sorge tardi e gli alti pini sognano la neve
```

Layout, from the proposal. A line holds at most 60 keystrokes.

| Window | Text | Measure | Key unit of the guide |
|---|---|---|---|
| 1280 x 720 | 34 px, line step 58 px, first line 48 px from the top | 885 px, left edge at about 198 px | 52 px, guide 244 px high |
| 1280 x 665 | 32/54 | not stated | 48 px |
| 1920 x 945 | 44/76 | 1146 px | 68 px |

States of a letter:

- To type: full ink, weight 400. This is the strongest text on the page. The proposal had it the other way round, with text ahead at 8.0:1 and typed text at 12.9:1.
- Typed: it steps back and stays legible. The learner judge suggested `#2D3942`, to be recalculated for the new paper. The distinctiveness judge suggested weight 600 in full ink, but that makes typed text heavier rather than quieter, which does not fit the plan's rule.
- Caret: a bar 3 px thick, 0.46 em below the baseline and as wide as the letter. It jumps with no easing.
- Mistake: the wrong letter is printed small below the right one, so the user sees which key they confused and the text stays readable. In the proposal the bar also turns red and thickens to 6 px, which gives the mistake a shape.
- After the correction: the learner judge asked for the wrong letter to go and a thin bar in black ink to stay. The proposal kept the double letter and a 3 px red bar.
- A letter typed instead of a space prints alone in the gap. A space typed instead of a letter prints a low underscore. If several wrong keys fall on one letter, only the first is printed and all are counted.

By default a mistake shows at once but does not block, and Backspace works. Blocking is an option. The proposal made the caret wait in the guided path.

The first drawing placed the wrong letter behind the right one, 0.16 em lower. The feasibility judge measured the expected letter over the wrong one at 2.28:1 in light, 1.98:1 in dark and 1.72:1 in simulated protanopia. Printing it lower, clear of the expected letter, avoids that overlap.

No speed is shown while typing. The proposal lets tests switch on a figure that updates at the end of each line.

### The home alphabet

```
  Today G: it is the letter that costs you most time.          12 minutes

  │ a │ à  │ b  │ c │ d │ e │ è  │  f  │▓▓▓ g ▓▓▓│ h │i│ ì  │l│
  │ m │ n │o│ ò  │  p  │   q    │r │s│t│ u │  ù  │  v  │   z    │

  width: time       weight: confidence       red: to be typed again

                  [        Space to start        ]
```

Bars and brackets only show slot widths here. In the interface there are only letters.

Order. Two lines of thirteen in dictionary order, with accented letters after their base: a à b c d e è f g h i ì l, then m n o ò p q r s t u ù v z. That is 21 Italian letters plus five accented keys, 26 in all, so English also fits as a to m and n to z. é shares the slot of è. In Italian, j k w x y come at a later stage.

Width. It shows the user's time on a letter compared with their own average.

1. The time of a letter is the interval since the previous key. Only correct strikes count, and word beginnings are left out because they include reading time.
2. It is smoothed with a half-life of about 150 strikes, and pulled towards the user's median while the letter has few strikes. One bad keystroke cannot inflate a letter.
3. In the proposal, slot width = 0.5 em x (time on the letter / pace), limited to 0.27 to 1 em. The pace was a target speed. A letter exactly at the pace took 0.5 em and one twice as slow took 1 em.
4. The plan replaces the target pace with the user's own average, and Inconsolata moves the lower limit to 0.25 em.
5. A letter the user does not have yet was drawn wide, at 0.86 em. In an earlier version it had a neutral width, and the alphabet shrank as data arrived.

Height. The block always fills the page width, so the type size follows from the widths. If widths were only relative to the user's average, general speed would not show at all. The learner judge's answer is a single lifelong scale for height that never resets: at 1280 px wide, 112 px at 40 keystrokes per minute and 230 px at 400. The plan says that with typical differences between letters the drawing holds from 50 to 400 keystrokes per minute. No source gives the curve between those points. One formula fits both statements, and is offered here as a starting point, not as a decision: take the type size from the speed scale, set the average slot in em to line width / (13 x type size), then multiply each slot by letter time / own average and apply the limits.

Weight. It shows how far the user can count on a letter.

- 200 for a letter hardly typed yet.
- 450 to 700 for letters with data, set from the lower confidence bound of accuracy. This covers both unreliable letters and letters with too little evidence.
- A letter with data never goes below 450. In Anybody, a slow and unreliable g at weight 300 held less ink than a fast and reliable one (0.190 against 0.269 square em), which reversed the message. With the floor at 450 the order is right (0.322 against 0.236). These measurements must be repeated with Inconsolata, and the font subset must include weight 200.

Red. One letter is red: today's letter.

- When all the letters are in, it is a pair instead.
- It is the letter or pair that costs most: frequency x (time on it minus the user's pace), expressed in seconds per cartella. An example from the proposal: a p at 420 ms against a pace of 300 ms costs about 5 seconds per cartella.
- Width alone must not choose it, because the widest letter is often a rare one.
- Today's letter is never drawn lighter than 450. It also needs a mark that is not colour, such as the underline proposed for the learning path.

When it changes. A letter is redrawn only when the improvement is larger than the noise, usually after 2 to 4 sessions. With a true gain of 2 to 6% per session, the proposal's simulation could tell the change from noise after one session only 6 to 27% of the time. A judge's own simulation gave 5 to 21%.

Interaction. Pressing a key on the real keyboard opens that letter: speed, errors, and the key hit in its place. The distinctiveness judge asked for this to work only while the alphabet has focus. Space starts the session.

Layout from the proposal. Margins are 56 px at 1280 (line width 1168) and 88 px at 1920 (line width 1744). The header is 56 px high and the alphabet starts at 72 px from the top. In the simulation the type grew from 112 px on the first evening to 202 px on a finished alphabet at 1280 wide, and from 167 to 303 px at 1920. A phone shows four lines of 7, 6, 7 and 6 letters at about 76 px. A finished alphabet leaves 213 px at 1280 x 665 for content that needs about 254, so the layout must scale by height as well as width.

Two parts of the proposal are not in the plan. One is the "sheets", a pace that rose in steps of about 15% and made the alphabet shrink by about 13% each time. The other is the opening scale that began at 100 keystrokes per minute.

The home page also tells the user what a new letter is worth, for example "With G and U the words you can type go from 60 to 75 in 100". The figures depend on the generated letter order and must be computed on the shipped word list.

### The results page

- The first line is a sentence with the numbers. The page gives one piece of advice.
- "Where a minute goes" is one line of 60 seconds, divided into flowing typing, slow pairs, pauses and corrections.
- Once a month the user types the same sentence again, set at their own rhythm. The lines are stacked, and progress is a line that gets shorter. The learner judge asked for the median of three attempts.
- Rhythm lines use the same width axis. Each slot is the time taken to reach that letter. In the proposal the letter stretches up to twice the user's pace. Beyond that, white space appears before it. Pauses over 1.2 s are cut and labelled. The type was 29 px at 1280 and 44 px at 1920, scaled so that the slowest line fills the page.
- The proposal also showed the fastest and slowest lines, all lines of the day in miniature, and the letter worked on at 300 px with its earlier shape behind it. The earlier shape must be grey, not red.
- Values that need precision use an ordinary chart or table. The proposal keeps type as a chart for cases where the shape is the message.

### Keyboard and fingers

- Letters stand at their true staggered positions, in key units from the left edge: q at 1.5, a at 1.75, < at 1.25 and z at 2.25 on the Italian ISO layout. There are no keycaps, no frame and no colours per finger.
- Known letters are set in Asap at 20 px. Keys not known yet are 3 px dots. F and J carry a short bar, like the ridge on the real keys.
- The finger is one rounded stroke, 0.62 of a key wide (32 px at 1280), from the resting key to the target. Example reaches in key units: f to g 1.0, f to r 1.03, f to v 1.12, ò to è 1.25, f to b 1.8, ò to ù 2.0, the number row 2.1 to 2.7. A home-row key is a dot. Space is a horizontal stroke for the thumb.
- The stroke needs an outline of at least 3:1 in both themes. As first drawn it was 1.39:1 on paper.
- The guide also speaks: "g: left index, one key to the right".
- In the first lessons it also shows the finger lanes, at the 5:12 slope of real staggered keyboards.
- The proposal showed the guide for the first two sessions of a letter, then only after a hesitation of 2.5 times the user's pace. The plan states the principle without the figure: the guide fades key by key and returns after a hesitation.
- Key combinations use several strokes together.

### Games

The plan has three games, all fed with the user's weak pairs and recorded in the same log as the lessons: A tempo (follow a rhythm), Pioggia (falling words) and Eco (type from memory a word just seen).

Only A tempo comes from this proposal. Its starting values are: four bars of four keys per line, a beat that starts at 85% of the user's pace, a tolerance of 60 ms, tempo up 4% after four clean bars and down 4% after two bad ones, and 90 seconds in all. Mistimed keys were printed in red, shifted left or right. Under the plan's rule for red, the shift must carry that information instead. The other two proposed games were a dialogue with timed replies and a race against yesterday's page. Neither is in the plan.

### Motion

Nothing animates while typing. Values from the proposal:

- First alphabet after the placement test: 900 ms, `cubic-bezier(.2,.7,.1,1)`, all letters together, once.
- A letter that has improved closes in 700 ms, then the lines grow in 500 ms with a transform.
- Page change: 220 ms. Result lines appear 60 ms apart with no fade. The guide appears in 120 ms.
- With reduced motion every item shows its final state at once, and the before and after of a letter stand side by side.

### Accessibility

- Mistakes carry a second letter and a bar, so they do not depend on colour.
- The alphabet is an ordered list of 26 buttons with names such as "g, 420 milliseconds, 94 per cent, today's letter". The same data is available as a table.
- Focus is a 3 px outline in ink with a 3 px gap. Tab keeps its normal function, Esc pauses.
- Screen readers get a line-by-line mode: it reads the line, takes input in a real text field and reports mistakes at the end of the line.
- In forced-colours mode, system colours replace both inks. The position of the wrong letter and the bar remain.
- At 400% zoom lines break again at 45 or 30 keystrokes. Touch targets are at least 44 px, mouse targets 32 px.
- Interface text must be tested with strings 40% longer than English.

### Performance

The plan's budgets apply, compressed where they are sizes: 35 KB of JavaScript up to the first letter typed, 110 KB for a complete first visit, 40 KB of fonts in two files plus 12 KB only in the code section, 1 ms of our own work per key (p95), 32 ms from key to screen at 60 Hz (p95), and no layout recalculation per key.

- The page has one element per character, with positions measured once. Each key changes at most two classes and one transform.
- The alphabet is 26 text elements. There are no images, shadows, filters or blend modes.
- `font-stretch` and `font-weight` are used instead of `font-variation-settings`. The feasibility judge confirmed this is right, because `font-width` is still missing in Chrome.
- Text to type needs `font-kerning: none`. Browsers drop the kerning between two letters of different weight, so the line would shift as the weight changes: up to 1.0 px in the sample lines and 2.0 px at "r,".
- Rhythm lines round widths to steps of 5. The proposal counted at most 21 font instances, on Anybody's narrower axis.

### Honest risks

- Shapes were judged from low-resolution rasters, not on a real screen. The alphabet, the rhythm lines and the printed mistake need a prototype before anything is built on them.
- Width as time must be learned. The proposal's test is about ten people with no explanation, asked which letter is slowest. If fewer than eight answer correctly, the legend stays on the page.
- The picture is the font. If the font fails to load, the message is lost. Both typefaces cover Latin languages, including Polish and Turkish, but not Cyrillic or Greek.
- Rare letters can distort the drawing. à è ì ò ù q z are 2% of keystrokes but fill 7 of 26 slots.
- A letter whose time has not changed looks wider when the others improve. A judge measured 90 to 117 px in the first design. Comparing with the user's own average does not remove this.
- Progress slows. A judge's simulation gave about 23 redraws a week in weeks two and three, and 1.5 a week at three months.
- New letters arrive wide, so progress does not always look like growth.
- Pale blue may look cold, or grey on cheap panels. It should be tried early on a low-end screen.
- Cartella also means computer folder in Italian. It must be explained at first use and kept out of text about files.
- The timing data in the simulations is synthetic. The limits of the width scale should be checked again with real use.

### What the judges asked to change

Each entry gives the request, the reason where one was given, and how the approved plan stands on it. L is the learner judge, D distinctiveness, F feasibility. Status of all entries: Not re-checked.

#### Dose, learning and texts

1. Make the daily goal 12 minutes, not one cartella (L). 1,800 keystrokes take 36 minutes at 50 per minute and 25 at 72. The cartella should only count volume. Adopted.
2. Make a page last about 90 seconds: two short lines at 50 keystrokes per minute, five at 200 (L). Six full lines last 7 minutes at 50, with no feedback until the end. Open: the plan keeps six lines and does not say how a beginner's page is shortened.
3. Start the pace scale at 40, not 100 (L). Students in the cited study reached about 72 on an unseen text after 14 hours. The plan has no pace steps and says the drawing works from 50.
4. Give people who look at the keys a separate baseline for the new method, and keep the old speed as the line to cross (L). Adopted, with two separate curves. The plan finds these users with a line typed with covered hands rather than with the question the judge suggested.
5. Add an optional exercise in which a word changes on screen just before the user reaches it (L). Only someone looking at the screen types it correctly. Adopted as an example of exercises that need the eyes on the screen. The judge asked for a test with real users.
6. Use complete, funny sentences rich in the pair being trained, as soon as the known letters allow (L, D). The proposal had only filler lines. Adopted for complete sentences dense in the pair.
7. Once all letters are in, name a pair instead of a letter, chosen by seconds lost (D). The key before is often the cause. Adopted.

#### Home page

8. Put the sentence, the button and the day's minutes at the top, with the alphabet below (L). Partly adopted: the plan's sketch has the sentence and the minutes above, and the button below.
9. Show general speed as height on one lifelong scale that never resets (L). Finishing a sheet shrank the type by 13% the next day, so success looked like loss. The plan keeps growth with speed and drops the sheets, without giving the scale.
10. Use width only to compare each letter with the user's own average (L). Adopted.
11. Stop rare letters from driving the picture (L). They alone can hold the alphabet at 151 px instead of 180, and ù appears 2.5 times per cartella, so its smoothing lasts two months. The judge gave no fix. Open.
12. Make the picture and the sentence point at the same letter (L). Adopted: the red letter is the one named in the sentence. A rare letter can still be wider than it.
13. Draw the alphabet and the rhythm lines with Inconsolata (D). Anybody cannot reach the promised widths, and F called this blocking until a font is made. Adopted, with Anybody kept for comparison in the prototype.
14. Show a one-line legend on the page (L), at least for the first week (D). Adopted in the plan's sketch, with no time limit stated.
15. Scale by height as well as by width (F). Not mentioned in the plan. The prototype needs it.
16. Open a letter when its key is pressed on the home page (L, D), only while the alphabet has focus (D). Adopted, without the focus condition.
17. Start with Space (D). Adopted.
18. Let the user close a finger and recalculate the course (L, D). Adopted as a setting for which fingers are used.
19. Leave no mark for a missed day, and set the goal in days per week (L). Adopted: a weekly goal in which a missed day resets nothing.

#### Typing page

20. Make the text to type the strongest text on the page, in full ink (L, D). F raised the same point. Adopted.
21. Give red a single meaning, "still to be typed again" (L). In the proposal it meant a mistake, today's letter and last month's shape. The plan adopts one meaning, but applies it to both mistakes and today's letter, where L wanted today's letter bold and underlined instead.
22. Clear the mark after a correction and leave a thin bar in black ink (L). At 10% errors a page kept about 35 red double letters. The plan does not describe the state after a correction, but its meaning for red points the same way.
23. Do not print the wrong letter under the expected one (F). The contrast was 2.28:1 exactly when the user needs to read the letter. Adopted: it is printed small, lower down.
24. Turn kerning off, or use two stacked copies of the line clipped at the caret (F). Not mentioned in the plan. The prototype needs it.
25. Outline the finger stroke (L). The judge named `#64737C`, 3.3:1 on the first paper. The colour must be recalculated for the plan's paper.
26. Add the guide in words (L). Adopted.
27. Raise secondary text to 7:1 (F, D). F gave mixes of 72% in light and 74% in dark for the first palette (`#344049`, 7.18:1, and `#A2B4BD`, 7.09:1). D gave `#232E38` for the plan's paper, 7.4:1.
28. Try small finger digits under letters not yet mastered (D). The line step would need about 68 px instead of 58. Drop them if they do not speed up learning. Not in the plan.
29. Show finger lanes at the 5:12 slope in the first lesson, without tubes or metro words (D). Adopted for the first lessons.
30. Show a plain line drawing of two hands in the first lesson only, below the keyboard and never over it (L). Not in the plan, which excludes cartoon hands.

#### Colour and voice

31. Commit to a deeper blue (D). The first paper was close to the ground of Tessitura, and pale blue was becoming a default of its own. Adopted: `#A8C2D1`, `#081018` and `#9C000A`.
32. Make the dark theme the reverse of the light one (D). The navy and coral version looked like a stock theme. Adopted.
33. Tell no story in the interface: plain colour names and no ribbon talk (D). One proposed paper name, Assorbente, also means sanitary pad in Italian. The plan uses plain names.

#### Results and proof

34. Add "Where a minute goes" (L, D). Adopted.
35. Add the same sentence set at the user's rhythm over time. D wanted it weekly and scaled to the user's own pace. L wanted it monthly, with the median of three attempts, because at three months a weekly comparison goes the wrong way 41% of the time. The plan chose monthly.
36. Draw last month's shape in grey, not red (L). It follows from the plan's rule for red. The judge's `#64737C` needs recalculating.
37. Write headlines that praise finished work, and name letters only from pooled data (L). In a single line set at the user's rhythm, 56 to 89% of the width variation is chance. The plan says the app declares progress only when it can be measured.

#### Before release

38. Prototype the home page on day one, on day twenty and finished. If the finished alphabet is not the most beautiful of the three, change the drawing, not the words (D). Adopted, with simulated data.
39. Credit Biometric Sans and TypeTrace (D). Adopted.

## Lines (Linee, from Corrimano)

Status: Not re-checked. The judges repeated the geometry and contrast calculations.

### Idea

Every finger has a line, at the true slope of the keys. The same line is the caret, the keyboard, the course and the chart.

The first version was called Corrimano, Italian for handrail, and took its idea from the [handrails](https://artsupp.com/en/artists/franco-albini/corrimano-metropolitana-milanese) of the first Milan metro line of 1964. The distinctiveness judge pointed out that the handrail is the best-known symbol of that metro. The plan therefore removes the name, the enamel colours and the metro words. The geometry stays, because it comes from the keyboard.

- On staggered ISO and ANSI keyboards the rows shift by 0.5, 0.25 and 0.5 of a key. A finger's column leans 1.25 keys over 3 rows, exactly 5:12, or 22.6 degrees from the vertical.
- A straight line at that slope passes within one twelfth of a key of every key centre. It is the only angle in the system.
- Lines are named by the digit at the top of their column: 1, 2, 3, 4 for the left hand and 7, 8, 9, 0 for the right.
- Lines are told apart by position, number, shape and finger name, never by colour.

### Palette

Neutral tones, as proposed:

| Role | Light | Contrast | Dark | Contrast |
|---|---|---|---|---|
| Ground | `#E2E6E2` | | `#231B18` | |
| Text to type | `#16201E` | 13.2:1 | `#ECE8E1` | 13.85:1 |
| Typed and secondary text | `#414C49` | 7.07:1 | `#BDB3A8` | 8.20:1 |
| Resting lines, never text | `#75807C` | 3.24:1 | `#83776C` | 3.88:1 |

One accent at a time marked the pair of fingers in training. These were the enamels, so the plan drops them in that form. It does not name a replacement. The values are kept here as a record.

| Fingers | Light: accent | Text `#FBFCFA` on it | Line on ground | Dark: line | Contrast on ground | Dark: panel | Text on panel |
|---|---|---|---|---|---|---|---|
| Index | `#00566A` | 8.04:1 | 6.56:1 | `#58B5C6` | 7.12:1 | `#094756` | 8.40:1 |
| Middle | `#A61B2B` | 7.25:1 | 5.92:1 | `#F0807A` | 6.50:1 | `#851B26` | 7.88:1 |
| Ring | `#1E5B38` | 7.82:1 | 6.38:1 | `#74C08A` | 7.77:1 | `#1F4B30` | 8.16:1 |
| Little | `#70451A` | 7.99:1 | 6.52:1 | `#D9A15E` | 7.42:1 | `#5D3A1A` | 8.25:1 |

A mistake is an inverted block, 13.2:1 in light and 13.9:1 in dark. There is no red for wrong and no green for right. The proposal also described a quiet version of the home page, with ink lines on the plain ground, which needs no accent.

### Type

- Atkinson Hyperlegible Next, variable, weights 200 to 800: 30.2 KB as proposed. The feasibility judge measured 26.4 KB for 128 characters.
- Atkinson Hyperlegible Mono, only in the code section: 15.2 KB as proposed, 13.2 KB measured.
- Its deepest descender is the g at 0.192 em, so a line can run 0.30 em under the baseline without touching it.
- Sizes at 1280 and 1920 px wide: result figures 88 and 128, day headline 40 and 60, keyboard letters 39 and 58, text to type 32 and 44 with a line pitch of 2.0, interface 18 and 20, labels 15 and 17.
- On dark grounds text loses 30 to 40 units of weight.

### The typing page

- The proposal had four lines of up to 56 characters, 32 px on a 64 px pitch, 762 px wide at 1280, and 44 px on 88 px, 1047 px wide, at 1920. A band 64 px high (88) at the top showed the lines in training. The judge asked for a fixed page of six lines instead.
- The line enters from the left edge of the window, runs 0.30 em under the words and turns up before the next letter. That turn is the caret. The proposal gave it 4 px of thickness (5.5 at 1920), a corner radius of 8 px (11) and a height of 33 px (46). The upright should be 2 px and painted behind the text.
- A finished line of text keeps a 2 px line.
- Small digits (14 px) under keys not yet mastered say which finger to use. They are printed before the user starts and never move.
- Wrong key: the expected letter becomes a solid block and the line is cut beneath it. After the correction the block goes and a small crossbar stays.
- The guide appears after 2.5 times the user's median interval, and never before 0.7 s. It is always present only for a brand-new key.

### The home page

- The home page is the keyboard. Eight lines enter from the sides and turn up into their columns of keys. The start button is the space bar.
- Lines turn horizontal at 3.75, 4.15, 4.55 and 4.95 units below the number row, little finger first. The bend radius is 0.42 unit.
- Thickness runs from 0.08 to 0.30 unit in six steps and shows speed against the user's target. Letter weight runs from 300 for a closed key to 800 for a fast one, also in six steps.
- The grid is 15 key units wide. One unit was 72 px at 1280 and 108 px at 1920, a multiple of 12, so the slope lands on whole pixels.
- Pressing a key on the real keyboard opens it.
- A phone shows one hand per panel, for progress only.
- Eight thick lines close together must be checked against the stripe limit above.

### The results page

The result is a chart with time across and text down, taken from the railway timetable drawings [published by Marey, who credited Ibry](https://gwern.net/doc/www/sandrarendgen.wordpress.com/194f9945b816bf213f1d3a085b8adb161f06af75.html). At the target speed the line falls 5 for every 12 across, the slope of the keys turned on its side. A flat stretch is a hesitation, a cut is an error left in, a joint is a corrected error. A slanted guide marks five seconds late. The proposed chart was 1080 x 450 px at 1280, with 17.7 px per second and 2.2 px per keystroke. It does not fit its own example, so its scale must change as described below.

### Keyboard and fingers

- Lines 2, 3, 8 and 9 are single. Line 4 forks right (5 T G B) and line 7 forks left (6 Y H N). Line 1 has a stub on its left. Line 0 has three prongs and owns 10 of the 48 keys on the Italian layout.
- Capitals and symbols light two or three lines together.
- There is more than one finger map. The Italian layout in [KTouch](https://raw.githubusercontent.com/KDE/ktouch/master/data/keyboardlayouts/it.xml) gives 6 to the left index, 8 to the right index, 9 to the middle finger and 0 to the ring finger. Keyboards with straight columns set the slope to 0.

### Games, motion, accessibility and performance

- The proposed games used metro names and are replaced by the plan's three.
- The caret moves in 0 ms and the guide fades in over 120 ms. A key that opens grows its line one row in 480 ms. The result is drawn at forty times real speed. With reduced motion each becomes an immediate change of state.
- A table with one row per finger backs the keyboard drawing, and a table of words backs the chart. Focus is a 3 px ring with a 3 px gap. At 320 px wide the drawing shows one hand at a time.
- Each key makes two writes: one transform, and one range extended in the CSS Custom Highlight API. The proposal gives support from Chrome 105, Safari 17.2 and Firefox 149. The feasibility judge adds that colour-only highlights work in Firefox from 140. A test version of the drawing as SVG with 8 lines and 40 letters was 2.4 KB raw.

### Honest risks

- Line numbers and the chart must be learned before they help.
- The line names rest on the classical finger map and are weaker for people taught another one.
- Lines come in from the sides, while arms come from below. Some beginners may not see fingers in them.
- Thickness means speed on the keyboard and slope means speed on the chart, which is two codes for one thing.
- The home page shows 48 keys to someone who may know eight.
- Two users see nearly the same page, apart from thickness and weight.
- The digits under the text may be read as keys to press, or become clutter.

It also has clear strengths. It is the lightest direction and the simplest to build. Because its data sits in geometry, numbers and words, it still works with a failed font, another alphabet or an empty account.

### What the judges asked to change

Letters have the same meaning as above. Status of all entries: Not re-checked.

1. Drop the name, the enamel and the metro words (D). Adopted.
2. Paint the line behind the text and thin the upright of the caret to 2 px (F). 87% of the letter gaps in the sample are narrower than 4 px, the median is 2.7 px, and between r and e it is 1.1 px.
3. Size the home page with one key = min(100vw / 17.8, 100svh / 9.25). The typing guide takes the height left under the text, about 58 px per key at 1280 x 665 (F).
4. Use 43 px per key on phones, not 48 (F). A panel is 7.75 keys wide, so 48 px needs 372 px and does not fit a 360 px phone.
5. Let the slower of the run and the target set one scale for both axes of the chart, so that the target keeps its 5:12 slope. Above about 300 keystrokes, use one row per line of text (F). At 17.7 px per second, 1080 px hold 61.0 s, and the example lasts 63.4 s.
6. Use a page of six lines on which nothing changes until Enter turns it (F). The proposal replaced two lines while the user typed the third, which D also criticised. It broke the rule on movement.
7. Keep the inverted block and the cut line for mistakes, and print the wrong letter at 18 px in the band below (F).
8. Dim typed text with `::highlight()`, colour only, and without `user-select: none`, or Safari ignores it. The fallback is two stacked copies of each line clipped at the caret (F).
9. Build the home page as one SVG for the lines with 48 HTML buttons above it for focus and touch, and use system colours in forced-colours mode (F).
10. Ask about B, Z, X and C as well as 6 when learning the user's finger map, and let a line bend where their map does (F). The single 5:12 angle does not hold for everyone.
11. Fix the OKLCH lightness of each role, so that contrast is guaranteed whatever hue is chosen (F, from Tessitura).
12. Blame the letter pair, not the single letter, and choose sentences dense in that pair (F). The plan does this in every direction.
13. Add a line-by-line mode for screen readers, with a real text field and mistakes reported at the end of the line (F, from Two inks). The plan asks for line-by-line text for screen readers.
14. Redraw a key only when the gain is larger than the noise (F, from Two inks).
15. Say what each new letter is worth in words the user can type (F, from Two inks). The plan does this in every direction.
16. Bring real words earlier (L). With this proposal's letter order a beginner could type 7 to 8% of running Italian words with 8 letters and 14 to 15% with 18. The plan's generated order replaces it.
17. Stop ending every run with a delay (L). With a target 25% above the user's speed, the result says 41 seconds late at 60 keystrokes per minute and 24 at 100. The judge gave no fix. Open.
18. Reduce the codes to learn before the drawing helps (L). A headline that names line numbers tells a new user nothing. The plan lists this as a known limit.
19. Set the dose in minutes, not in five runs (L). The promised twelve minutes were true only near 85 keystrokes per minute. At 192 the five runs take 5.3 minutes. The plan's daily session is about 12 minutes.
20. Keep a separate baseline for people learning not to look (L). Without it, an experienced user's run would end 77 seconds behind target. The plan adopts this in every direction.
21. Add "Where a minute goes" (F, from Tessitura). The plan specifies it for Two inks.
22. Add a weekly unseen text for an honest number and one fixed sentence for comparison over time (F, from Tessitura). The plan measures progress on unseen words in every direction and gives the monthly sentence to Two inks.
23. Leave out variable-width letters and threads (F). Thickness and slope already show speed.

## Weave (Tessitura)

Status: Not re-checked. The judges recomputed the figures quoted here.

### What it was

Italian looms measure their speed in battute per minute, the same unit as typing. The direction had one rule: space is time. The gap between two threads, the width of a letter and the length of a line all showed the milliseconds the fingers took.

- The home page was a cloth. One row was a letter or a pair, one column was a day, 14 px wide, for the last 40 days. Rows were filled with 2 px threads spaced 2 px x (time / target time), with a maximum of 16 px.
- Its default light palette was walnut brown on pale blue: ground `#C7E1EF`, text to type `#2B150B` at 12.7:1, secondary text `#583627` at 7.8:1. The dark theme reversed them, `#CAE4F2` on `#23130B` at 13.6:1.
- It used Inconsolata for practice and rhythm text and Familjen Grotesk for the interface.
- Practice text was set at 30 px on a 60 px pitch, below the plan's 32 px minimum. It had the smallest x-height of the three: 13.7 px, against 17.8 for Two inks and 15.9 for Corrimano.

### Why it does not become a prototype

The main reason is that the cloth cannot show improvements smaller than one pixel. With a 200 ms target, an improvement on the pair gl from 412 to 325 ms moves the threads from 4.1 to 3.3 px apart, before they snap to whole pixels. Between the target speed and twice the target time, the spacing only goes from 2 to 4 px, so a standard display has three visible steps. The three example rows of its own mockup all round to 3 px.

The judges raised other problems:

- Large areas of stripes sat next to text. The spacing of slow letters gave 6.6 to 2.5 cycles per degree, and about 3 is the most uncomfortable frequency for sensitive people (frontiersin.org, fpsyg.2015.01651). At 1280 x 665 the cloth reached 39.7% of the window, above the quarter the plan now allows.
- Forced-colours mode was not addressed. Browsers would remove the patterns that identified the fingers and the marks for mistakes.
- The daily count of slow pairs fixed was mostly chance. With no learning at all, 56 to 68% of the chosen pairs would still look faster than the day before.
- A beginner's home page showed failure. At 5 to 8% errors, 60 to 84% of the cells for a letter typed 40 times a day would carry a red dot for 40 days.
- The rhythm line had a fixed scale of 50 px per second, so it wrapped for most beginners and ran out of width above about 430 keystrokes per minute.
- At three months the cloth would be nearly flat.

### Ideas that moved elsewhere

- "Where a minute goes", the sentence that gets shorter over time, and sentences dense in the pair being trained went to Two inks and to the plan's teaching method.
- Inconsolata's width axis became the way to draw the Two inks alphabet. At 28 px type and 50 px per second its rule was width setting = milliseconds x 0.357, so 280 ms gave 100 and 412 ms gave 147. The distinctiveness judge asked for a scale based on the user's own pace instead of a fixed one.
- The dark theme as the reverse of the light one went to Two inks.
- Choosing exercises by time saved, and blaming the pair rather than the letter, are now part of the plan.
- The guide in words went to Two inks.
- Two stacked copies of a line clipped at the caret, and a fixed lightness per role, were suggested for Lines.

## Prior art and credits

Drawing a letter wider because it was typed slowly is not a new idea. The proposals did not mention this, and the distinctiveness judge found the precedents.

- Biometric Sans, by Jonathan Zong (2018). Fast typing squeezes the letters and hesitation stretches them. He describes it in a [talk](https://jonathanzong.com/blog/2020/05/31/biometric-sans-and-public-display-embodied-writing-in-the-age-of-data).
- TypeTrace, by dividual, in development since 2006. The size of the letters follows the time between inputs. It is described on the [Aichi Triennale page](https://aichitriennale2010-2019.jp/en/artwork/A14.html).

Battuta credits both. The same judge found no precedent for using a person's averages per letter as a whole alphabet that serves as home page and record. That is the result of one search, not proof that none exists.

Status: Not re-checked. The judge read the talk and the exhibition page.

The typefaces considered here are Asap (Omnibus-Type), Inconsolata, Anybody (Tyler Finck), Atkinson Hyperlegible Next and Mono, and Familjen Grotesk. The proposals list all of them under the SIL Open Font License 1.1. The feasibility judge found no reserved font name in any of the licence files, so trimmed versions are allowed.
