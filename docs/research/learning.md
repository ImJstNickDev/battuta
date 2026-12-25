# How people learn to touch-type

This page collects the evidence behind Battuta's teaching method: what separates fast typists from slow ones, how practice should be scheduled, what to do about errors and slow spots, how to measure progress, and which motivation mechanics help or harm. It mixes published studies, analyses run for this project on a public keystroke dataset, and a reading of three existing typing tutors. Speeds are in words per minute (WPM), where one word is five characters. "First-attempt error" means that the wrong character was typed first, whether or not it was corrected later. "Letter pair" means two consecutive keystrokes, space included.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

## What we decided

The promise and the starting point

- The promise is typing without looking at the keyboard. Higher speed is not guaranteed to everyone. (F02, F03, F05)
- The app states expected times from zero on new text, with errors not deducted: 14 to 20 WPM after about 10 hours, 23 to 33 after 40 to 75 hours. (F21)
- At about 20 WPM the app suggests moving everyday typing to the new technique, because that is the real source of practice hours. The threshold is a hypothesis to be tested. (F04, F22)
- A placement step picks one of three paths. The learner types one line in their own way. Above 20 WPM they type a second line with their hands covered, and the difference shows how much they rely on sight. (F03, F05, F13) The 20 WPM and the other limits, `start` in `shared/params.json`, are guesses: no study has measured them.
- Learners starting from zero may look at their hands in the first hours. (F09)
- People who type fast but look at the keys are told in advance that they will drop below half their speed. Their old and new technique have separate curves, and their exercises can only be solved with the eyes on the screen. (F05, F10)
- People who already type without looking skip the letters and start from slow pairs, accents, digits and symbols. (F13, F30)

The session

- The default session lasts about 12 minutes: 1 minute of warm-up or an unannounced measurement, 2 to 3 of new keys or slow pairs, 5 to 6 of unseen real text, 2 of speed bursts (four of 30 seconds, errors ignored), 1 to 2 at a comfortable pace with as few errors as possible, then a one-screen summary with one piece of advice. (F06, F08, F14)
- The app suggests a break after half an hour without a pause. (no finding, ergonomic choice)

Content and keys

- At least 70% of practice is real text. Targeted practice uses complete real sentences that are dense in the pair being trained. (F08, F11, F18, F27)
- Half of a learner's slow pairs are deliberately left without targeted practice, in turns of two weeks, to measure whether targeting works. The app explains this and it can be switched off. (F11, F27, F34)
- The course starts with six letters shown in pairs. In Italian these are I and S, A and M, E and T. Further letters come two at a time, when the active ones are fast and accurate enough, and in any case after 35 minutes. The app warns that each addition slows typing by 20 to 35%. (F05, F17, F32)
- The letter order is computed for each language and keyboard: real words as early as possible, different fingers, never two neighbouring keys together. This is a product decision without learning evidence. The classic row-by-row order stays available. (F08, F32)
- Capitals, punctuation, accents and digits arrive as soon as real sentences can be typed. (F30)
- Finger guidance fades key by key and returns after a hesitation. (F13; the fading itself is untested)

Errors and measurement

- An error is visible at once and does not block. Backspace works. Blocking on errors is an option. (F08, F12)
- Weak spots are looked for in letter pairs, treated as reliable after about 20 presses. (F25, F26, F34)
- Progress is measured on unseen words, on different days. Below a 10% difference the app says that there is no measurable change yet. (F28)
- Starting thresholds are provisional and live in one versioned file, `shared/params.json`. (F24, F26, F29)
- Data from the public Aalto keystroke dataset is not used in the app, because it is limited to non-commercial use. It only informed the reasoning on this page. (F46)

Motivation

- The rhythm is weekly, 4 days out of 7, adjustable, with free recovery. There are no lives to lose and no guilt messages. (F38, F41)
- Practice points raise a level and official tests on unseen text raise a separate grade. Speed earns no points. Because points and leaderboards have reported negative effects, the level appears only at the end of a session and in the profile, can be hidden, and counts at most 60 minutes a day. (F39, F40)
- Leaderboards are opt-in and use the median of recent official tests. (F40)

## Findings

### What separates fast typists from slow ones

#### F01. Speed differences between people come mostly from short intervals between keys and overlapping keystrokes; having taken a typing course explains little

The study covers 168,960 people, with a mean of 51.56 WPM (SD 20.20). Correlations with WPM are:

| Measure | Correlation with WPM |
|---|---|
| Interval between keys | -.84 |
| Rollover (next key down before the previous one is up) | +.73 |
| Interval when alternating hands | -.72 |
| Keystrokes per character | -.40 |
| Error corrections | -.36 |
| Number of fingers | +.34 |
| Uncorrected errors | -.21 |

The fastest 10% reach 89.6 WPM with 3.4% corrections and 49.9% rollover. The slowest 10% reach 20.9 WPM with 9.05% corrections and 7.6% rollover. Trained and untrained typists average 54.35 and 49.00 WPM (d=.27). The data is cross-sectional and self-selected, so rollover marks skill but is not a proven training target. In the released metadata 30.7% of participants took a course and the group means equal the paper's table, so the 72% printed in the paper's participant table is not supported by the data.

Source: Table 3, https://www.pokristensson.com/pubs/DhakalEtAlCHI2018.pdf ; metadata file inside https://userinterfaces.aalto.fi/136Mkeystrokes/data/Keystrokes.zip

Status: Confirmed, except the metadata check, which was not repeated. Basis: read in a source.

#### F02. Ten-finger technique is not required for average speed; self-taught and touch typists were equally fast

Among 30 people, touch typists reached 57.8 WPM and self-taught typists 58.9 (p=.38). The share of time spent looking at the keyboard was .20 against .41. Predictors of speed, with r from about .37 to .71, were using the same finger for a key every time, preparing the next key early, and moving the hands little. The correlation of r=.81 between the interval and the number of gaze shifts holds for touch typists only; for self-taught typists it is .32. Only 3 of 13 self-declared touch typists used the textbook finger map. A different study (Logan, Ulrich and Lindsey 2016) found nonstandard typists slower and less accurate. The safe promise is therefore typing without looking, not automatically typing faster.

Source: https://userinterfaces.aalto.fi/how-we-type/resources/HowWeType_CHI16.pdf

Status: Confirmed. The reviewer added the limit on r=.81 and the contrary study. Basis: read in a source.

#### F03. Looking at the keyboard is the largest habit difference between strong and weak typists; self-reported deliberate practice shows no association

Among 1,301 people, the most and least proficient groups typed at 80 and 54 WPM. Looking at the keyboard has beta=-1.31 (z=-9.44), deliberate practice beta=.055 (p=.70). Daily typing was 2.4 against 1.7 hours. Number of fingers has r=.157. The study is correlational.

Source: Pinet et al. 2022, PMC9356123, https://doi.org/10.1186/s41235-022-00424-3

Status: Confirmed. Basis: read in a source.

#### F04. Accumulated typing predicts speed, and a typing class pays off mainly for people who explicitly want to get faster

Among 60 people, accumulated typing has beta=.37, for meaningful text only. The interaction between having taken a class and the goal of typing fast has a partial effect size of .12: the slope of the goal is .73 with a class and .15 (not significant) without. Finger tapping and digit-symbol speed do not predict typing speed. The study is cross-sectional.

