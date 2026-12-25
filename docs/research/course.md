# A thousand people take the course

Does everybody get to the end? How long does it take, and is anybody bored, stuck, or paid for nothing? Nobody has lived a year with Battuta yet, so we let made-up people do it.

**These numbers are simulated.** They come from the real functions of the app: course, texts, path, points, streak, shop, ranks. The people are invented: how fast they learn, how often they slip and when they practise are guesses, guided by [learning](learning.md). The tables say what the rules of the course do to such people. They do not say how fast you will learn.

`LEARNERS=1000 pnpm --filter @battuta/web learners` prints the tables again, in a few hours: start with 20. The people are in `web/src/learners/people.ts`: six paces, four degrees of care, six weeks, both languages, eight keyboards. One in seven has a weak finger, and one in five of the beginners tries to jump ahead.

## What we learnt, and what we changed

- **Nobody is stuck any more.** Of 1,000 people, 882 finish within a year. The other 118 are still on their way, at 57% of the path at least: most have five minutes a day or only Sundays. Before, careless people stayed before a challenge for ever, one of them for 6,445 tries. In these tables every lost try asks for 2 letters out of 100 less, and nobody needs more than 9. Since then it goes faster, 90, 88, 84, 78, and some of the made-up people have a whole weak hand: the tables are from before.
- **The path takes 26 to 30 hours** to whoever begins from zero, 10 to 13 of them for the alphabet. With 15 minutes a day that is 55 days for the alphabet and four and a half months for the end. With 45 minutes on Sundays it is most of a year.
- **Whoever can already type** is through in about two hours, by jumping.
- **Precision needs no perfection.** Tests used to count from 95 letters right out of 100. In a trial with 96 people, 15 who took them never had a rank. Real people under 25 words a minute miss 4.4 letters in 100 ([learning](learning.md)), so many of them would have met the same wall. Tests now count from 92. Of the very careless, who miss 9 letters in 100, 41 out of 149 still never have a rank.
- **The first thing of the shop comes on day 1 to 4, the points for the dearest after three months** for somebody typical. Fast people get there in two weeks: points count letters, and they type more of them. The dearest thing cost 25,000 points then and costs 50,000 now, because an eager person had 159,000 after sixty days. On the same curve that takes somebody typical about five months.
- **Sentences hardly ever come back.** Walking the Italian path once, from 60 to 200 letters a minute, 3% of the sentences came twice; it was 30% before a text looked at the past runs. From 250 to 350 letters a minute it is 27%, and it was 44%: there the sentences are not enough.

## Still to watch

- A stop of new keys says one minute, and lasts 1.7 in this simulation. It depends on our guess that a new key takes two and a half times as long. Real runs will tell.
- The very careless get 6 reviews in 100 texts, and with a weak finger up to 21. If real people find that heavy, `review.under` is the number to lower.
- One rank in five is a step lower than the real speed at the end of a season, because a rank needs two tests out of three.

## The tables

The number in each cell is the one of the middle person of the group.

### How fast they learn

|  | people | finished in a year | hours to the alphabet | hours to the end | points in a week | in a month | in a year | level after a year | day of the first thing | day of the dearest |
| --- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| quick | 170 | 143 | 10.4 | 25.8 | 1,237 | 8,457 | 274,801 | 52 | 2 | 67 |
| slow | 166 | 141 | 11.4 | 28.2 | 755 | 4,373 | 146,415 | 38 | 3 | 103 |
| types already | 186 | 178 | 0.5 | 2.0 | 9,325 | 38,401 | 466,303 | 68 | 1 | 19 |
| typical | 146 | 126 | 10.6 | 26.7 | 975 | 6,031 | 196,772 | 44 | 3 | 87 |
| very fast | 176 | 172 | 0.4 | 2.4 | 14,875 | 60,473 | 739,122 | 85 | 1 | 12 |
| very slow | 156 | 122 | 12.9 | 29.9 | 545 | 2,956 | 89,814 | 29 | 4 | 145 |

### How careful they are

|  | people | one, two, three stars % | reviews in 100 texts | challenges won at once % | most tries | tests that count % | tested, never a rank |
| --- | --: | --: | --: | --: | --: | --: | --: |
| careless | 270 | 34, 47, 19 | 1.2 | 25 | 7 | 76 | 0 |
| normal | 428 | 14, 40, 47 | 0.1 | 86 | 5 | 99 | 0 |
| precise | 153 | 2, 41, 57 | 0.0 | 100 | 2 | 100 | 0 |
| very careless | 149 | 44, 54, 2 | 6.2 | 6 | 9 | 10 | 41 |

### When they practise

Only those who begin from zero.

|  | people | finished in a year | days to the alphabet | days to the end |
| --- | --: | --: | --: | --: |
| 12 minutes on working days | 107 | 95 | 96 | 229 |
| 15 minutes a day | 123 | 123 | 55 | 139 |
| 20 minutes, three days a week | 117 | 111 | 94 | 241 |
| 40 minutes a day | 94 | 94 | 20 | 49 |
| 45 minutes on Sundays | 91 | 60 | 133 | 308 |
| 5 minutes a day | 106 | 49 | 145 | 318 |

### All together

- people: 1000, finished 882, least along 0.57
- challenges that took 2, 4, 6 tries or more, %: 38, 9, 2
- never a rank: 41 of 999
- steps between the rank given and the real one: -3: 0%, -2: 2%, -1: 21%, 0: 62%, 1: 14%, 2: 0%, 3: 0% of 3207
- how long a text lasts, for each minute promised: keys 1.73, echo 1.12, combos 0.93, beat 0.89, rain 0.96, challenge 0.96, mix 1.02, review 0.93, words 0.92, sentences 0.97, sprint 1.00, hard 1.00, text 0.99
- new keys in 1,000 characters: keys 805, echo 3, combos 218, beat 18, rain 113, challenge 63, mix 251, words 139, sentences 69, hard 3
- characters that nobody taught: none
