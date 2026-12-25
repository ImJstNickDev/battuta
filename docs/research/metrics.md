# Which metrics are signal and which are noise

This page explains which typing measurements tell a learner something true and useful, which ones are mostly chance, and what has to be recorded so that every measurement can be recomputed later. It reviews every metric family of an existing open source tutor, tests the important formulas on real typing, proposes the metrics that were missing, and describes the raw keystroke record. The typing data came from the public Aalto 136M Keystrokes data set, which is free for non-commercial use with attribution. It was used only to reason about the design: no table derived from it ships with the app.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

## What we decided

- Four numbers are in the foreground: typical speed with its range, first-try accuracy, time lost per minute by cause, and minutes of practice. Everything else is in a details page that can be filtered by period, language, keyboard and type of text (M01, M02, L01, L09, M26).
- Time lost per minute by cause drives the advice. The causes are errors, slow letters, word starts, hesitations, digits and punctuation, space, and capitals. The end of a session shows a single piece of advice (L08, L09, L10, M20).
- Personal weak points are looked for in letter pairs, which are reliable after about 20 presses. Ranking the "three weakest keys" by error rate is not used (L02, M17, M18).
- Evenness of rhythm stays in the details page. It is not a headline number (L03, M08).
- Key overlap and hold time are also in the details page, under technique (L05).
- Shift, AltGr, accents, digits, punctuation and symbols are each reported separately (L11).
- When there is too little data, the app says that it is still measuring and does not show an invented number (L14).
- Progress is measured on words never seen before, on different days. Below a 10% difference the app says that there is no measurable change for now (L12, M24).
- No best score is put in evidence. The speed test shows the recent median, not the record (M14, M35).
- The consistency percentage, peak speed, lifetime stars and the certificate are dropped (M08, M07, M11, M34).
- Whether exercises on slow pairs help is measured on each person: half of the pairs have none, in turns of two weeks. [How](#do-the-exercises-on-slow-pairs-help).
- What somebody knew is measured again after gaps of 1, 3, 7 and 21 days, and after a gap that went badly it starts from the first (L13). [How](#what-has-not-been-typed-for-long).
- Levels exist, but they measure practice only. Ability is measured by a separate rank that depends only on official tests (M12).
- Motivation rests on days in a row, with pauses and a long exercise that save a missed day (M27, M28).
- For every key press the raw log stores the key, the time since the previous press and the hold time. All metrics come from the log through one pure, versioned function, `replay()` (R01, R02, R03, R08).
- Raw logs are kept without expiry. Users can download and delete them, and the admin panel never shows them (R01, M25).
- Each session records the precision of its clock. On Firefox for Windows, rhythm, overlap and hold time are not calculated (R05).
- Games write the same raw log as lessons (M32).
- All starting thresholds are provisional and live in one versioned file, `shared/params.json`, used by both the metrics and the learning path (L02, L12, L14).

## Findings

In this page "the tutor" is the repository `khangtu22/touch-typing-tutor`, whose README calls it KeyFlow. It is a different project from `Dinoopdas/keyflow`. A reference such as `js/x.js:10-20` means that file at the commit given in S00. "Aalto" means the sample described in S00. The review did not re-check every number, so status lines name the parts that were left out.

### Sources, sample and what the tutor lacks

#### S00: All findings use one pinned commit of the tutor and one sample of the Aalto data

The tutor was read at commit `daf19e7d670827306934727e15e4c21bdefcd31d` (2026-09-23), version 3.8.1 in its README, with 36 JavaScript modules. It has no licence, so only ideas can be taken from it.

The Aalto sample is the first 8.5 MB of the public archive, read in memory: 935 participants using QWERTY on full-size or laptop keyboards, of whom 562 to 794 were usable after replay checks. The median speed is 48.8 WPM, with about 680 presses each over 15 English sentences.

Two terms are used throughout. A "slip" is one mistake event, however many wrong presses follow it. "Reliability" is the correlation between the odd and even sentences of the same person, extended to full length with the Spearman-Brown formula: 1 is a stable trait and 0 is noise.

Source: https://github.com/khangtu22/touch-typing-tutor/tree/daf19e7d670827306934727e15e4c21bdefcd31d ; https://userinterfaces.aalto.fi/136Mkeystrokes/

Status: Not re-checked. Basis: measured.

#### M36: The tutor has no letter-pair, key-release, hand, row or percentile metric

A search of all 36 modules finds no `keyup` listener, no bigram, digraph or trigram statistic, and no median or percentile. Hand and row values do not exist. Individual key presses are kept only for errors. `js/hand-model.js` only draws hands in 3D, and the renderer for a WPM sparkline has no caller.

Source: search over `js/*.js` at the pinned commit for keyup, bigram, digraph, trigram, rollover, dwell, median and percentile, where only text strings matched; `js/analytics.js:215-314`; `js/hand-model.js`.

Status: Confirmed. Basis: read in a source. The reviewer repeated the search on all 36 files.

### Speed and progress

#### M01: Net speed should count the final correct text and only the time spent typing

The tutor computes correct key presses / 5 / active minutes, rounded, clamped to 0-220, and 0 below 0.02 minutes. It counts correct presses, not final text, so a letter retyped after Backspace counts twice. The measured inflation is +1.3% at the median, +4.1% at p90 and +18% at most. Its clock also includes a 50 ms finish delay, 350 ms round changes and idle time (M13).

The corrected formula is: characters of the final correct text / 5 / minutes from first to last keydown, minus pauses, loss of focus and gaps over 5 s. Characters per minute is offered as a second unit (WPM x 5). Speed tells learners where they are, not what to do.

Source: `js/typing-engine.js:740-747, 641-663`; inflation measured on 794 Aalto typists; https://raw.githubusercontent.com/khangtu22/touch-typing-tutor/HEAD/js/typing-engine.js

Status: Confirmed. Basis: read in a source. The formula was confirmed; the inflation figures were not re-measured.

#### M02: Raw speed is sound but belongs in the details

Raw speed is all character presses / 5 / minutes, not clamped, with Backspace not counted. The gap between raw and net speed repeats what accuracy already says, so it adds no advice. A series per second or per word is worth keeping for the session chart.

Source: `js/typing-engine.js:724, 768-788`.

Status: Not re-checked. Basis: read in a source.

#### M07: The session chart should show speed at each moment, and peak speed should go

The tutor takes one sample about every second, from 1.2 s on, but the plotted value is the running average since the start. Its "peak WPM" is the maximum of that average. A running average varies most in the first seconds, so the peak mostly describes the start of the run. The proposed curve is speed per word, or over a 3-5 s window, with slips marked.

Source: `js/typing-engine.js:755-788`; `js/lesson-chart.js:44`.

Status: Not re-checked. Basis: read in a source.

#### M23: Daily charts must weight sessions by time and separate types of text

The tutor's value for a day is the unweighted mean of its sessions, so a 15 s burst weighs as much as 10 minutes, and all text types are mixed. An accuracy of 0 is shown as 100. The "7 day" filter spans 8 calendar days, so it can report 8 active days out of 7 (114%). A chart titled accuracy and rhythm stability contains no rhythm. The proposal is to weight by time, draw one line per comparable type of text, and show the uncertainty band.

Source: `js/advanced-analytics.js:140-153, 163-278 (174), 732-768, 1273`.

Status: Not re-checked. Basis: read in a source.

#### M24: Most speed trends shown to a casual learner would be chance

The tutor's trend is the change between two rounded averages over mixed text types. From the noise measured in L12, and with 80% power, the typing needed in each of the two compared periods is:

| Change in speed | Minutes per period |
|---|---|
| 10% | 6 |
| 5% | about 25 |
| 2% | 156 |

Minutes and active days are worth keeping. The trend should be a robust slope that stays silent until there is enough evidence. The tutor also always divides active days by 90 for its "all time" view. The plan uses the 10% line: smaller differences are reported as no measurable change.

Source: `js/advanced-analytics.js:1127-1193 (1155)`; arithmetic on the block noise in the Aalto sample.

Status: Not re-checked. Basis: measured. The reviewer recomputed only the arithmetic and found it right.

#### M26: Lifetime averages hide progress; lifetime totals are honest

The tutor's average is unweighted over at most 1000 sessions of every kind. Its best speed and best accuracy are separate maxima that may come from different runs. A lifetime average hides progress by construction. Total practice time and total presses are worth keeping.

Source: `js/state.js:458, 492-546`.

Status: Not re-checked. Basis: read in a source.

#### M35: Results should be compared with the typical recent session, not with the best one

The tutor shows the difference from the best earlier speed and the best earlier accuracy, and shows missing consistency as 100. Against a maximum, most normal sessions look like a loss. The proposed reference is the typical value of the last 5-10 comparable sessions, with one next step.

Source: `js/ui.js:4349-4646 (4407-4408, 4434)`.

Status: Not re-checked. Basis: read in a source.

#### M14: A speed test is useful, but a personal best is biased upwards

The tutor offers 15, 30, 60 and 120 s and 25, 50 and 100 words, and records the highest speed per preset and vocabulary, with no minimum accuracy. Its timer is polled every 250 ms and later presses still count while time is clamped, which adds up to 1.7% at 15 s. The vocabulary is never saved with the session, so the comparison per vocabulary cannot work.

With 8.5% noise between runs (L12), the best of 20 runs lies about 16% above the true level with no progress at all. The proposal is to show the median of the last 5-10 tests and to accept a best only at 95% accuracy or more. The plan shows the recent median.

Source: `js/speed-test.js:10-18`; `js/state.js:398-415, 630-661`; `js/typing-engine.js:817-842`; `js/ui.js:4190, 4400`.

Status: Not re-checked. Basis: read in a source. The reviewer recomputed only the 16% bias and found it right.

#### M15: The separate passage sprint record should merge into the speed test

The tutor's record key is the actual duration, so a run that finishes the text early is saved under a value such as 14.2s and never shown. The pool holds 5 sentences of 85, 98, 104, 104 and 107 characters, 498 in all. The text therefore ends before the clock above 68, 73, 78 and 50 WPM for 15, 30, 60 and 120 s.

Source: `js/state.js:676-708`; `js/ui.js:4140-4148, 3215`; `js/speed-test.js:113-154`, with lengths counted.

Status: Not re-checked. Basis: measured.

#### M30: A placement test helps on day one, but a single run against fixed tiers is noisy

The tutor compares one run with fixed tiers: 25 WPM and 90%, 35 and 93%, 50 and 95%, 70 and 97%. The research proposed 2-3 adaptive minutes that also seed the pair timings, with a way for complete beginners to skip the test.

The plan uses a different procedure. The learner first types one line in their own way. Those above 20 WPM type a second line with their hands covered, and the difference shows whether they look at the keys.

Source: `js/mastery.js:99-143`.

Status: Not re-checked. Basis: read in a source.

#### L12: Learning curves are needed per skill, and plateaus can only be called after hours of practice

The speed of one person varies with a standard deviation of 8.5% between blocks of 33 s (10.8% pooled) and 19.5% between single sentences. Individual learning curves follow an exponential better than a power law in the unaveraged data sets studied: 40 data sets, 7,910 series and 475 people. In a study of 25,280 people on cognitive tasks the curves were piecewise, with a short drop when the strategy changes.

The proposal is change-point detection, without lowering the level at the first dip. Plateau calls should be expected after hours of practice, not after days of single runs.

Source: 627 Aalto typists; https://doi.org/10.3758/BF03212979 ; doi 10.3758/s13423-015-0811-x ; doi 10.1111/cogs.12412. Only the abstracts of the studies were read in the first research.

Status: Confirmed. Basis: read in a source, with noise measured. The review confirmed the data on learning curves; it did not re-run the plateau sizing.

#### L15: Speed adjusted for text difficulty is not worth building for ordinary prose

Correcting speed for the letter pairs in the text barely reduces noise: from 8.5% to 8.4% for 33 s blocks, and from 19.5% to 18.9% for single sentences. Text difficulty is not what makes runs differ. It is enough never to put drills, prose and code in the same trend.

Source: 627 Aalto typists, with the model fitted on the other half of the typists.

Status: Not re-checked. Basis: measured.

### Accuracy and errors

#### M03: Accuracy by position counts 2.88 errors for each real slip and penalises fast typists more

The tutor computes correct presses / all presses as an integer, comparing by position. In Backspace mode one missed or extra letter marks every following letter as wrong. In the default blocking mode every press already in flight is one more error on the same key: 0.43 presses within 300 ms of a slip below 40 WPM, and 0.79 above 80 WPM. Held keys count too, because the lesson engine does not check `event.repeat`.

| | Tutor's formula | Based on slips |
|---|---|---|
| Median accuracy | 94.5% | 97.6% |
| p10 | 82.9% | 95.4% |
| Correlation between halves | .36 | .52 |

The replacement is L01.

Source: `js/typing-engine.js:278-293, 375, 387-447, 749-753`; `event.repeat` is checked only in `js/arcade-challenges.js:147` and `js/typing-quest.js:171`; 636 Aalto typists, 9,147 validated sentences.

Status: Not re-checked. Basis: measured. The reviewer found the formula to be as described, but did not re-measure the ratio or the correlations.

#### L01: First-try accuracy should count slips and show uncorrected errors separately

The definition is 1 - slips / characters, where a slip runs from the first wrong press to the next correct state. It is stable against typing mode and speed, with a median of 97.6% and p10 of 95.4%. Published research separates errors that were fixed from errors left in the text, because either one alone misleads. Many slips suggest slowing down. Many uncorrected errors suggest looking at the text again.

Source: 636 Aalto typists; Soukoreff and MacKenzie 2003, https://www.yorku.ca/mack/chi03.html

Status: Not re-checked. Basis: measured.

#### M04: Press and error counts are useful as evidence behind a number, not as headlines

The tutor shows plain counters live and on the results page. Its error count inherits the inflation of M03. Backspace is never counted or timed, so the cost of correcting is invisible. Counts are best used to state what a number rests on, for example "based on 1,240 presses".

Source: `js/typing-engine.js:318-327, 373, 718-720`; `js/ui.js:3655-3663`.

Status: Not re-checked. Basis: read in a source.

#### M06: An error timeline on the session chart is worth keeping and aggregating

The tutor stores a list of time, expected character, typed character and round for each session. It draws the list per second, with a tooltip of up to 4 pairs. This is the only keystroke-level data in that app. It is never summed into confusion pairs, and one slip appears as several errors. The timeline shows where and what went wrong, so the idea is worth keeping, with the aggregation described in L07.

Source: `js/typing-engine.js:378-385`; `js/lesson-chart.js:11-49, 121`.

Status: Not re-checked. Basis: read in a source.

#### M10: The list of missed words is useful, but must handle accents and be recomputable

The tutor keeps a set of words that contained an error, cleaned with a pattern that accepts only ASCII: "città" becomes "citt" and "è" vanishes. The list is not stored, so it is lost after the results page. Repeating those words at once is useful, but it does not generalise. The fix is Unicode word segmentation, recomputation from the raw log, and passing the letter pairs inside those words to the engine that chooses exercises.

Source: `js/typing-engine.js:267-276`; `js/ui.js:4173-4191`.

Status: Not re-checked. Basis: read in a source.

#### L06: Errors should be pooled by type, because types gather evidence faster than keys

Shares measured over 8,681 slips:

| Type of slip | Share |
|---|---|
| Wrong letter | 39.5% |
| Missed letter | 22.8% |
| Capital or Shift | 10.6% |
| Extra letter | 9.2% |
| Swapped letters | 8.3% |
| Extra text at the end | 4.7% |
| Other | 4.9% |

Each type suggests a different exercise, which is an inference of the research: key position, slowing down, Shift timing, light release, order of the hands. The classification needs an alignment of typed and target text, not a comparison by position.

Source: 636 Aalto typists, 9,147 validated sentences.

Status: Not re-checked. Basis: measured.

#### L07: Confusion pairs should record the expected key, the pressed key and their relation

The proposed relations are: neighbour on the same finger, neighbour on another finger, mirror key on the other hand, and wrong layer. The tutor stores the raw pairs per session and never sums them. A pair should be shown only after it has happened several times in the recent window, and otherwise be folded into the type of error. The threshold was not measured.

Source: `js/typing-engine.js:378-385`, where the data is present and has no use beyond the chart tooltip.

Status: Not re-checked. Basis: reasoned.

#### L08: One corrected slip costs about as much time as typing 7 letters

The first research measured a median net cost of 969 ms (p10 666, p90 1691), equal to 6.9 of the person's own normal letters (5.1-10.3). Detection is fast: a median of 567 ms before the first Backspace, with 1.7 extra keys on average. The large published study reports 1.17 key presses per character.

The reviewer found a median of 6.5 letters and a mean of 8.2 over 9,803 slips. The recommendation is to use the mean, rounded to 8, inside formulas, and "about 7 letters" in messages. The plan describes the cost as 6-8 letters. Presses per character and detection delay belong in the details.

Source: 484 Aalto typists with 5 or more corrected slips; https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf ; the reviewer's own resample.

Status: Confirmed. Basis: measured.

### Finding personal weak points

#### M17: Ranking weak keys by error rate is close to chance at normal amounts of practice

The tutor flags a key with at least 8 presses and an error rate above 6% or accuracy below 94%, using lifetime sums and excluding Space. A key typed at 97% has a 21.6% chance of being flagged at 8 presses.

Lists from two halves of one person's typing (about 340 presses each) overlap by .133, against .120 for random lists of the same size. For the same key across halves, error rate correlates at r = .05 and latency at r = .44. A reliability of .8 needs about 345 presses per key. Lifetime sums also never forget: after 500 presses at 80%, a key needs 1,400 more at 99% to leave the list.

In the reviewer's sample the three worst keys fell from 14.9% to 5.1% errors in the other half of the data, with no training, against 4.3% for anyone. L02 and L06 replace this metric.

Source: `js/analytics.js:15-40`; 575-627 Aalto typists, 60 permutations per typist; the reviewer's own resample of 795 typists.

Status: Confirmed. Basis: measured.

#### M18: The tutor's second weak-key rule marks almost every letter, and its drills are not real words

The rule covers a-z only, needs at least 5 presses, and calls a key weak when accuracy is below 94 or there are 2 lifetime errors, so in time almost every letter is weak. The top 3 feed the drill, with p, q and b as fallback. The 5 slowest keys are computed and, according to the first research, never used, so speed influences nothing.

The drill words are random consonant-vowel strings, although the file header promises digraphs. Only ASCII 32-126 is accepted, so accented letters can never be drilled. The replacement is one engine that picks real text rich in the weak pairs. The plan uses real, complete sentences.

Source: `js/weakness-engine.js:19-68, 77-103`; `js/curriculum.js:830, 850`.

Status: Confirmed. Basis: read in a source. The reviewer did not trace whether the slow keys are really unused.

#### M05: A stored sum of key times can never give a median or a spread

For each expected character, lower-cased, the tutor stores attempts, errors and the sum of min(1500 ms, time since the previous press), and shows the mean. There are no dates. The sum includes wrong presses, word starts, time after errors, pauses, round changes (the time of the last press is not reset on resume or on a new round) and a fixed 200 ms for the first key. Lower-casing hides the cost of Shift.

The result is 1.18 times the median of clean presses for the median typist, and 1.50 times at p90. The fix is the median of correct in-word presses given the previous key (L02), weighted towards recent data.

Source: `js/typing-engine.js:364-373, 147-164, 869-883`; `js/state.js:428-436`; 627 Aalto typists; `js/weakness-engine.js:32`.

Status: Confirmed. Basis: measured. The reviewer confirmed that only a sum and a count are kept; the 1.18 and 1.50 factors were not re-measured.

#### L02: Letter-pair timing is the right base for finding personal weaknesses

For people the model has not seen, the pair explains 22.1% of the variance in press time, the key alone 11.9% and the previous key alone 8.6%. After removing the pattern common to everybody, a person's own deviation has a standard deviation of 19% per pair and 12% per key.

| Presses needed | Reliability .5 | Reliability .8 |
|---|---|---|
| Timing per letter pair | 5 | 20 |
| Timing per key | 15 | 60 |
| Error rate per key | about 86 | about 345 |

Estimates are shrunk towards the expected value with weight n/(n+5) for pairs and n/(n+15) for keys. The research on the learning method proposed 8 and 24 instead. Both measured about 5 for pairs on the same data, so the reviewer calls 8 caution, not evidence. That research also accepted 8 observations with a probability above .8 before naming a slow pair, where this one asks for 20. The plan states about 20 presses.

Trigrams were not measured; the raw log keeps them possible.

Source: 562-627 Aalto typists, with the population pattern fitted on the other half of the typists.

Status: Not re-checked. Basis: measured. The reviewer notes that the other research topic reaches the same 5 observations per pair, but from the same data set, so it shares its limits.

#### L04: The cost of finger patterns belongs in the expected time of a pair, not in a score

Compared with alternating hands:

| Pattern | Extra time | Reliability |
|---|---|---|
| Same finger | +53% (p10 9, p90 81) | .82 |
| Same hand, another finger | +14% | .85 |
| Double letter | +23% | .91 |

The same-finger and double-letter gaps grow with speed (rank correlation .55 and .72), so a bigger gap is not a defect. The proposal is to use the pattern as the expected time of a pair and to flag only what exceeds it. This needs a finger map for each layout. The ratios above come from the Aalto sample, so they must not ship as a table; rules such as same finger, alternation and distance, or the project's own data, take their place.

Source: 237-348 Aalto typists with enough pairs; https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf

Status: Not re-checked. Basis: measured.

#### L14: The app should say it is still measuring until there are enough presses

Share of typing whose letter pair already has at least 5 or at least 20 presses, at 40 WPM:

| Practice | Italian, 5+ | Italian, 20+ | English, 5+ | English, 20+ |
|---|---|---|---|---|
| 5 min | 53% | 0% | 39% | 3% |
| 15 min | 85% | 32% | 77% | 27% |
| 30 min | 94% | 68% | 90% | 58% |
| 60 min | 97% | 85% | 96% | 77% |
| 120 min | 98% | 94% | 98% | 90% |

The first session should therefore follow the curriculum and make no personal claims. After about an hour the engine has enough data for most of what the user types. In Italian 94 pairs cover 80% of typing and 167 cover 95%; in English 115 and 212.

Source: computed from the 2018 lists it_50k and en_50k of https://github.com/hermitdave/FrequencyWords with the thresholds of L02. That list is not used in the app because of its licence, so the figures have to be recomputed on the shipped word lists.

Status: Not re-checked. Basis: measured.

#### L16: Skill statistics should be keyed by layout and physical keys, not by language

The movement from KeyT to KeyH is the same in Italian and English on one layout, so the evidence should be shared when the learner changes the language of the text. Language only decides which pairs are frequent, and therefore worth training. A change of layout starts new statistics for the keys that moved. This was not tested: no data set with the same people in two languages was available.

Source: design reasoning from L02 and from the requirement that interface language, typed language and layout are independent.

Status: Not re-checked. Basis: reasoned.

#### L11: Capitals, digits, symbols and accents need their own material

Ordinary sentences cannot measure them: reliability is .04 for capitals and .51 for digits and punctuation. In Italian subtitles accented letters are 0.60% of letters (è 0.25%, à and ì 0.10%, ò, é and ù 0.05%). At 40 WPM that is about one è every 2.5 minutes, so 60 presses take about 2.5 hours. Subtitles may undercount accents. On the Italian layout `[ ] { } @ #` also need AltGr. The proposal is targeted drills for each layer: Shift, AltGr, accents and digits.

Source: 562 Aalto typists; https://github.com/hermitdave/FrequencyWords (content/2018/it/it_50k.txt); the xkeyboard-config symbols file for Italian.

Status: Not re-checked. Basis: measured. The reviewer recounted only the share of accents and found 0.68% in the 5,000 most frequent subtitle words, against 0.60% here.

#### M19: Statistics per finger are worth keeping if they follow the real layout and admit their limits

The tutor groups key statistics by a fixed US QWERTY map, whatever layout is active. Unknown characters go to the right index finger, and fewer than 5 presses show as 100%. The weakest finger is the lowest below 94% with at least 10 presses, so a finger at 96% is flagged 33.5% of the time at 10 presses. There is no ISO key and no Italian layout.

A browser cannot see which finger was used. The fix is to map by physical key code for each layout, to label the value "keys assigned to this finger", and to add speed. The metric points to a concrete exercise, so it is worth keeping.

Source: `js/analytics.js:45-86`; `js/finger-mapping.js:98-167, 189`; `js/layouts.js:58-63`.

Status: Not re-checked. Basis: read in a source. The reviewer recomputed only the 33.5% and found it right.

#### M21: A keyboard heatmap should show time lost and leave keys with little data grey

The tutor colours keys by lifetime accuracy at 97, 90 and 80%, starting from 1 press, and doubles letter counts in the tooltip. Below roughly 60 presses the colour is mostly chance (M17, L02). The fix is colour for time lost, grey for not enough data, a recent window, and the user's real layout.

Source: `js/keyboard-renderer.js:171-178, 281-340`.

Status: Not re-checked. Basis: read in a source.

#### M22: A separate problem-key table and finger bars add nothing to the heatmap

The tutor's table shows accuracy and mean milliseconds with no reference value, so a learner cannot tell whether 240 ms is good. The finger bars repeat M19 with bands at 80, 90 and 97. The research proposed merging both into the heatmap. The plan keeps finger, hand and row as values in the details page, next to the keyboard map.

Source: `js/advanced-analytics.js:780-831, 838-875`.

Status: Not re-checked. Basis: read in a source.

### Time lost and advice

#### L09: Time lost per minute by cause should drive what to do next

The measure is seconds per minute beyond the person's own median in-word interval.

| Cause | Median seconds per minute (p10-p90) | Reliability |
|---|---|---|
| Slips and corrections | 7.2 (3.1-13.1) | .57 |
| Slower letters inside words | 4.3 (3.1-5.6) | .74 |
| First letter of words | 3.7 (1.9-8.0) | .85 |
| Hesitations over 2.5 times the median | 2.9 (1.2-5.8) | .67 |
| Digits and punctuation | 1.8 (0.8-3.3) | .51 |
| Space | 1.2 | .68 |
| Capitals | 0.8 | .04 |

Slips are the largest item for 65% of typists, slower letters for 18% and word starts for 13%. The largest item is the same in both halves of the data for only 58% of typists, so a recommendation should be held for several sessions.

Not all of this time can be recovered: half of all presses exceed the median by definition. The calculation must resynchronise after an uncorrected slip, or slips look like 10.9 seconds instead of 7.2.

Source: 562 Aalto typists.

Status: Not re-checked. Basis: measured. The reviewer notes that the recommender depends on these figures.

#### L10: The pause before the first letter of a word is a stable personal trait

First letters take 1.31 times as long as letters inside a word (2.17 at p90), with a reliability of .85. The pause probably reflects how far ahead the learner reads, which is an inference. It leads to a specific exercise: keeping the eyes one word ahead.

Source: 562-627 Aalto typists.

Status: Not re-checked. Basis: measured.

#### M20: Advice should come from one function, not from three that can contradict each other

The tutor has an adaptive focus, smart recommendations and a focus coach, with different thresholds (85, 90 and 94%). One label says "recent errors" while the data is lifetime. This is the only part of the tutor that tells the learner what to do, so the intention is right. The replacement is one function that ranks causes by time lost and strength of evidence (L09, L14).

Source: `js/analytics.js:93-210`; `js/ui.js:1075-1128`.

Status: Not re-checked. Basis: read in a source. The reviewer did not open these lines.

### Rhythm and technique

#### M08: The tutor's consistency percentage is noise presented as skill

The formula is 100 x (1 - SD/mean) over the samples of the running average, and it returns 100 with fewer than 3 samples. A comment calls it the Monkeytype standard, but Monkeytype applies a different curve to per-second bursts and scores the running average and key spacing separately.

On 794 typists its reliability is .35, its rank correlation with real rhythm spread is only -.18, and 34% of typists get 90% or more. It also rises with test length: 87% at 15 s and 90% at 120 s. The first version proposed replacing it with p90/p50 of in-word intervals; L03 explains why that is not a good headline number either.

Source: `js/speed-test.js:50-68`; `js/typing-engine.js:704`; https://github.com/monkeytypegame/monkeytype/blob/master/packages/event-log/src/stats.ts (lines 987-1031 on 2026-12-24).

Status: Confirmed. Basis: measured. The formula was confirmed; the reliability of .35 was not re-measured.

#### L03: Evenness as p90/p50 either repeats speed or is noisy, so it belongs in the details

The ratio p90/p50 of key intervals gives different results depending on which intervals are included:

| | All intervals, first research | All intervals, reviewer | Inside words only, reviewer |
|---|---|---|---|
| Typical value | 2.22 (p10 1.79, p90 3.10) | 2.09 | 1.83 |
| Reliability | .90 | .86 | .66 |
| Rank correlation with WPM | -.78 | -.78 | -.56 |

"All intervals" includes word starts and spaces. That version is mostly a second reading of speed. The version inside words is noisy, and above 55 WPM it stops moving: its correlation with speed is -.09 and its value is 1.73, 1.73 and 1.70 by speed band. The reviewer suggests key overlap (L05) as the better detail view.

Two notes from the first research still help an implementation. The coefficient of variation is weaker (.71) because pauses dominate it, while the log-IQR also reaches .90. The mean interval is 28% above the median, so the median should be used. The proposed wording for learners was "your slow presses take 2.2 times your normal one"; that value belongs to the version with all intervals.

The first version claimed that p90/p50 was a reliable evenness measure (.90) and placed it among the headline numbers.

Source: 794 Aalto typists in the first research; the reviewer's own resample of 746 typists.

Status: Corrected. Basis: measured.

#### L05: Key overlap follows speed and can be shown as technique; hold time must never be a score

Overlap is the share of presses made before the previous key is released. Its median is 22% (p10 2.7, p90 49) and its reliability .98. Its rank correlation with speed is .66 in the first research and .71 in the reviewer's 1,042 typists; the published study of 168,960 people reports .73.

Hold time is just as stable (.98) but says almost nothing about speed: -.06 in the first research, -.14 to -.17 in the review. The proposal is to show overlap only as technique feedback above about 40 WPM. This is correlation: no evidence was found that training overlap raises speed. Both measures need `keyup`, which cannot be recovered later.

Source: 794 Aalto typists; Dhakal et al. 2018, doi 10.1145/3173574.3174220; https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf; the reviewer's own resample.

Status: Confirmed. Basis: measured.

### Mastery, review and motivation

#### M11: Lifetime stars turn one lucky run into permanent mastery

In the tutor 2 stars mean accuracy at target, and 3 also speed at target. Four need accuracy of at least max(96, target + 2), speed at target and errors of at most max(1, 1% of presses). Five need accuracy of at least 99, speed of at least 1.15 times the target and no errors. The best run counts for ever and never decays. The 1% rule makes the 96% rule irrelevant above about 100 presses.

A learner with a true error rate of 2% on 150 keys gets 4 stars in 19.6% of tries, and in 66% of cases within 5 tries. There is also a bug: drills, missed-word runs and speed tests set `targetWpm` while the engine reads `wpmTarget`, so they are judged against 15 WPM. The proposal is mastery when the target is met on two different days, and then again after a gap (L13).

Source: `js/mastery.js:14-61`; `js/typing-engine.js:682-691`; `js/weakness-engine.js:145,189`; `js/speed-test.js:101`; `js/ui.js:3022`.

Status: Confirmed. Basis: read in a source.

#### M31: A review queue must bring mastered skills back

The tutor's queue contains only lessons not yet mastered, oldest attempt first, while its star text promises a weekly review. Retention is therefore neither measured nor protected. The replacement is spaced review for each skill (L13).

Source: `js/mastery.js:46, 77-97`.

Status: Confirmed. Basis: read in a source.

#### L13: Each skill should be measured again after a gap

In a study of postal typing, speed fell about 30% without practice when tested after 1-9 months, with little further loss after month 3. A skill counts as mastered only if it holds after growing gaps, and a failed check makes it due again. The right gaps for typing are not established in the sources read. The proposed start is 1, 3, 7 and 21 days, to be adjusted from the project's own logs. The gap comes from session start times, so nothing extra is stored.

Source: Baddeley and Longman 1978, section 3.5, https://gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf (scanned text read by OCR).

Status: Confirmed. Basis: read in a source. The loss figure is in the paper, for postal codes on typewriters. The 1, 3, 7 and 21 day gaps are only a proposal.

#### M12: Experience points, levels and ranks are motivation, never evidence of skill

In the tutor, points are a lesson reward (30 by default) plus bonuses for accuracy of 95 and 99, target speed, stars and combo. Level n needs floor(120 x (n-1)^1.45), with 30 levels. Rank depends on speed alone. The roadmap percentage is mastered lessons / all lessons. Repeating easy lessons raises the points.

The research advised dropping points, level and rank, and keeping the roadmap percentage once mastery is real (M11). The plan decided otherwise, while keeping the distinction. The level states how much someone has practised and gives no reward for speed. A separate grade states ability and comes only from official tests.

Source: `js/typing-engine.js:693-702`; `js/state.js:65-98`; `js/certificate-generator.js:7`; `js/ui.js:1304,1445`.

Status: Not re-checked. Basis: read in a source.

#### M27: Streaks and daily challenges support a habit and say nothing about skill

The tutor counts consecutive local calendar days with any session, and a short arcade game is enough. The arithmetic is correct and the meaning is weak. The proposal is to count a day from a few focused minutes and to forgive a missed day. The plan uses a weekly rhythm instead of a daily streak.

Source: `js/state.js:551-573`; `js/streak-challenge.js:24-67`; `js/ui.js:1130-1165`.

Status: Not re-checked. Basis: read in a source.

#### M28: A goal for minutes is sound; a goal for speed rewards one rushed run

The tutor has rings for minutes today, best speed today against a goal, and distinct lessons this week, capped at 100%. The week starts on Sunday, hard-coded. The proposal is to replace the speed ring with skills reviewed today and to take the start of the week from the locale.

Source: `js/goals-wellness.js:67-72, 127-199`.

Status: Not re-checked. Basis: read in a source.

#### M29: Break reminders are worth keeping, with no metric attached

The tutor's timer uses active minutes. Its "breaks taken" value is never written, so the related achievement cannot be earned. Short sessions have support: in the 1978 study, trainees with one session of 1 hour a day learned most per hour, and two sessions of 2 hours was the worst schedule. The plan proposes a break after half an hour of continuous practice.

Source: `js/goals-wellness.js:220-283`; https://gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf

Status: Not re-checked. Basis: read in a source.

#### M09: The longest run of correct presses should be dropped

One unlucky slip and the length of the text decide the value. Its reliability is .59 (.42 between halves). It does not say what to practise. The tutor gives 10 points when it reaches 50.

Source: `js/typing-engine.js:393-394, 701`; 794 Aalto typists.

Status: Not re-checked. Basis: measured.

#### M16: Racing a ghost of the best run is not a metric

The tutor's ghost moves at constant speed, because the recorded pace is unused, and its clock ignores pauses. There are also four bots at 30, 50, 80 and 110 WPM. This is motivation only. With a raw log, a true replay of an earlier run costs nothing extra.

Source: `js/ghost-racer.js:7-10, 46-95`.

Status: Not re-checked. Basis: read in a source.

#### M32: Arcade scores are not skill metrics, but games must write the raw log

In the tutor one game reports gross speed and the others net speed, so they cannot be compared. No data per key is kept from games. Scores, hearts, word combos and game speed say nothing reliable about skill. Any game must write the same raw log as the lessons.

Source: `js/arcade-games.js:1119`; `js/typing-quest.js:220-226`; `js/arcade-challenge-model.js:155-161`; `js/state.js:576-628`.

Status: Not re-checked. Basis: read in a source.

#### M33: Statistics per quote are collecting, not learning

The tutor keeps the best speed and accuracy per quote, the share of quotes practised and the mean of the best accuracies. All of it can be derived from the raw log if it is ever wanted.

Source: `js/state.js:765-825`; `js/ui.js:2340-2355`.

Status: Not re-checked. Basis: read in a source.

#### M34: The tutor's certificate invents numbers and should not be copied

The "verified" certificate defaults to 65 WPM and never shows less than 30. Accuracy defaults to 98 and never shows less than 90, and presses default to 15,000. Two achievements are unreachable, and one named after goals checks a 3-day streak. False evidence destroys trust in every other number. In the plan, achievements rest only on measured progress.

Source: `js/ui.js:3436-3442, 6116`; `js/certificate-generator.js:7-30`; `js/achievements.js`.

Status: Not re-checked. Basis: read in a source.

### Timekeeping, raw log and storage

#### M13: Idle time must end at the last key press, on a clock that cannot jump

The tutor's active time is now - first press - pauses, clamped to the time limit. Idle is detected after 30 s, but the pause starts at detection, so those 30 s stay in active time and a 2-minute lesson loses 20% of its WPM. Pointer movement counts as activity. The clock is `Date.now()`, which can jump. The fix is `event.timeStamp`, with the pause dated back to the last key press.

Source: `js/typing-engine.js:352, 790-800, 852-867`; `js/afk-detector.js`; `js/ui.js:4231-4243`.

Status: Not re-checked. Basis: read in a source.

#### R01: A header plus three numbers per keydown is enough to replay every metric

The header is written once and holds:

- schema version, a UUIDv7, start time in epoch milliseconds and UTC offset;
- device id (ISO, ANSI or JIS, operating system, timer resolution);
- layout id and version, and typed language;
- the text, as a hash into an immutable table, or inline for generated drills;
- mode: stop on error or free, Backspace allowed, on-screen keyboard and finger hints visible, time limit;
- skill ids, end reason and keydown count.

Three columns hold one value per keydown, including Shift, AltGr and Backspace and excluding auto-repeat:

- `code`: index of the physical key, written as 0 when it is the key the text asks for;
- `dt`: milliseconds since the previous keydown;
- `hold`: milliseconds to keyup, or 0 if it was lost.

Two sparse lists complete the record. The first is the produced character, stored only when layout, code and modifiers do not give it (dead keys, wrong system layout, IME). The second is marks: pause, resume, blur, hint, held key. Cursor position, expected letter and correctness are derived by one versioned pure function and are not stored.

Source: encoding tested on 263 real sessions (R02); the header fields are a design proposal.

Status: Not re-checked. Basis: measured for the encoding, reasoned for the header. The reviewer tested only the size.

#### R02: The record takes 2.5-3.2 bytes per keydown with deflate, against 11-14 for verbose JSON

Measured on 263 real sessions with a median of 622 keydowns:

| Encoding | Bytes per keydown |
|---|---|
| This record at 1 ms, uncompressed | 3.95 |
| This record, deflate level 6 | 2.52 |
| Same, session of 232 keydowns | 2.68 |
| Same, session of 46 keydowns | 3.18 |
| Brotli 11 | 2.17 |
| zstd 19 | 2.52 |
| Steps of 4 ms | 1.79 |
| Without hold time | 1.52 |
| Key code stored literally | 3.07 |
| Interleaved instead of columns | 3.13 |
| JSON down and up events, uncompressed | 97 |
| JSON down and up events, deflate | 11.06 |

Predicting the key from the text saves 18%. A lognormal model puts the floor for the two time columns at 1.98 bytes, so no other codec would do much better.

On 350 other sessions the reviewer measured 2.71 bytes with deflate-raw, 1.70 without hold time and 10.06 as JSON events. An alternative format with 4 bytes per down or up event took 3.46 bytes on the same sessions with the same information.

Source: own measurement with Node v24.20.0 zlib (deflateRaw 6, brotli 11, zstd 19) on Aalto sessions; the reviewer's own encoding in memory.

Status: Confirmed. Basis: measured.

#### R03: A user who types 15 minutes a day at 40 WPM produces about 3.1-3.4 MB a year

The figures assume 13% extra keydowns for Shift and corrections:

| Session | Keydowns | Size |
|---|---|---|
| 1 min at 40 WPM | 226 | 0.6 KB |
| 3 min at 40 WPM | 678 | 1.7 KB |
| 5 min at 40 WPM | 1,130 | 2.8 KB |
| 10 min at 80 WPM | 4,520 | 11.1 KB |

One year at 15 minutes a day is 3.1 MB at 40 WPM and 6.2 MB at 80 WPM. The reviewer's 2.71 bytes per keydown gives 3.4 MB at 40 WPM. Verbose JSON would take 13.7 MB compressed and 120 MB plain. The header adds an estimated 100-200 bytes per session. Fifty users for a year need about 160 MB, on the first estimate.

Source: arithmetic from R02.

Status: Confirmed. Basis: measured (arithmetic on R02).

#### R04: Browsers can compress the log themselves with deflate-raw

`CompressionStream` supports deflate-raw in Chrome and Edge 103, Firefox 113 and Safari 16.4. All the minimum browsers of the plan (Chrome 123, Firefox 128, Safari 18) are newer. Brotli is available only in Firefox 147 and Safari 18.4, and zstd only in Firefox 138, so neither works in Chromium. No library has to ship. Logs should be buffered in IndexedDB, because localStorage is limited to 5 MiB per origin.

Source: https://bcd.developer.mozilla.org/bcd/api/v0/current/api.CompressionStream.json ; https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria

Status: Confirmed. Basis: read in a source.

#### R05: Times come from event.timeStamp, but the real clock step depends on the browser and must be recorded

| Browser | Step of the time value |
|---|---|
| Chrome | 0.1 ms |
| Safari | 1 ms |
| Firefox, except on Windows | 1 ms |
| Firefox on Windows | 15.625 ms for key events |
| Firefox with resistFingerprinting | 16.67 ms |

Times are stored in steps of 1 ms. Each session stores the type of clock. With the two coarse clocks, evenness, overlap and hold time would be wrong and must be switched off.

Auto-repeat must be excluded with a set of the keys currently pressed. `event.repeat` alone is not safe: it was wrong before Chrome 137, or 139 on X11.

On Windows, AltGr arrives as ControlLeft plus AltRight, so typing `[ ] { } @ #` on an Italian layout adds a false Control press that the recorder must drop. Chromium replaces Ctrl+Alt with AltGraph when a character is produced. The recorder should use `getModifierState('AltGraph')` and never filter on Ctrl alone.

The first version claimed a 1 ms step for Firefox on every system and relied on `event.repeat` alone.

Source: https://developer.mozilla.org/en-US/docs/Web/API/Event/timeStamp ; mozilla-firefox/firefox `widget/windows/KeyboardLayout.cpp:5216` ; chromium/chromium `ui/events/keycodes/platform_key_map_win.cc:328-331` ; for the corrections, the keybr notes on browser events on Windows and `api/KeyboardEvent.json` in MDN browser-compat-data.

Status: Corrected. Basis: read in a source.

#### R06: Monkeytype also stores a full event log per test, at about 4 times this size

Monkeytype records keydown, keyup, input, timer and composition events, with delta times in steps of 0.01 ms, as JSON columns compressed with gzip and encoded in base64. A comment in its code gives about 17 KB for one minute at 350 WPM, or 10 bytes per character.

Two of its rules are useful ideas. It ends an n-gram run at any error, so a corrected typo never looks like a slow pair, and it treats gaps over 2.5 times the median as pauses. Its licence is GPL-3.0, and the research took only ideas from it.

Source: https://github.com/monkeytypegame/monkeytype/blob/master/packages/event-log/src/compress.ts (45-51) ; packages/schemas/src/event-log.ts (182-203) ; packages/event-log/src/ngrams.ts (14-20) ; packages/event-log/src/timing-stats.ts (74-75)

Status: Not re-checked. Basis: read in a source.

#### R07: The tutor's own storage is 8 times larger and still loses the key times

For each session it saves about one object per second and one per error: 12,515 characters for a run of 121 s, or 20.4 per keystroke. It rewrites the whole state as one JSON string on each update and caps at 1000 sessions, but 5 million characters are reached after about 400 such runs. Quota errors are only logged. No press times survive.

Source: `js/state.js:366-396, 458`; `js/ui.js:4173-4191`; own measurement on 263 sessions, simulated with the tutor's list of fields.

Status: Not re-checked. Basis: measured.

#### R08: The raw log cannot tell which finger was used or where the eyes were, and keyup must be recorded from day one

Any result per finger assumes the standard finger map. The header flag for the on-screen keyboard is the only hint in the log about looking at the keys. Timing below one millisecond is not available either. If `keyup` is missing from the first release, overlap and hold time are lost for that period. Recording it costs only 1.0 byte per keydown.

Source: R02 (2.52 against 1.52 bytes, and 2.71 against 1.70 in the review); reasoning.

Status: Confirmed. Basis: reasoned, with the cost measured.

#### R09: A small snapshot per user lets the app start without replaying history

For each layout the snapshot keeps, per key pair: count, mean and variance of the logarithm of time, last seen and due date. In Italian 247 pairs cover 99% of in-word pairs, and in English 296. At about 16 bytes each, plus combinations with Space and Shift, that is 3-6 KB before compression.

The snapshot is a cache. It carries the version of the replay function and can be rebuilt from the raw log. The reviewer pointed out that this fails if logs expire. The plan keeps them without expiry, so a rebuild is possible unless the user deletes the logs.

Source: pair counts from the 2018 lists of https://github.com/hermitdave/FrequencyWords ; the size is arithmetic.

Status: Not re-checked. Basis: reasoned.

#### M25: A session table and an export give trust and portability, not advice

The tutor has a table and CSV export with nine columns per session and no raw data. Both are worth keeping. The raw log should also be exported, in a documented format. In the plan, users can download their raw logs.

Source: `js/advanced-analytics.js:888-1115`.

Status: Not re-checked. Basis: read in a source.

## Parameters

The values below are starting points for `shared/params.json`. Those marked provisional come from practised typists writing English in one sitting, or are design proposals, and have to be re-estimated.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Characters per word | 5 | characters | M01 | Fixed by the WPM formula |
| Gap left out of net speed | over 5 | s | M01 | Provisional |
| Window of the session speed curve | 3-5 | s | M07 | Provisional; speed per word is the alternative |
| Hesitation threshold | 2.5 | times the person's median interval | L09 | Provisional |
| Pair shrinkage constant k, in n/(n+k) | 5 | presses | L02 | Provisional; the learning research proposed 8 as caution |
| Key shrinkage constant k, in n/(n+k) | 15 | presses | L02 | Provisional; the learning research proposed 24 |
| Presses before naming a slow pair | 20 | presses | L02 | Provisional; the learning research proposed 8 with probability above .8 |
| Presses for reliable timing of a key | 60 | presses | L02 | Provisional; below this the heatmap stays grey (M21) |
| Presses for a reliable error rate of a key | about 345 | presses | L02 | Provisional; the reason keys are not ranked by errors |
| Cost of a slip in formulas | 8 | the person's own letters | L08 | Provisional; rounded mean |
| Cost of a slip in messages | about 7 | the person's own letters | L08 | Provisional; near the median of 6.5-6.9 |
| Speed noise between 33 s blocks | 8.5 | % (standard deviation) | L12 | Provisional |
| Speed noise between single sentences | 19.5 | % (standard deviation) | L12 | Provisional |
| Smallest change reported as progress | 10 | % | M24 | Decision of the plan |
| Practice per period to detect 10%, 5%, 2% | 6, 25, 156 | min | M24 | Provisional; 80% power |
| Sessions in the "typical value" | 5-10 | sessions | M35 | Provisional |
| Tests in the recent median | 5-10 | tests | M14 | Provisional |
| Speed above which overlap is shown | about 40 | WPM | L05 | Provisional |
| Gaps between reviews | 1, 3, 7, 21 | days | L13 | Provisional; a proposal without direct evidence. `due.days` |
| Time step of the raw log | 1 | ms | R05 | Format of the record |
| Clock step of Firefox on Windows | 15.625 | ms | R05 | Switches off rhythm, overlap and hold time |
| Clock step with resistFingerprinting | 16.67 | ms | R05 | Switches off overlap, hold time and evenness |

The ratios for finger patterns (L04) and the measured seconds by cause (L09) are left out on purpose. They are tables derived from the Aalto data and do not ship.

## In the code

`web/src/metrics/` follows this page. What it adds, and what it does differently, is here. The other half is in [the architecture](../architecture.md#numbers).

### How the time of a run is divided

Every press belongs to one cause, so the causes and the letters at the usual pace add up to the time of the run. The usual pace is the median time of a letter that follows another one inside a word, in that same run.

- A press belongs to **mistakes** if it is wrong, if it is Backspace, if it comes right after one of these, or if its letter had been struck before.
- The others are the first strike of a letter. They belong to the **beginning of words**, to **capitals**, to **digits and marks**, to the **space**, or to the **letters** inside words.
- A pause inside a word longer than 2.5 times the pace is a **hesitation**. Elsewhere it takes more than 5 times the pace, and more than two seconds.
- What is lost is the time beyond the pace. Quick presses give some of it back, so half of all presses are not a loss by definition (L09).

### How slow pairs are found

All the pairs of the latest 12,000 letters are read together, with an additive model on the logarithm of their times: what the run has of its own, plus what the movement has of its own (the same key twice, the same finger, the same hand, the other hand), plus what is left, which belongs to the pair and is drawn towards zero with *n*/(*n* + 5). The usual time of each movement comes from the person's own presses, so no table of Aalto ships (L04). A drill made only of the slowest pair does not hide it. The spread around a pair is also the person's own, and starts from .15.

A letter is called slow when it stays slow without the worst of its pairs. Otherwise the pair is.

### How slow words are found

Only words of real language count, in small letters, of three letters or more, typed without a mistake. What the model of the pairs expects is taken away from the time of each word, so a word is not slow because it is long, or because it has a slow pair. What is left is drawn towards zero with *n*/(*n* + 15), where *n* counts the letters. The first letter is compared with the first letters of the other words.

Dozens of words are looked at together, so chance alone makes some of them slow. For this reason a word has to be more than a tenth slower with a probability of .95, and not of .8 as a pair.

### What the other pages work out

- **What a mistake costs** is the time of the cause **mistakes**, divided by the mistakes. In letters, it is divided by the pace of the same runs.
- **From the beginning to the end** of a text there are four parts with as many letters each. The page says that somebody slows down only if the last part differs from the first by more than 5%, and if the runs agree.
- **A key** has the time of what it types without Shift and AltGr. Its strikes and its mistakes are those of everything that it types.
- **The speed with the wrong keys** is the usual speed, where every press of a letter counts. Backspace does not.
- **The usual speed** is the middle one of the latest ten new texts, however old they are: exercises on keys, digits or code do not change it. So the page says on what day the last one was typed.
- **Two weeks ago it was** the middle run of the earlier period, as the usual speed next to it is. The weeks go back from today to the middle day of that period. Whether that is a change is decided on the days, as M24 asks. The speed is called steady only when a change would have been seen: until then the page asks for more new texts.

### How advice is chosen

Every cause has a part that is normal. Only what goes beyond it counts as time that could come back, and the largest amount wins. A cause is taken into account only if it happened at least 20 times, in at least 5 runs on 2 different days, and if the runs agree: their sum has to be 2.33 standard errors above the limit, where each run counts as one observation. Below a quarter of a second for each minute there is no advice.

Hesitations never become advice by themselves: when they fall on some letters, those letters are found, and otherwise there is no exercise to offer. Holding the advice of the days before, as L09 suggests, was tried and dropped: with a window this long, simulated people with three equal weaknesses changed advice on 19 days out of 250 without it, and on 21 with it.

Nobody can see the eyes (R08). The advice called `eyes` says only that mistakes are noticed after many letters. When the beginning of words is slow too, that time is added to it, because whoever looks down has to look up again. This is an inference.

### What has not been typed for long

`web/src/learn/due.ts` goes through the days on which each character of the path was typed, on the keyboard in use. A character has to hold through a gap of 1 day, then 3, 7 and 21. It holds when it is typed at least that long after the last time that counted, with 85 letters right out of 100 (`review.under`). Below that it goes back to one day. The last gap stays at 21 days: in the study behind L13 most of what is lost is lost in the first months, and a longer gap would only find it later.

A character that nobody has typed for the whole of its gap is due. Capitals count as their small letter. What was never typed is not due: the path has still to teach it, or the person has jumped over it. The next stop made of words or sentences, or the next review, begins with three of the due characters at most, those of the longest ago first, in one line of words and numbers, or in a short sentence or a price for a sign that no word has. While the letters are taught nothing real has the `j` of Italian or the `;` of English: they come back in groups, such as `jfj`. If its text has them already, nothing is added. The line takes the place of other words, so the text is as long as before. A text shorter than two lines, as all those of slow beginners are, has room for one character, in two or three words. Games, challenges, sprints and texts with new keys are left alone, and so are those of a file: the last unit, code, books.

The day comes from the runs alone. Whether it went badly comes from the key logs of the latest runs, as for the slow pairs: a log that is not at hand says nothing, and the character counts as right.

In 120 days of a simulated beginner one stop in ten begins with such a line, and one in 25 of somebody who types already. Most are the letters that Italian hardly has, digits and marks.

### Do the exercises on slow pairs help?

No study that we read says so, and a slow pair gets quicker by itself with practice. So `web/src/learn/turns.ts` leaves half of the slow pairs without exercises, drawn by a hash of the pair, and the halves change places every two weeks. Whatever else makes somebody quicker does the same to both halves. `web/src/metrics/compare.ts` compares them:

- A slow pair counts in a turn if it was slow until the middle of the turn before: 16 at most, as many as the two halves can have in the texts.
- Its gain is the time in the last week of the turn before, less the time in the last week of this one. Those two weeks have no part in choosing the pair: one chosen for a slow week would be quicker in the next by itself.
- Only texts whose words hardly ever come back count: sentences, pages, code, challenges, tests. An exercise repeats its words, so a pair would be quicker there without being quicker anywhere else.
- Each gain weighs as much as the strikes behind it, and the two halves are compared inside each turn.
- A test over all the changes, as if each were independent, was tried first: it said that exercises help to 4 of 10 people for whom they did nothing, because it looked at exercises too and the page is looked at again and again. So the difference is worked out 999 times more, with halves drawn in another way. The page says the two numbers only if at most 1 in 200 of all the draws, the real one included, differ as much, after four turns at least. It looks at the last thirteen turns, half a year.

The halves change places, and are not drawn again: whoever had no exercises in one turn has them in the next, which doubles what there is to see. What somebody trains by hand is not taken away: it makes the halves more alike, so the page can miss a difference and does not invent one. A word can also come back in a sentence, a little more often in an exercise: that is not corrected.

Simulated people (`web/src/learners/compare.test.ts`), 15 minutes a day, who look at the page at every turn:

| Who | People | Told something after four months | After six | Told something false |
|---|---|---|---|---|
| exercises do nothing, types already | 16 | 0 | 0 | 0 |
| exercises do nothing, begins from zero | 16 | 0 | 0 | 0 |
| 100 strikes in exercises halve what a slow pair costs, two weeks without them bring half of it back | 16 | 4 | 8 | 0 |

Whoever looks at every turn gives chance many occasions. The limit was first 1 in 100: two of these 32 people were then told that exercises help when they did nothing, and the last row had 6 and 9. It was halved after that, on the same lives, so the zeros of the table prove little by themselves. In eight lives where exercises do nothing, each of 1,000 other ways to divide the pairs was taken for the real one: in half a year the page would have said something false for 14 of them in 1,000 with somebody who types already, and for 3 with a beginner. With 1 in 100 they were 29 and 7.

A smaller effect stays under the noise for most people, because a slow pair is met in every text: in the first two weeks of one of these lives, 174 times without exercises and 232 with them. Then the page goes on saying that it is measuring, which is true.

### Thresholds

All in `shared/params.json`. "Ours" means a choice made here, without a measure behind it.

| Name | Value | What it is | Where it comes from |
|---|---|---|---|
| `metrics.inWord` | 10 | presses inside words before a run has a pace | ours |
| `metrics.hesitation` | 2.5 | times the pace, inside a word | L09 |
| `metrics.longest`, `metrics.stop` | 5, 2000 ms | beyond them a pause counts no more, and elsewhere it is a hesitation | F30 in [learning](learning.md) |
| `metrics.inFlight` | 300 ms | the right key this soon after a wrong one was already on its way. Two letters were also swapped, however slowly, when the third one comes next | M03 |
| `metrics.fineClock` | 5 ms | the coarsest clock that can tell rhythm, overlap and time down | R05 |
| `metrics.recent` | 12000 | letters looked at for pairs and advice: about an hour at 40 WPM | L14 |
| `metrics.spread` | .15 | variance of a pair before there are enough presses | F26 |
| `metrics.pair` | 20, 5, 1.1, .8 | presses needed, shrinkage, and what is slow enough for the texts: more than a tenth, with that probability | L02, F34 |
| `metrics.letter` | 60, 15, 345 | presses needed, shrinkage, strikes before a share of mistakes means something | L02 |
| `metrics.word` | 4, 15, .95 | times that a word was typed, shrinkage, and how sure it has to be | ours, chosen with the simulation |
| `metrics.along` | 100, 5, 5%, 2.33 | letters of a text and texts needed, and the smallest change that is said, with its standard errors | ours, chosen with the simulation |
| `metrics.cost` | 20 | mistakes before saying what one costs | ours |
| `metrics.noticed`, `metrics.swaps` | 10, 3 | mistakes before saying how soon they are noticed, and before showing one key instead of another | ours; L07 has no measure |
| `metrics.overlapFrom` | 40 WPM | overlap is shown from here on | L05 |
| `metrics.rhythmFrom` | 200 | presses before saying anything about rhythm | ours |
| `progress.change` | 10% | the smallest change that is announced | M24 |
| `progress.back`, `progress.days` | 28, 14 | days between the two periods, and length of each | F28 |
| `progress.letters`, `progress.fewestDays` | 1200, 3 | the least that a period needs | F28; the days are ours |
| `progress.unseen` | 90% | share of a text that has to be new, on every keyboard | ours |
| `progress.noise`, `progress.doubt` | .085, 4 | how far days are from each other before they have shown it, and how many days that is worth | L12; the weight is ours |
| `progress.typicalFrom` | 3 | runs before there is a usual speed | ours; the window of 10 is `speed.window` |
| `due.days`, `due.keys` | 1, 3, 7, 21; 3 | days that a character has to hold through, and how many come back in one text | L13; the number is ours |
| `compare.days`, `compare.turns`, `compare.latest`, `compare.pairs` | 14, 4, 13, 16 | length of a turn, fewest and most turns compared, slow pairs in each | the plan; the rest is ours, chosen with the simulation |
| `compare.draws`, `compare.chance` | 999, .005 | other halves to compare with, and how many may differ as much | ours, chosen with the simulation |
| `advice.slips` | 5 in 100 | mistakes that are normal | our own star for precision, 95; beyond the worst tenth of L01 |
| `advice.late` | 2.5 | presses before a mistake is noticed | ours; L08 has a mean of 1.7 |
| `advice.starts` | 2.2 | times the pace, at the beginning of a word | L10: nine people out of ten are below 2.17 |
| `advice.press` | 1 | times the pace that Shift adds to the beginning of a word | ours: a capital is two presses |
| `advice.marks`, `advice.space` | 2.5, 1.5 | times the pace | ours |
| `advice.slower`, `advice.slowerSure` | 1.4, .95 | when a pair or a letter is worth an advice | ours, between the two measures below |
| `advice.seconds`, `runs`, `events`, `sure` | .25, 5, 20, 2.33 | when there is enough to say something | ours, chosen with the simulation |

### Simulated people

`web/src/metrics/people.ts` types real sentences of the app for a week: 6 days, 4 runs a day, about 10,500 letters, half of the people with a ball that stops and half with a text that goes on. They type between 17 and 86 WPM, make 1 to 4 mistakes in 100 letters, are 1.15 to 1.7 times slower at the beginning of words, and have a speed for each pair (19% either way, as in L02), for each day and for each run. **These people are made up.** They show that the numbers find what was put in, not that real people are like this.

300 weeks for each kind, 2,400 in all:

| What was wrong | Right diagnosis | Otherwise |
|---|---|---|
| nothing: no pair is more than 1.3 times slower | 100% no advice | |
| one common pair 1.9 times slower | 86.7% | no advice |
| one letter 1.9 times slower | 87.3% | no advice |
| looks at the keys: notices after 5 to 8 letters, slow at the beginning of words | 98% | 2% beginning of words |
| 8 to 12 mistakes in 100 letters | 100% | |
| Shift takes 3 to 4.5 times the pace | 99% | no advice |
| digits take 4 times the pace | 100% | |
| words begin 3 times slower | 100% | |

The slow pairs that it missed all cost less than a quarter of a second for each minute: they were found, and stay in the details (checked on 100 weeks). If nobody's pairs are kept below 1.3, as chance alone gives some that are slower, 38 people out of 200 were told about pairs, and all the 67 pairs named were really more than 1.3 times slower.

A pair 1.4 times slower is among those of the texts in more than 85% of cases after about 30 presses, and under 2% of the pairs of somebody without slow pairs are there by mistake.

Slow words, with the people of `web/src/state/people.ts`, who now and then stop for no reason: 30 people on each of four sets of texts, two for each language. The words of each set are the same for its 30 people:

| How much slower the word is | Found with .8 | Found with .95 | Wrong words with .8 | Wrong words with .95 |
|---|---|---|---|---|
| nobody has a slow word | | | 21 of 6,203 | 4 of 6,203 |
| 1.3 times | 140 of 183 | 83 of 183 | 20 of 6,020 | 4 of 6,020 |
| 1.5 times | 183 of 183 | 181 of 183 | 20 of 6,020 | 4 of 6,020 |

With .8, 120 people without slow words were told about 21 of them, and with .95 about 4. The price of .95 is that a word a little slow is often missed.

Somebody who gets tired, 20 weeks for each line and each manner: a tenth slower at the end was found in 35 weeks out of 40, a fifth slower in all of them, and nobody was called tired who was not.

Progress, 3,000 pairs of periods for each line, with days that differ by about 5% and runs by 7%. The interval held the true change in 95 to 96% of cases:

| True change | Days in each period | Answer |
|---|---|---|
| none | 3 | 96.4% no measurable change |
| none | 12 | 100% no measurable change |
| 5% faster | 12 | 95.8% no measurable change |
| 20% faster | 6 | 98.7% faster |
| 20% slower | 6 | 99.9% slower |

### What it costs

One run of 660 letters takes about 2 ms to read and leaves 3.7 KB of numbers. The latest 20 runs, unpacked and read, take 50 ms; pairs and advice take about 10 ms more. A year of 2,000 runs, 106 hours, is added up in 5 to 20 ms for time lost and mistakes and in 200 to 400 ms for the pairs. Measured in Node on a computer that was busy with other work. A worker would save nothing that anybody can notice, so there is none. For the simulated person with the most runs, 1,090 of them and 472,000 letters, reading every log takes 1.8 seconds. The pages read the latest 12,000 letters only, and work everything out from them in about 0.15 seconds.

### Table L14 again, on our own words

Share of the letters inside words whose pair has already been typed 5 or 20 times, at 40 WPM, from `content/languages/*/words.tsv`. It replaces the figures of L14, which came from a list that the app does not use.

| Practice | Italian, 5+ | Italian, 20+ | English, 5+ | English, 20+ |
|---|---|---|---|---|
| 5 min | 57% | 1% | 48% | 8% |
| 15 min | 86% | 43% | 80% | 36% |
| 30 min | 94% | 71% | 91% | 59% |
| 60 min | 98% | 86% | 97% | 80% |
| 120 min | 99% | 95% | 99% | 91% |

88 pairs cover 80% of the Italian ones and 155 cover 95%; in English 109 and 201.

## Options discarded

- Evenness (p90/p50) as a headline number: with word starts it mirrors speed, and within words it is noisy (L03).
- Weak keys ranked by error rate: the list is close to chance at normal amounts of practice (M17).
- Storing only aggregates: no metric could be corrected later. This is the dead end of the tutor (M05, R07).
- Verbose JSON events: 4.4 times larger compressed and 25 times larger uncompressed (R02).
- JSON columns with gzip, as in Monkeytype: about 4 times larger, and its code is GPL-3.0 (R06).
- One 4-byte entry per down or up event: 3.46 bytes per keydown against 2.71 after compression, with the same information (R02).
- Time steps of 4 ms: they save 29%, which is less than 1 MB per user per year at 40 WPM, and they blur key overlap (R02).
- Time steps finer than 1 ms: Firefox and Safari do not provide them (R05).
- Cross-origin isolation headers (COOP and COEP) to get finer timers: the review recommends removing them as a timing feature, because the metrics stop at 1 ms (R05).
- Raw logs that expire, for example after 90 days: past sessions could no longer be recomputed when a formula improves (R09).
- Speed adjusted for text difficulty: it lowers noise only from 8.5% to 8.4% (L15).
- Hold time as a score: it is almost unrelated to speed (L05).
- Brotli and zstd for compression in the browser: neither is available in Chromium (R04).
- Combos, certificates and lifetime stars as signs of skill: they depend on luck or invented values (M09, M11, M34).
- Blocking on an error by default: the research proposed it only while a new key is introduced. In the plan an error never blocks unless the user chooses that option, and Backspace works.
- Removing levels altogether: the research advised it, and the plan keeps them as a measure of practice only (M12).
- Shipping timing tables derived from the Aalto data: its terms are non-commercial.

## Risks and open points

- The measured thresholds come from practised typists writing English in one sitting. Only about 10% typed below 24 WPM. Beginners probably differ more between keys, and no Italian typing data was available. The thresholds must be re-estimated from exports that users choose to share, because installations send no telemetry.
- Those thresholds are single values read off the Aalto sample, although no table from it ships. Values re-estimated on the project's own data should replace them, which also ends the dependence on that sample.
- No data on beginners or over several weeks was available. The advice on learning curves, plateaus and retention rests on published studies, partly on other tasks, and on abstracts only for three of them.
- The time lost per cause (L09) and the pair thresholds (L02) drive the advice and were not re-checked by the review. The code finds what was put into simulated people, which is not a test on real ones.
- Coverage figures in L11 and R09 come from FrequencyWords, which the app does not ship. They have to be recomputed on the shipped word lists.
- The plan counts mastered keys but does not fix the rule for mastery. The rule of two different days, then growing gaps, is a proposal (M11, L13).
- The number of repetitions needed before showing a confusion pair was not measured (L07).
- No evidence was found that training key overlap raises speed, so the app must not promise it (L05).
- Shares of time lost are relative to the person's own median and cannot be fully recovered. The app must not promise that time back (L09).
- Statistics per finger assume the standard finger for each key, which a browser cannot verify. The wording must say so (M19, R08).
- If the declared layout differs from the layout of the operating system, derived characters are wrong. The research proposes comparing the produced characters with the expected layout in the first seconds and warning the user.
- Replay is reproducible only if texts are immutable and the layout tables and the replay function are versioned. A set of recorded sessions should serve as regression tests.
- Texts pasted by users may contain private content and are needed for replay. They must be stored per user and never in a table of shared texts.
- Keystroke logs are personal data, and timing patterns can identify a person. Under GDPR art. 4(14) they become biometric data if they are processed to identify someone. They must not be reused for login. This is not legal advice.
- The storage figures assume 15 minutes of typing a day. Real use will vary (R03).