Source: Keith & Ericsson 2007, https://www.humanw.tu-darmstadt.de/media/orgpsy/keithericsson2007_preprint.pdf

Status: Confirmed. Basis: read in a source.

#### F13. Attention to the hands disrupts skilled typing, skilled typists cannot reliably say where keys are, and skill is tied to the physical keyboard

Attention to the hands or to one's own letters slows skilled typists (Logan & Crump 2009; Tapp & Logan 2011, 10.3758/s13414-011-0208-5; Snyder & Logan 2013, 10.1037/a0031007). Explicit knowledge of key positions is incomplete even in experts (Snyder et al. 2014, 10.3758/s13414-013-0548-4). An altered keyboard raised intervals by 120% and errors by 177% (Crump & Logan 2010, 10.3758/pbr.17.3.394). Nonstandard typists get worse when the keyboard is covered (Logan, Ulrich & Lindsey 2016, 10.1037/xhp0000272). The research proposed one profile per physical keyboard and guides off by default for fluent typists.

Source: https://doi.org/10.1111/j.1467-9280.2009.02442.x and the DOIs above

Status: Confirmed. Basis: read in a source, abstracts only.

### Learning to stop looking

#### F05. People who already type by sight start touch typing at less than half their speed; in one study they passed it after about 8 hours on one repeated text, but not on new text after 14 hours

The study followed 22 adults. Sight typing was 18.4 WPM and touch typing 8.1 at the start. Touch typing passed the learners' own sight speed after about 8 hours spread over 21 to 25 days, at 21.1 WPM, and reached 28.7 after 6 more hours. All of these speeds were measured on one repeated Hebrew text, the days of the week typed three times. Two weeks later the learners typed the repeated text at 25.8 WPM but a new text at 14.4, still below the 18.4 WPM baseline. Break-even on new text was therefore never shown.

The pace was 14 lessons in 8 hours, about 34 minutes per pair of new keys. The larger the initial advantage of sight typing, the smaller the touch-typing progress (r=-.63).

The training aid was an on-screen side task that pays only when the eyes are up. It works as a mild punishment and was tested with 11 people per group. Its effect was d=.84, then .81 after two weeks, and .42 on transfer, where the paper says that it subsided.

The first version presented the 8 hours as a general recovery time, gave a pace of 24 minutes per pair and called the aid the strongest one tested; none of the three is supported.

Source: Yechiam et al. 2003, https://yeldad.net.technion.ac.il/files/2016/12/type.pdf

Status: Corrected. Basis: read in a source.

#### F09. Letting true beginners watch their fingers for the first 12 hours did not slow them and halved their errors at year end

Across 56 matched pairs, gross speed was 39.55 against 40.21 WPM (not significant), errors 5.04 against 9.95 (t=4.83, p<.01, d about .65 to .91) and net speed 29.91 against 22.07 WPM (t=3.59). In each comparison the group that was allowed to look comes first. A replication with 51 pupils per group gave 4.18 against 10.04 errors. Confounds: different schools and teachers, the author taught, and there was one technique review hour per quarter. The same pupils also typed without copy for the first 12 hours, so looking is not the only difference.

Source: Ruddle 1969, https://files.eric.ed.gov/fulltext/ED033229.pdf

Status: Confirmed. Basis: read in a source.

#### F10. For learners who already have the looking habit, covering the keys helped, mainly when combined with typing games

Four middle-school classes of 21 to 26 pupils practised for 9 hours (27 sessions of 20 minutes). The outcome is the gain in WPM minus half a point per error.

| Condition | Gain | Comparison |
|---|---|---|
| Drill | 4.46 | |
| Games | 4.39 | p=.95 against drill |
| Drill and cover | 5.48 | d about .25 against drill, not significant |
| Games and cover | 8.67 | d about 1.0 against games (p=.001); d about .69 against drill and cover (p=.029) |

This was a teacher's own project. It was not randomised, and the test was taken with covers, which favours the covered groups. The effect sizes were computed for this project from the reported t values. That F09 and F10 differ because their audiences differ (true beginners against pupils who already look) is our inference, not a result of either study.

Source: Reagan 2000, https://files.eric.ed.gov/fulltext/ED443386.pdf

Status: Confirmed. Basis: read in a source.

#### F17. Adding a pair of new keys lowered speed by about 30% in one study of 12 to 13 year olds; announce a dip of about 20 to 35%

Pupils practised in 10-minute intervals on 10 weekdays. Adding two keys took them from 149 to 109 characters per minute (-27%) and from 161 to 108 (-33%). The data comes from about 15 to 21 typically developing pupils, two transitions, and home-row letters only. Pupils with dyslexia lost 19% and 25%. Each stage took 8 to 11 ten-minute intervals. Differences between pupils dominate (ICC .91 to .93). Errors were shown, not blocked. The first version said that every pair of new keys costs about 30%, which extrapolates beyond this data.

Source: Kosir et al. 2026, PMC13732280, https://doi.org/10.1002/dys.70053

Status: Corrected. Basis: read in a source.

### Scheduling practice and ordering the keys

#### F06. One hour a day needs the fewest total hours; more hours a day reach the goal in fewer calendar days but waste practice time

The study trained 72 postmen on alphanumeric postal codes, not prose.

| Schedule | Hours to learn the keyboard |
|---|---|
| One 1-hour session a day | 34.9 |
| Two 1-hour sessions a day | 42.6 |
| One 2-hour session a day | 43.2 |
| Two 2-hour sessions a day | 49.7 |

By our arithmetic that is about 35 calendar days for the first schedule and 12 for the last. At 60 hours the speeds were 79.3 against 66.8 correct keystrokes per minute. Session length has p<.01 and frequency p=.05. About 30% of speed was lost after 1 to 9 months without practice. The most efficient schedule was the least liked. Sessions shorter than 1 hour were not tested.

Source: Baddeley & Longman 1978, https://gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf

Status: Confirmed. Basis: read in a source.

#### F07. Spreading practice over days helps motor skills moderately; claims that sleep makes you faster or that micro-breaks teach you are not supportable

Spaced against massed practice gives d=.46 over 63 studies, larger in studies of low rigour. The amount per session (1, 3 or 6 blocks) did not matter, while spreading it over several days did (Savion-Lemieux & Penhune 2005, 10.1007/s00221-004-2085-9). On the contrary side, piano sequences showed no spacing effect with gaps of 0 to 15 minutes (PMC5553926). A meta-analysis by Pan & Rickard (2015) finds that sleep does not enhance motor learning, though it may stabilise it (10.1037/bul0000009). Gains during micro-breaks are transient (PMC12595466).

Source: Donovan & Radosevich 1999, https://doi.org/10.1037/0021-9010.84.5.795 and the references above

Status: Confirmed for sleep and micro-breaks. The reviewer did not open the sources for d=.46 and for the piano study. Basis: read in a source, abstracts only.

#### F14. Mixed practice is modestly better than blocked practice for adults, almost nil in applied or young samples; learners feel the opposite

| Transfer meta-analysis (PMC11349744) | Standardised mean difference |
|---|---|
| Overall | .55 |
| Laboratory | .75 |
| Applied | .34 (not significant) |
| Adults | .54 |
| Young | .12 |

For retention the effect is medium in the laboratory and almost negligible in applied or young samples (PMC11237090). Brady 2004 reports .38 overall and .19 applied. Simon & Bjork 2001 used keystroke patterns: blocked practice looked better during training and was worse after 24 hours, and learners predicted the reverse. Any promise about mixing should be small.

Source: https://doi.org/10.1037/0278-7393.27.4.907 ; PMC11349744 ; PMC11237090

Status: Confirmed. Basis: read in a source, abstracts only.

#### F32. Starting from the keys a e t n i o gives far more real words in the first lesson than starting from the home row

The measure is the share of running words that can be typed, using subtitle frequencies, a list of 50,000 words and words of two or more letters. The six starting letters use six different fingers, three per hand, on QWERTY. Later pairs were chosen greedily, on different fingers and never neighbours.

| Italian letters so far | Research | Reviewer's recomputation |
|---|---|---|
| Home row a s d f j k l | 3.2% (78 words) | 3.5% |
| a e t n i o | 6.7% (327 words) | 7.1% |
| + d l | 18% (1,075 words) | 19.4% |
| + s u | 29% | 31.4% |
| + c r | 41% | 44.1% |
| + m p | 58% | 62.2% |
| + h v | 72% | 77.0% |
| + g q | 80% | |
| + f z | 86% | |
| + b | 90% | |

Accented letters came last in this order. In English the home row gives 128 words and 1.0%, while a e t n i o gives 271 words and 8.9%. Then: + h s 20%, + d w 31%, + m r 39%, + g l 49%, + f y 59%, + c u 74%, + b k 83%, + p v 92%, and + j x and + q z reach 94%.

Frequencies must follow the typing language: the top 150 English letter pairs cover 77.6% of Italian typing, against 91.3% for Italian's own.

Coverage says how early real words appear, not how well people learn. No study compares these orders, and a review says that home-row or strong-finger words are easier at first (F08). The reviewer also compared the orders proposed in different parts of this project, on one list, for Italian:

| Order | At 10 letters | At 16 letters |
|---|---|---|
| This one | 31.4% | 77.0% |
| F and J first as anchors, then a l, d e, i s | 30.3% | 74.5% |
| F and J first, then d i, a l, e n, o s, t u, m r, c p, h v | 22.2% | 66.2% |
| Row by row | 4.3% | 24.0% |

The approved plan starts Italian with I S, A M, E T, so the figures above describe the principle and not the shipped order. The word list used here is excluded from the app, so coverage must be recomputed on the shipped list.

Source: computed from https://github.com/hermitdave/FrequencyWords content/2018/{it,en}/*_50k.txt

Status: Confirmed for the Italian steps in the last column. The reviewer reported no recomputation for English. Basis: measured.

### Speed, errors and feedback

#### F08. A review of classroom research favours early speed emphasis, then accuracy, on varied real text, but it also finds home-row words easier at the start

West's review dates from the typewriter era and reports no effect sizes.

- No study shows early emphasis on accuracy to be superior; most show early emphasis on speed to be superior in the short and long term.
- Speed and accuracy blocks should be separate, with long speed blocks followed by short accuracy blocks.
- Personal goals should be 2 to 5 WPM above the current rate.
- Real words and sentences beat nonsense.
- No key order is proven best, but starting with home-row or strong-finger words is easier for the student.
- Early speed is an excellent predictor of later speed.
- Insisting on metronomic intervals puts the learner on a plateau.
- Useless for accuracy: nonsense drills, repeating mistyped words, error charts, rhythm or music, and demanding perfect copy.
- Tests should use the average and not the best result, never the same copy twice, and report speed and accuracy separately.

The first version left out the points on home-row words, early speed and metronomic intervals, which cut against parts of the original proposal.

Source: https://files.eric.ed.gov/fulltext/ED018630.pdf

Status: Corrected. Basis: read in a source.

#### F12. Forcing learners to correct every error had no statistically reliable effect on speed, errors or net speed

Across 30 matched pairs over 6 weeks, forced correction gave 33.5 gross WPM against 35.9 (critical ratio 1.6, not significant, d about .40), 4.5 errors against 5.9 (1.5, not significant, d about .39) and 24.5 net WPM against 24.1 (.17). The study used erasing on typewriters and is underpowered. No modern controlled test of stopping on errors was found.

Source: Boston University thesis 1949, https://archive.org/download/experimenttodete00gibb/experimenttodete00gibb_djvu.txt

Status: Confirmed. Basis: read in a source.

#### F24. One corrected error costs about 8 keystrokes of time on average at every skill level

Effective speed can be written as raw speed / (1 + 8p), where p is the first-attempt error rate. The analysis used 3,661 typists and 1.55 million clean intervals, on QWERTY with full or laptop keyboards.

| Speed band (WPM) | First-attempt errors |
|---|---|
| Below 25 | 4.41% |
| 25 to 40 | 3.50% |
| 40 to 55 | 3.11% |
| 55 to 70 | 2.63% |
| 70 to 90 | 2.12% |
| 90 and above | 1.82% |

Recovery time falls from 2,152 ms to 780 ms with skill, which is 8.0 to 8.9 times the typist's own median interval in every band. A recount without text alignment (3,283 typists) gives 7.0 to 8.1 times. Typing that is later deleted, plus Backspace, takes about 15% of typing time up to 55 WPM and 9.3% above 90. At 40 WPM raw, effective speed is 34.5 at 98% accuracy, 30.3 at 96% and 22.2 at 90%. Going from 4% to 5% errors pays only if raw speed rises by more than 6.1%.

The reviewer resampled 795 other typists and 9,803 corrected slips: the mean cost was 8.0 to 9.1 intervals by band and 8.2 overall, with a median of 6.5. The review suggests 8 inside the formula and about 7 letters in messages; the plan speaks of 6 to 8 letters.

Source: own analysis, partial reads of https://userinterfaces.aalto.fi/136Mkeystrokes/data/Keystrokes.zip parsed in memory

Status: Confirmed. Basis: measured.

#### F15. The guidance hypothesis, that less frequent feedback teaches better, is not robust, so the product should not claim it or build on it

A meta-analysis (k=75, N=2,228) found no reliable effect of reduced feedback frequency on motor learning at any time point. Its authors call the studies severely underpowered, so this is absence of evidence and not evidence of no effect.

Source: McKay et al. 2021, https://doi.org/10.31234/osf.io/v2cp7

Status: Confirmed. Basis: read in a source, preprint abstract only.

#### F16. Studies suggest that speed instructions strengthen key sequencing, and that training which treats errors as normal transfers better in other domains

Speed instruction is reported to give stronger sequencing (Barnhoorn 2019, 10.1080/00222895.2018.1528202), while speed or accuracy instruction changes what is shown rather than what is known (Vekony 2022, PMC9588023). Error-management training has d=.44, with .56 on transfer and .80 on adaptive transfer (Keith & Frese 2008), but it was not studied for typing. Skilled typists prefer to correct afterwards (Crump & Logan 2013, 10.1037/a0030014). The rule that 85% accuracy is optimal does not apply to typing (Wilson 2019, PMC6831579).

Source: https://doi.org/10.1037/0021-9010.93.1.59 and the references above

Status: Not re-checked. Basis: read in a source.

### Slow spots and targeted practice

#### F11. The only randomised test found of dedicated two-letter drills shows no benefit over no drills

The study assigned 46 students at random to varied two-letter drills, specific two-letter drills or none, over 14 one-hour classes. There was no advantage in letter-pair latency, speed or errors. Only the abstract is available, so the power is unknown. The students were intermediate typists, and the abstract suggests that drills work better for beginners, so the study does not rule out drills for Battuta's learners.

Source: Long & Hayes 1983, ERIC ED237650, https://eric.ed.gov/?id=ED237650

Status: Confirmed. Basis: read in a source, abstract only.

#### F25. The "weakest keys" shown by typing apps are almost entirely noise at realistic sample sizes

The analysis took 4,952 typists and compared two halves of one sitting, with no training in between. The three keys with the lowest accuracy, with at least 5 attempts, had 12.3% errors in the first half and 4.3% in the other. For the same keys in anyone, 4.0% is expected. About 3% of the apparent weakness is real.

The variance of the personal error rate per key is .039, so a prior worth 26 expected errors is needed, or about 650 attempts at 4%. The binomial power to tell a 6% key from a 3% key is .39 at 100 attempts, .66 at 200 and .88 at 400.

The reviewer's independent sample of 795 typists gave 14.9% and 5.1%, against 4.3% expected, so over 90% of the apparent weakness is noise.

Source: the same dataset as F24; power from an exact binomial calculation

Status: Confirmed for the main result. Basis: measured.

#### F26. In our analysis letter-pair timing carries more personal signal than single-key timing, but every estimate must be shrunk

| Variance of ln(interval) | Value |
|---|---|
| Total | .3456 |
| Within one user | .2303 |
| After the common letter-pair effect | .1775 |
| Personal letter-pair variance | .0291 (about 19% either way) |
| Residual | about .148 |

The best shrinkage constant is about 5 observations. Split-half r is .19 at n=1, .42 at 3 to 4, .48 at 5 to 8 and .58 at 9 to 20. The research proposed 8 for caution. The research attributes 25% of the signal to a share common to the same target key (constant 24), 18% to the previous key and 38% to the movement class; it does not state the base of these percentages explicitly. On these figures a pair model beats a per-key model.

Source: the same dataset as F24, variance decomposition and split-half check

Status: Not re-checked. A separate analysis for the metrics topic, on the same dataset, also reports an optimum of about 5 observations per pair. Basis: measured.

#### F27. In our analysis even perfect targeting of personal slow spots saves only 3 to 5% of typing time

The table gives excess time as a share of typing time, selected on one half of the data and evaluated on the other.

| Speed | Five slowest by raw average | Five best by shrunk estimate and frequency | All pairs |
|---|---|---|---|
| Below 40 WPM | 1.05% | 1.94% | 4.57% |
| 40 to 70 WPM | .64% | 1.28% | 3.50% |
| Above 70 WPM | .54% | 1.17% | 3.28% |

Below 40 WPM the top ten pairs give 2.06% with raw selection and 2.92% with the better one. Good selection is about twice as good as naive selection, but the lever is small. The research judged general speed, looking and errors to matter more.

Source: the same dataset as F24, selection on one half and evaluation on the other

Status: Not re-checked. This figure carries the decision not to centre the app on weak-key drills, so the reviewer asks for it to be repeated on Battuta's own logs. Basis: measured.

#### F33. By our calculation the letter-pair model becomes useful after 1,500 to 7,500 characters, one to five short sessions

The table counts letter pairs with at least 8 expected observations, and the share of typing that they cover.

| Characters typed | Italian | English |
|---|---|---|
| 300 | 4 pairs, 15% | 2 pairs, 7% |
| 1,500 | 61 pairs, 64% | 55 pairs, 60% |
| 3,000 | 114 pairs, 84% | 103 pairs, 78% |
| 7,500 | 174 pairs, 94% | 185 pairs, 92% |

At 20 WPM, 1,500 characters take 15 minutes.

Source: computed from the same frequency lists as F32

Status: Not re-checked. Basis: measured.

#### F34. A simulation suggests showing a slow spot only when P(more than 10% slower) > .8 with at least 8 observations; a holdout needs roughly 10 user-cycles to see a 5% effect

The table gives the share of flags that fall on pairs which are really less than 5% slow.

| Rule | Few observations | More observations |
|---|---|---|
| Raw average over 20% slow | 29% at n=3 | 13% at n=8 |
| Proposed rule | 2% at n=8 | 1% at n=20 |

A user with no weakness gets at most .5% of pairs flagged. A pair that is 40% slower is found in 42% of cases at n=8, 90% at n=20 and 98% at n=30.

The holdout design has 10 targeted and 10 untargeted pairs, with 20 observations before and 30 after. The standard error is 5 to 6% per user-cycle. At 80% power it takes 3 user-cycles to see a 10% effect, 9 to 11 for 5% and 24 to 31 for 3%. With two-week cycles, a 5% effect takes about 20 weeks on an instance with one user.

The plan uses about 20 presses before treating a pair as reliable, which is stricter than the 8 observations proposed here.

Source: Monte Carlo and closed-form calculation with the variances of F26

Status: Not re-checked. Basis: reasoned.

#### F29. Expected time depends on the kind of movement and changes with skill, so one target speed for every key is wrong

The values are ratios to the typist's own median interval, for users with 9 to 10 fingers and English text.

| Speed band (WPM) | Same key twice | Same finger | Same hand | Alternate hands | Space to letter | Letter to space |
|---|---|---|---|---|---|---|
| Below 25 | .65 | 1.13 | 1.00 | .93 | 2.29 | .79 |
| 25 to 40 | .87 | 1.22 | 1.03 | .88 | 1.52 | .88 |
| 40 to 55 | 1.02 | 1.33 | 1.03 | .87 | 1.30 | .90 |
| 55 to 70 | 1.17 | 1.44 | 1.01 | .88 | 1.24 | .90 |
| 70 to 90 | 1.32 | 1.56 | 1.00 | .92 | 1.19 | .90 |
| 90 and above | 1.47 | 1.69 | .98 | .94 | 1.12 | .94 |

The reviewer's sample of 1,042 typists gave, at 40 to 55 WPM, .93, 1.23, 1.05, .88, 1.32 and .88 in the same column order, with the same trend across skill. The pattern agrees with Gentner: from the slowest to the fastest typist, same-key pairs improve 3 times, one-finger pairs 6 times, two-finger pairs 10 times and two-hand pairs 12 times.

These ratios come from the Aalto dataset and may not be shipped in the app (F46).

Source: the same dataset as F24; https://archive.org/download/DTIC_ADA142865/DTIC_ADA142865_djvu.txt

Status: Confirmed. Basis: measured.

#### F30. Slow typists lose time at word starts, and capitals, punctuation and digits take 15 to 19% of typing time at every level

The ratio of the mean interval at word start to the mean interval within words is 1.99 below 25 WPM, then 1.84, 1.43, 1.26, 1.21 and 1.13 above 90. The reviewer's sample gave 2.12, 1.82, 1.48, 1.38, 1.30 and 1.20.

Word starts slower than 3 times the own median are 31.9% below 25 WPM, 23.8% at 25 to 40 and 2.5% above 90. Within words the figures are 6.1%, 4.4% and 1.3%. Within-word intervals over 5 times the own median are only 1.7% to .4%. This supports a cut-off at 5 times the median for timing samples and a hint after about 2.5 to 3 times.

Source: the same dataset as F24, 3,165 to 3,283 typists by speed band

Status: Confirmed for word starts. The 15 to 19% share was not re-measured. Basis: measured.

#### F31. Starting tables could be computed for English; none was found for Italian

| Percentile of the population (N=168,594) | WPM |
|---|---|
| 10 | 26 |
| 25 | 35 |
| 50 | 48 |
| 75 | 64 |
| 90 | 78 |
| 95 | 87 |

The 186 native Italian speakers have a median of 53.9 WPM. People using nine to ten fingers average 58.8 with a course and 54.9 without; those using fewer fingers 42.2 and 41.6.

First-attempt error percentages by key are: z 17.0, x 9.7, j 7.2, q 6.4, v 6.1, y 5.2, b 5.0, k 4.6, c 4.6, g 4.5, d 4.3, f 4.2, p 4.1, m 4.0, w 3.8, u 3.6, r 3.6, t 3.5, i 3.5, s 3.4, h 3.3, o 3.2, n 3.0, l 3.0, a 3.0, e 2.7, space 1.0. They describe self-selected web users typing English. Like F29, these tables are not to be shipped in the app.

Source: the same dataset as F24 and its metadata file

Status: Not re-checked. Basis: measured.

### Practice text and measuring progress

#### F18. Random real words are typed as fast as prose, random letters are not; learners need 3 to 8 characters of preview

Prose and random words differ by 2.8% (174 against 178 ms, r=.99). The eye-hand span grows by one character per 20 WPM, up to 7. Only 40 to 70% of errors are noticed without looking at the output. About 35% of substitutions hit the horizontal neighbour key and 17% the vertical one. New key associations depend on the surrounding letters (Yamaguchi & Logan 2014, 10.1037/xlm0000026), so new keys belong inside words. The research also reported errors of about 3.2% at 20 gross WPM and 1% at 75, but the reviewer did not find these two rates in the source, so they should not be used.

Source: Salthouse 1986, https://uva.theopenscholar.com/files/vcap/files/perceptual_cognitive_and_motoric_aspects_of_transcription_typing_8.pdf

Status: Confirmed, except the two error rates. Basis: read in a source.

#### F19. Text difficulty for typing can be predicted, but the published model is English only

The Typability Index gives a score in units of the typist's own standard deviation.

| Term | Coefficient |
|---|---|
| Share of lowercase characters | +4.694 |
| Total keystrokes | -.012 |
| Syllables per word | -.431 |
| Share of high-frequency words | +.693 |
| Share of symbols | -4.037 |
| Share of characters in non-words | -1.665 |

Letter-pair frequency is a further term. Adjusted R2 is .74 in training, .68 in test and .88 on new data. The abstract gives .34 for the older formula, where the research had .37. No Italian equivalent was found.

Source: Williams et al. 2026, PMC12901113, https://doi.org/10.3758/s13428-025-02877-y

Status: Confirmed, with the older formula's value corrected. Basis: read in a source.

#### F28. Our analysis indicates that one short test cannot show real improvement; about 1,200 pooled characters per window are needed to detect a 10% change

| Characters | Smallest detectable change (95%) | Condition |
|---|---|---|
| 41 | 67% | measured, no cap on pauses |
| 122 | 41% | measured, no cap on pauses |
| 285 | 28% | measured, no cap on pauses |
| 285 | 20% | pauses capped at 3 times the own median |
| 1,200 | 10% | capped, extrapolated |
| 2,500 | 7% | capped, extrapolated |

The analysis used 5,408 typists. Capping lowers the standard error at 285 characters from 10.1% to 7.1%. Error shrinks with length to the power -.45, which gives a standard error of 3.7% at 1,200 characters and 2.7% at 2,500. Split-half reliability at 285 characters is .93 for speed and .60 for error rate; about 1,100 characters are needed for .85. There was no warm-up gain beyond the first sentence. The data comes from one sitting, so noise between days will be larger and the 10% limit is optimistic.

Source: the same dataset as F24, repeated-sentence analysis

Status: Not re-checked. The reviewer checked only the arithmetic, which is right. Basis: measured.

### How fast people progress and what they keep

#### F20. True plateaus are rare, but early speed does predict later speed

Plateaus appeared in 2 of 83 subjects, and both were removed from the 51 who were analysed. The learning curve is hyperbolic: Y = 216(X + 19) / (X + 148), where Y is words per 4 minutes and X is pages practised. Actual speed at 8 weeks and at 20 weeks correlates at r=.74, and West's review also calls early speed an excellent predictor (F08). Dips often mean that a new method is being learned (Gray & Lindstedt 2017, 10.1111/cogs.12412).

The first version said that early speed barely predicts the final level, citing a weak correlation with an extrapolated limit that no subject reached, and counted the plateaus as 2 of 51. Hiding personal forecasts may still be a product choice, but this study does not support it.

Source: Thurstone 1919, https://distantreader.org/stacks/trust/uc2/uc2_ark+=13960=t2k64cw88.txt

Status: Corrected. The reviewer refuted the main claim; the rarity of plateaus survives. Basis: read in a source.

#### F21. Realistic progress is about 20 gross WPM after roughly 9 to 25 hours, about 32 after 75, and about 38 to 40 after a school year

| Practice | Gross WPM | Origin |
|---|---|---|
| 52 days of 10 minutes (8.7 h), children | 19.7 | Hall 1985, ED269130 |
| About 5 weeks | 20 to 25 | West 1962 |
| School quarter 1 | 22.7 to 24.3 | Ruddle, both groups |
| School quarter 2 | 31.6 to 33.0 | Ruddle, both groups |
| School quarter 3 | 37.9 to 38.4 | Ruddle, both groups |
| School quarter 4 | 39.6 to 40.2 | Ruddle, both groups |
| Year 1, about 200 h | median 38 | West 1983 norms, cited by Gentner |
| Year 2, about 400 h | 44 | West 1983 norms, cited by Gentner |
| End of business school, about 600 h | 56 | West 1983 norms, cited by Gentner |

A school quarter is taken as about 37 hours (9 weeks of 5 lessons of 50 minutes), which is our estimate. The 200 hours for year 1 are Gentner's estimate. The children's result came with 5.96 errors on a 46-word test. Adults in F05 typed new text at 14.4 WPM after 14 hours. These are old class averages and medians with a wide spread between people.

Source: Gentner, https://archive.org/download/DTIC_ADA142865/DTIC_ADA142865_djvu.txt ; https://files.eric.ed.gov/fulltext/ED033229.pdf ; https://files.eric.ed.gov/fulltext/ED018630.pdf

Status: Confirmed. In Gentner's report the page scan reads 56, while its text layer wrongly says 36. Basis: read in a source.

#### F22. In one study of children, those who had reached 20 WPM mostly kept or gained speed two years later; 20 WPM as a threshold is a hypothesis

This is a master's thesis on 132 children tested in grades 5 and 7 by their own teacher, so growth includes growing up. Of these, 107 were at or above 20 WPM and 25 below. Nearly all of the first group kept or gained speed (mean +13). In the second group 12 of 25 lost speed (median +1), and 8 of 11 lost speed when they typed 2 hours a week or less.

| Weekly typing | Gain (WPM) |
|---|---|
| 0 to 2 h | 4.4 |
| 2 to 5 h | 12.2 |
| 5 to 10 h | 14.0 |
| 10 to 15 h | 15.1 |
| Over 15 h | 18.6 |

The data is correlational. The threshold is only the point where t-tests on very small speed bands become significant, and paired results were tested as independent groups. Above it the mean gain is flat (13.7, 13.3, 13.2). The first version presented 20 WPM as the level after which the skill survives.

A separate study of 38 typists (Hagman 1979) looked at breaks of 14 or more days. Speed fell by 12% and errors rose by 86%. Practising for 25 minutes restored 28% of the lost speed, and about 1.5 hours regained the standard.

Source: https://files.eric.ed.gov/fulltext/ED499927.pdf ; https://files.eric.ed.gov/fulltext/ED173659.pdf

Status: Corrected. The Hagman figures were confirmed. Basis: read in a source.

### Review scheduling

#### F35. Duolingo's half-life regression paper does not show that it improves learning; its well-known +12% is a comparison with an earlier faulty version

The model is p = 2^(-delta/h), with h = 2^(theta.x). Experiment I (about 1 million students, 6 weeks) compared it with the old Leitner system: any activity +.3% and lessons +.3%, both not significant, and practice sessions -7.3%, significant. Experiment II (3.3 million, 2 weeks) compared it with a previous overfitted version and found +12.0% daily return. The reviewer lists the three Experiment II values as +12.0, +1.7 and +9.5, all significant. The metric is return the next day, not knowledge.

Source: Table 4 and sections 4.3-4.4, https://aclanthology.org/P16-1174.pdf

Status: Confirmed. Basis: read in a source.

#### F36. Half-life regression predicts recall worse than simply using each user's average

The benchmark covers 9,999 users and 349.9 million reviews. Lower log loss is better.

| Model | Log loss |
|---|---|
| Half-life regression | .4694 |
| User average | .3945 |
| FSRS-6 | .3460 |
| FSRS-7 | .3401 |

This is flashcard data, not typing.

Source: README of https://github.com/open-spaced-repetition/srs-benchmark

Status: Confirmed. Basis: read in a source.

### Motivation and game mechanics

#### F37. Duolingo's notification and streak experiments show small gains in return rate and publish no learning outcome

- Notification selection: daily users +.5%, lessons +.4%, new users returning on day 1 +2.2% and on day 7 +2.0%, existing users +.2%, not significant (KDD 2020, Table 8).
- Streak animation: +1.7% day-7 retention.
- Two streak freezes: +.38% daily users.
- Streak separated from the daily goal: +40% streaks of 7 days or more, +3.3% day-14 retention, fewer daily goals reached.
- Streak wager: +14% day-7 retention.
- Weekend amulet: +4% return a week later and 5% fewer lost streaks.

Source: https://research.duolingo.com/papers/yancey.kdd20.pdf ; https://blog.duolingo.com/how-duolingo-streak-builds-habit/ ; https://blog.duolingo.com/improving-the-streak ; https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals

Status: Confirmed for the blog figures. The reviewer did not open the KDD table. Basis: read in a source.

#### F38. Broken streaks reduce engagement compared with intact ones; slack and repair protect it, and one missed day does not hurt habit formation

In seven studies an intact logged streak led to more engagement than a broken one regardless of real behaviour. The effect was worse with self-blame and weaker when the streak could be repaired (Silverman & Barasch 2023). The abstract compares intact with broken streaks, not either of them with no streak display. An emergency reserve increases persistence (Sharif & Shu 2017, 10.1509/jmr.15.0231). A habit takes 18 to 254 days to form, and a single miss had no material effect (Lally 2010, 10.1002/ejsp.674); medians are 59 to 66 days (Singh 2024, PMC11641623). A qualitative forum study counted 336 mentions of reduced learning and 487 of poor well-being, and describes one user who quit after losing a 110-day streak (arXiv 2203.16175).

Source: https://doi.org/10.1093/jcr/ucac029 and the references above

Status: Confirmed. The reviewer cites only the Silverman & Barasch and Lally papers. Basis: read in a source.

#### F39. Rewards for volume raise quantity, not quality, and tend to lower intrinsic motivation; informational feedback raises it

Across 128 studies (Deci, Koestner & Ryan 1999), the effect on intrinsic motivation is d=-.40 for engagement-contingent rewards, -.36 for completion, -.28 for performance and +.33 for positive informational feedback. In a second meta-analysis (k=183, N=212,468; Cerasoli 2014, 10.1037/a0035661) intrinsic motivation predicts quality and incentives predict quantity; its authors also say that the two are not necessarily opposed. Constant measurement increases amount but lowers enjoyment (Etkin 2016, 10.1093/jcr/ucv095). A gamification meta-analysis gives g=.49 for cognitive, .36 for motivational and .25 for behavioural outcomes, the last two unstable in rigorous studies (Sailer & Homner 2020, 10.1007/s10648-019-09498-w).

Source: https://doi.org/10.1037/0033-2909.125.6.627 and the references above

Status: Confirmed. The reviewer added the caveat from Cerasoli. Basis: read in a source.

#### F40. Badges, leaderboards, competitions and points are the elements most often named in studies with negative effects

This comes from a mapping of 87 papers that report negative effects (Almeida 2022). Duolingo's own post says that total time was skewed by very active learners and mentions grinding for points. It does not say that points raised time without learning. Duolingo keeps leaderboards, raised the points given on its main path, and cites a study in which completed lessons best predicted gains. The half weight that its replacement metric gives to minutes off the path appears only in an image. The first version said that Duolingo itself saw points inflate time without learning, which overstates the post.

Source: https://doi.org/10.1016/j.infsof.2022.107142 ; https://blog.duolingo.com/time-spent-learning-well

Status: Corrected. Basis: read in a source.

#### F41. Duolingo is retiring hearts, on the grounds that charging for mistakes was not the best support for learning

The post is dated 3 July 2025. Each mistake had cost free learners one heart, and beginners were twice as likely to run out in the middle of a lesson. The replacement, called energy, charges per exercise. The post asserts that Duolingo's own data shows more learners completing lessons with it, but gives no published experiment.

Source: https://blog.duolingo.com/duolingo-energy/

Status: Confirmed. Basis: read in a source.

#### F42. The research found no independent evidence that Duolingo's design teaches better than a less gamified app

A direct comparison with Babbel (N=59, 8 weeks of Turkish) found no significant difference in gains, and study time correlated more strongly with scores for Babbel (Kessler, Loewen & Gonulal 2025). A systematic review kept 35 of 367 records, mostly about design and with non-probability samples, with little on learning outcomes (Shortt et al. 2023).

Source: https://eric.ed.gov/?id=EJ1473885 ; https://eric.ed.gov/?id=EJ1386218

Status: Not re-checked. Basis: read in a source, abstracts only.

#### F23. The studies found suggest that finger-coloured keys and game wrapping do not improve typing by themselves

Colour-coded keyboards gave no gain in speed or accuracy (Wallace 2000). With 18 learning-disabled students over 7 hours, games equalled drill on skill, and the game format reduced continuing motivation (EJ421491). A gamified course reached 25 against 15 WPM in 3 weeks (difference 6.67, CI .22 to 13.12), but that group also spent more time, so the cause is unclear.

Source: https://eric.ed.gov/?id=ED443389 ; https://eric.ed.gov/?id=EJ421491 ; https://open.uct.ac.za/server/api/core/bitstreams/3ec6bd53-aabf-4375-ace5-fc14b917e6ff/content

Status: Not re-checked. Basis: read in a source.

### Existing tutors and licences

#### F43. The research judged keybr's adaptive engine the best existing one, but it ignores accuracy, uses one target for all keys and does not handle uncertainty

- `guided.ts:47` starts with 6 letters. Lines 72-92 unlock a letter when the best-ever confidence of every key is at least 1; `recoverKeys` is off by default (`settings.ts:22`). Lines 96-102 train exactly the one weakest key.
- `target.ts:22` defines confidence as target time divided by own time. `settings.ts:60` sets a uniform 175 characters per minute (35 WPM), and line 61 a daily goal of 30 minutes.
- `keystats.ts:109` uses a moving average with alpha .1 and no shrinkage.
- In the text input settings, lines 40-41, `stopOnError` and `forgiveErrors` are both true.
- `learningrate.ts:73-91` extrapolates polynomials to predict the lessons left.

Source: aradzie/keybr.com@05a37bc packages/keybr-lesson/lib/{guided,target,settings,learningrate}.ts, packages/keybr-result/lib/keystats.ts, packages/keybr-textinput/lib/settings.ts

Status: Not re-checked. Only the licence was verified. Basis: read in a source.

#### F44. keyflow's weak-key logic, WPM count and rewards contradict the evidence; its curriculum breadth can be kept, its rules cannot

All line numbers refer to `index.html`.

- 540-542: a key is weak when its lifetime error rate is over 2%, after 6 to 8 attempts according to the research; the reviewer read 8.
- 768 and 780: Backspace does not take back a counted correct character, so retyping it counts twice in WPM.
- 871: lesson length is 150 to 240, from the last accuracy.
- 876: stars at 92% and 97%.
- 882-892: drills of the form "ab ba aab".
- 513-515: the streak restarts at 1 after one missed day.
- 532-534: points from characters and WPM.
- 1027: advice to reach 97% accuracy or more and ignore speed.
- 1034: a repeatable, announced one-minute benchmark.

Source: Dinoopdas/keyflow@ead5bc2 index.html, lines above

Status: Confirmed. The reviewer read lines 513-515, 533, 540-542, 768, 780, 871-872 and 876. Basis: read in a source.

#### F45. The weakness engine of khangtu22's touch-typing-tutor marks almost every key as weak over time

- `js/weakness-engine.js:26` needs 5 attempts. Line 50 marks a key weak if accuracy is below 94% or if it has 2 or more errors in absolute terms, which every used key reaches. Lines 54-60 take the top three or fall back to p, q and b. Lines 77-103 build random pseudo-words. Lines 165-196 repeat mistyped words with a 98% goal.
- `js/mastery.js:14-36` requires 0 errors for a perfect result.
- `js/streak-challenge.js:54-66` resets the streak to 0 after a missed day.

The list of metrics is useful as an idea; the logic is not.

Source: khangtu22/touch-typing-tutor@daf19e7, files and lines above

Status: Confirmed. The reviewer checked the weak-key rule, the fallback, the perfect result and the streak reset. Basis: read in a source.

#### F46. Licences limit what can be reused

- keybr is AGPL-3.0 and keyflow is MIT.
- khangtu22/touch-typing-tutor has no licence, so its code and texts may not be copied.
- FrequencyWords has MIT code, but its word lists are CC BY-SA 4.0, with attribution and share-alike for derived lists.
- The Aalto keystroke dataset is free for research and non-commercial use with attribution.

The approved plan keeps both FrequencyWords and the Aalto data out of the app.

Source: licence fields of the three repositories in the GitHub API; README lines 24-26 of https://github.com/hermitdave/FrequencyWords ; https://userinterfaces.aalto.fi/136Mkeystrokes/

Status: Confirmed. Basis: read in a source.

## Parameters

Values marked "plan" are approved decisions. Values marked "proposal" come from the research and are not fixed by the plan. Constants measured on the Aalto dataset describe practised typists writing English in one sitting, so they are provisional. Before any of them enters `shared/params.json`, check it against the rule that Aalto data is not used in the app.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Default session length | about 12 | minutes | F06 | plan; sessions under 1 hour are untested |
| Weekly rhythm | 4 of 7 | days | F38 | plan; adjustable |
| Real text share | at least 70 | % | F27 | plan |
| Speed bursts | 4 of 30 | seconds | F08 | plan |
| Speed burst goal | +10%, at least +2 | WPM | F08 | proposal; the plan says a little above the usual speed |
| Keys at the start | 6 | letters | F32 | plan |
| Keys added at a time | 2 | letters | F17 | plan |
| Longest time on a stage | 35 | minutes | F05 | plan; the research first proposed 25 |
| Clean hits before the next pair | 25, in at least 3 letter pairs | hits | none | proposal, provisional |
| Speed needed for the next pair | at most 1.35 times the expected time | ratio | none | proposal, provisional; current and not best-ever |
| Errors allowed for the next pair | at most 8 | % first attempt | none | proposal, provisional |
| Announced dip after new keys | 20 to 35 | % | F17 | plan |
| Second placement line | above 20 | WPM | none | plan |
| Suggest everyday use | about 20 | WPM | F22 | plan; hypothesis |
| Ease the pace or drop the newest pair | below 92, in two blocks in a row | % first-attempt accuracy | none | proposal; never block the lesson |
| Cost of a corrected error | 8 (mean); 6 to 8 in messages | keystrokes | F24 | provisional; the reviewer's median is 6.5 |
| Pair shrinkage constant | 5 measured, 8 proposed | observations | F26 | provisional; the choice of 8 is caution, not evidence |
| Key shrinkage constant | 24 | observations | F26 | provisional; the metrics research uses 15 |
| Residual variance of ln(interval) | about .15 | ln units squared | F26 | provisional |
| Error-rate prior | 26 | expected errors | F25 | provisional |
| Usable interval, lower limit | 20 | ms | none | proposal |
| Usable interval, upper limit | the smaller of 5 times the own median and 2,000 | ms | F30 | proposal; the multiple is measured, the 2,000 is not |
| Half-life of the user's median | 300 | keystrokes | none | proposal |
| Half-life of a key effect | 150 | observations | none | proposal |
| Half-life of a pair effect | 40 | observations | none | proposal |
| Presses before a pair is reliable | about 20 | presses | F34 | plan, provisional |
| Rule for showing a slow pair | P(more than 10% slower) > .8 | probability | F34 | proposal, provisional |
| Attempts before a key is called error-prone | about 400 | attempts | F25 | proposal, provisional |
| Hesitation that brings a hint back | 2.5 times expected, or 1.5 s | ratio, seconds | F30 | proposal; the 1.5 s is not measured |
| Preview of upcoming text | at least 8 | characters | F18 | proposal |
| Untargeted share of slow pairs | 50, in turns of 2 weeks | % | F34 | plan; can be switched off |
| Smallest change reported | 10 | % | F28 | plan, provisional |
| Characters per measurement window | 1,200 | characters | F28 | provisional; proposed as about 200 on each of 6 days in 2 weeks |
| Pause cap in measurements | 3 times the own median | ratio | F28 | provisional |
| Break before a refresher is offered | 14 or more | days | F22 | proposal; the refresher lasts 25 minutes |
| Points factor | 0 below 90, full from 97 | % first-attempt accuracy | none | plan |
| Daily limit for points | 60 | minutes | F06 | plan; also to protect the wrists |

The research proposed the following estimator for choosing the next drill. The plan does not fix it, and none of it was tested as a whole.

- A keystroke is usable if the previous character was correct, no modifier or dead key was involved, and the interval t is within the limits above.
- Let y = ln t, mu = ln(own median), and r = y - mu - ln(ratio), where the ratio depends on the movement class and speed band (F29).
- The key effect is h = S_k / (n_k + 24), where S_k is the sum of r over the n_k observations of the key. The pair effect is g = S_ab / (n_ab + 8), computed on r - h. Its variance is v = .15 / (n_ab + 8).
- The error rate is p = p_pop x rho x (26 + E_obs) / (26 + E_exp), where p_pop is the population rate for the key, rho is the user's errors divided by the expected errors, and E_obs and E_exp are observed and expected errors.
- The cost of a pair is C = exp(mu + ln(ratio) + h + g + .075) x (1 + 8p), in milliseconds. The target T uses the same formula with h = g = 0, the class ratios of the next speed band, and a time multiplied by .9.
- The gain is G = 1000 x f x max(0, C' - T), in ms per 1,000 characters. Here f is the frequency of the pair in the typing language, and C' uses a random draw of g from Normal(g, v), so that uncertain pairs get explored.
- A word's weight is frequency^.5 x (.2 + average relative G of its pairs) x .5^(times seen in the last 3 blocks). Only unlocked letters are used, with 2 to 3 target pairs per block and at most 3 times their natural frequency.
- A pair not seen for 14 days gets a wide variance again.

The research also proposed these acceptance checks for the engine:

- For a synthetic user without weaknesses, at most 1% of pairs are flagged after 7,500 characters.
- A pair that is 40% slower is flagged by 20 observations in at least 85% of runs.
- With the same true speed in two windows, the app reports no measurable change in at least 95% of runs.
- A script that types only wrong characters still reaches the summary.
- Backspace and retyping never raise WPM.
- 10,000 generated characters contain at least 70% natural text.

## Options discarded

- Weak-key drills as the core of the course. The apparent weakest keys are mostly noise, the possible gain is small, and the one randomised test found no benefit. (F11, F25, F27)
- Pseudo-words and repeating mistyped words. The classroom review finds nonsense and repetition useless for accuracy. (F08)
- Accuracy gates of 97 to 98% and bonuses for perfect lessons. Demanding perfect copy does not reduce errors. (F08)
- Blocking on errors by default. No reliable effect was found either way, and the research argued that it breaks key overlap. It remains an option. (F12)
- The classic home-row order as the default. It gives very few real words at first. It remains an option, because no order is proven better. (F08, F32)
- Unlocking letters on the best-ever result, as keybr does. The research preferred the current smoothed time. (F43)
- One target speed for all keys. Expected time depends on the kind of movement. (F29)
- Half-life regression or FSRS for scheduling letters. The evidence is about return rate or flashcards, and common pairs come back in every text anyway. (F35, F36)
- Neural models for choosing drills. The research judged the possible gain of 3 to 5% too small to justify them. (F27)
- Daily streaks that break after one missed day. A broken streak lowers engagement, while one missed day does not hurt the habit. (F38)
- Hearts, energy or lives. Errors should not be charged for, and they are data that the app needs. (F41)
- Points for speed, wagers, guilt messages and paid streak repair. Contingent rewards tend to lower intrinsic motivation. (F39)
- Showing the best result, or one repeatable test, as the measure of progress. A repeated text overstates skill. (F05, F08)
- A personal forecast such as the lessons left. This is a product choice; the correlation first cited for it does not support it. (F20)
- Claims about sleep, micro-breaks or reduced feedback. The evidence does not support them. (F07, F15)
- Quizzes on key positions. Even experts have incomplete explicit knowledge of where keys are. (F13)
- A long warm-up. No gain was seen beyond the first sentence. (F28)

## Risks and open points

- Targeting slow pairs may not work at all. The holdout can tell, but a 5% effect needs 9 to 11 user-cycles, about 20 weeks for one user, and Battuta collects no telemetry. Learners who switch the holdout off add no evidence. (F11, F34)
- The 3 to 5% ceiling was not re-checked and should be repeated on Battuta's own logs, from exports that people choose to share. (F27)
- Every measured constant comes from one sitting of self-selected, mostly experienced people typing English on QWERTY. Beginners and Italian text may differ, and noise between days is unknown. (F24, F26, F28, F29)
- No Italian keystroke dataset and no Italian text difficulty model were found. (F19, F31)
- With the Aalto tables excluded, the drill estimator lacks its class ratios and per-key error rates. How to fill them without that data is not settled. (F29, F31, F46)
- The generated letter order has no learning evidence, and its first letters leave most home keys untrained, so resting-position habits may suffer. The course structure should allow the two orders to be compared. (F08, F32)
- The advice on looking at the keys joins two non-randomised studies that disagree, through an inference about their audiences. (F09, F10)
- Exercises that keep the eyes on the screen rest on one small study, and the effect weakened on new text. (F05)
- For people already at 40 to 60 WPM, no study found shows how long recovery takes on new text. (F05)
- The 20 WPM threshold is a hypothesis. (F22)
- A web app cannot detect glances at the keyboard. The test with covered hands is only a proxy.
- No controlled study was found on sessions under 1 hour for adults, fading an on-screen keyboard, hearts or energy in learning apps, or stopping on errors in modern software. Rules on these points are inference.
- Most direct evidence on typing instruction dates from 1919 to 1980, with typewriters, small samples and school classes.
- The points scale rewards volume, weighted by accuracy, which sits uneasily with F39. Watch whether it changes how people practise.
- Two planned features touch practices that the classroom review advises against: a game about keeping a rhythm, and a sentence repeated once a month. The repeated sentence should not be read as a measure of progress. (F05, F08)
- Honest messages, such as no measurable change yet or a dip after new keys, may lead some people to leave. Drop-out should be watched separately from learning. (F06)
- Progress statistics of active users look better than reality, because those who quit are missing. Report the number of people behind each figure.
- Learners with dyslexia may need different settings. The one study found that includes them shows different effects. (F17)
