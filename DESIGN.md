# Design

The look of Battuta, for whoever adds a page or changes one. The words are in [PRODUCT.md](PRODUCT.md); the values live in `web/src/look/`.

## The idea

A ball bounces along the words, as in karaoke, and climbs a flight of steps. The steps lean like the columns of a keyboard. That is all there is: flat leaning shapes, one ball, big words. It should feel like a game, and be clear to somebody who has never seen it.

Two questions decide every change: **is it clearer? is it more of a game?** A change that answers only one of them is not finished.

## One meaning for each color

| Token | Meaning | Where |
| --- | --- | --- |
| `--done`, ink | done, decided, already yours | steps behind, letters typed, the choice that is on |
| `--strike`, white | strike here, now | the step of today, the line to type, every field to write in |
| `--later`, a darker ground | still to come, not chosen | steps ahead, the choices that are off |
| `--you`, petrol | you | the ball, your hands, your row, what you have just won |
| `.sun`, yellow | the end of a stop | that page only |
| `--wrong`, red | a wrong letter | nothing else, ever |

- The ground is a color, never white, gray or black: `sky`, `pink`, `mint`, `lilac`, `lime`. On the path each unit has its own. Other pages keep one: velocity takes the unit's, challenges `pink`, free practice `mint`, shop `lime`, own progress `sky`, settings and account `lilac`, administration `sky`.
- One white thing on a page, with one petrol button in it: the space bar presses it. If a page seems to need two, one of them is not for now.
- Light and dark are both designed: every token has two values in `theme.css`.
- The emblems of the ranks are the only thing with colors of its own, whatever set of colors somebody wears. Those colors appear nowhere else, and none of them is red.
- Text has a contrast of 4.5 at least, the text to type 7.

### Sets of colors

The shop sells other values for the same tokens, one file for each set in `web/src/look/colours/`; `plain.css` is what everybody has. A set is a place, taken from a picture of something real, and every token keeps its meaning: white stays white, you stay petrol, the end of a stop stays yellow. Nothing in it is red, in the dark either: a poppy is orange, a grapefruit pink.

- Use the tokens, never a color of your own: a page that does is right in all the sets. A color between two of them is a `color-mix`.
- `colours.test.ts` checks every set, light and dark: what has to be read, what has to be told apart, what must not be red, and the five grounds for people who do not see red or green.
- `/look/colours`, during development, shows them all on small pages.
- To show a set that is not worn, put `{@attach inColours("colours.frost")}` around a `.battuta` with its ground.

## Shapes

- One shape: a parallelogram that leans by 5 parts every 12, as the rows of a keyboard are shifted (`--lean`, 22.62 degrees). It is always flat: no outlines, shadows, gradients, rounded corners, textures.
- Words inside a leaning box stand up one by one, so that the lines follow the slope: `Upright`.
- Steps stand on the bottom edge of the window. What leans needs room at its left, for its top corner.
- The ball is the only circle. A star is the only prize. Nothing decorates.
- Pictures are drawn by us, in SVG, with the same flat fills. No icon sets, no emoji.

## Ranks

The emblem of a rank is a metronome, drawn with the slope of the steps. Three things say where somebody is, and none of them needs a legend:

- **the outline is the rank**: a low wedge, then taller, on a base, then with one, two, three, four pairs of blades that become a crown. It is enough by itself, in one color and 28 pixels wide;
- **the color is the rank too**, from cold to hot: slate, green, blue, indigo, violet, pink, orange. From Vivace on, some blades keep the color of the rank before;
- **the white blocks on the arm are the division**: one, two, three.

Prestissimo has no divisions. It is white, wears the colors of the climb, and the ball stands at its top: you have arrived. The name of the rank stands next to its emblem.

The gaps between its parts have the ground of the page, and go on around it: on a step, or on a petrol row, nothing of it is lost. So it needs nothing from who uses it. A new division falls down the arm onto the others; a new rank is built from the ground up, and its arm swings once.

## Type

Atkinson Hyperlegible Next, one file from 300 to 800, and a second one with the letters beyond Western Europe, only for whoever meets one. Body 500 at 1.25rem or more, titles 800 with tight spacing (`-0.03em`) and a line height of 1. Sizes grow with the window through `--d`, one design pixel, and never go under 1rem. Sentence case everywhere. No capitals for labels, no small gray text, no monospace except for code.

## Layout

- A page fills the window. The header is 4.5rem high; the title stands top left, large, and says something (`31 parole al minuto`, not `Statistiche`); below it at most two sentences. Then the thing itself, as large as it can be.
- Everything lines up on the left at `--margin`. Nothing is centered, except the one line under the text to type.
- No cards, no boxes around things, no columns of equal tiles, no lines between rows. Space separates, size orders.
- Lists are rows with one large thing at the left and at most one action at the right.
- It works from 320 to 2560 pixels, with a zoom of 400%, and in a low window (1280 by 640).
- What is pressed is at least 44 pixels wide and high where fingers press: `--finger`, in `base.css`.
- On a phone people look round, and are told that a keyboard is needed only where they would type. `keyboard.here` in `look/keyboard.svelte.ts` knows if there is one: the first real key says so.

## Numbers

- A number is large, with its unit in words next to it: `4 giorni di fila`, never an icon and a digit.
- Only numbers that somebody can act on. Never a legend: if a drawing needs one, draw it differently or write the number.
- Never put data in the shape or in the weight of letters.
- When there is too little data, say how much is missing: `Ancora 2 esercizi`.

## Motion

- The ball jumps in a parabola (620 ms; 360 for a hop, and for each of many in a row) when something has moved forward, and beats with the tempo of the rank while it waits, four times. It squashes a little when it lands. The page stands still for 160 ms before a jump, no longer: `SEEN`, `JUMP` and `HOP` in `web/src/look/stairs.ts` are the only times to use.
- Things change color when the ball touches them, and a bar fills then too. A number that grows gives one pop (180 ms).
- A step that grows uncovers words that are already as large as they will be: no letter changes size, or line, during a jump.
- Before a race the ball lands once on each of the three numbers, and the last time on the first letter.
- Nothing else moves by itself: no fades of whole sections, no parallax, no confetti. While somebody types nothing moves but the ball and the line.
- With reduced motion everything is already where it has to arrive.
- A trail and a celebration are bought or won, and are the only exceptions. A trail lasts as long as the jump and goes away; there is none while somebody types. A celebration takes the place of the hand after three stars: at most two seconds, then it stays still, and a key ends it. With reduced motion there is a still picture of each.

## Sounds

Silence is how the app begins. Whoever wants them switches on, one by one, the sound of the keys, of a mistake, of the end of a stop.

- A sound never says anything that is not on the screen too.
- Everything is worked out in `web/src/look/sounds/`, without files. Pages call the functions of `web/src/state/sounds.ts`, whatever is on: they know what the person chose.
- Every voice of the keys is as loud as the others, by the scale for loudness of the broadcasters (ITU-R BS.1770). A new one is measured by the tests, and has to be heard ten minutes long before it is finished: `/look/sounds`, in `pnpm dev`, plays all of them.
- A key is heard as it goes down. Two strikes in a row are never the same.
- Whatever has notes stays on C, D, E, G and A, so that the end of a stop goes with the keys before it.
- Whoever switches a sound on, or changes the volume, hears it at once.
- A mistake is low and short, not a buzzer. The end of a stop has one note for each star, each on a jump of the ball. A new level or a new rank sounds one jump later, with its words or its emblem.
- A race has one note for whoever arrives, and all three for the first one.
- Whoever leaves the page of an end leaves its sound there.

## Words

People read them in the middle of a game. Few and plain, like the signs in a railway station.

1. **One fact, one sentence**: who, does, what. A page that works without a text does not have it.
2. **The word that people use**: `log`, `password`, `link`, `indirizzo IP`. Not a description of it.
3. **Nothing after the fact.** No comfort, no moral, no reason that nobody asked for, no second sentence that says the first one again.
4. **No figures of speech.** Fingers do not go home, letters do not run away, a book is not already yours. No `not this but that`, no groups of three for the rhythm, no riddles.
5. **A colon comes before a value, a list or an example.** Two sentences are two sentences.
6. **Short.** A title has at most five words, a button four after `Premi spazio per`, everything else about fourteen. Never more than two sentences together, except on the page about privacy and in the guides for whoever installs.
7. **Praise only what was measured**: `62 lettere giuste su 64`. No `Fantastico!`, no guilt, no urgency.
8. **An error says what is wrong, then what to do.** It does not apologize.
9. **One thing, one name**, everywhere. The same action has the same words.
10. Italian is written first, English is written again and not translated. English is American, as in the texts to type, and uses contractions: `can’t`, `doesn’t`. Neither assumes that somebody is a man or a woman. Apostrophes and quotes are curved (`’`, `“ ”`) in the interface, straight only in the texts to type.

| Not this | This |
| --- | --- |
| Più è vicino a 1, più il ritmo è regolare. Racconta come scrivi, non è un voto. | Più è vicino a 1, più il ritmo è regolare. |
| Durano 2 volte una lettera. Il dito parte da casa sua, e dopo il segno ci torna. | Un segno ti costa il tempo di 2 lettere. |
| Hai finito tutte le 70 unità: da qui scegli tu. Puoi seguire più di un ramo, e ognuno ricorda dove sei. | Hai finito il percorso. Scegli come continuare. |
| Per cominciare serve il codice che il server ha scritto per te. Questo comando lo mostra: è dopo la parola “token”. | Cerca il token nei log del container: |
| Qualche lettera è sfuggita, capita. Più avanti trovi un ripasso fatto apposta. | Hai sbagliato qualche lettera. Tra poco le ripassi. |
| 12% del libro è già tuo | Hai scritto il 12% del libro |

| Italian | English | What it is |
| --- | --- | --- |
| tappa | stop | one exercise of the path |
| unità, sezione | unit, section | a group of stops, a group of units |
| ramo | branch | a path after the last unit |
| sfida | challenge | the test at the end of a unit or section; `sfida extra` and `sfida della settimana` win a pause |
| sfida a distanza, gara | one-to-one challenge, race | the same text against somebody: when they like, or all together |
| esercizio | exercise | anything that was typed, in the pages about progress |
| test di velocità | speed test | the free one |
| prova ufficiale | official test | the one that gives a rank |
| punti, livello | points, level | how much somebody has practiced |
| grado, stagione | rank, season | how quick somebody is, in a quarter of the year |
| giorni di fila, pausa | days in a row, pause | never `serie` or `streak`; a pause saves a day |
| pallina | ball | the person, in the game |
| lettere giuste su 100 | letters right out of 100 | never a percentage, never `precisione al primo colpo` |
| continua | continue | never `go on` |
| titolare, admin | owner, admin | who installed it, and who helps |
| i tuoi testi | your texts | what somebody has added in `Libero` |
| riga centrale, lineetta in rilievo | home row, small bump | on the keyboard |
| cancella, annulla | delete or remove, cancel | in Italian never `togli`, `rimuovi`, `elimina`; in English never `erase` |
| attiva, disattiva | switch on, switch off | a setting |
| entra, esci, scollega | sign in, sign out | an account; `entra` and `esci` for the leaderboards too |
| offline | offline | never `senza rete` |

## Parts

In `web/src/look/`. Use them before you draw something new, and extend them rather than copying them.

| Part | What it is |
| --- | --- |
| `Page` | in `web/src/app/`: ground, header, title, two sentences, and what the page is about |
| `Parts` | in `web/src/app/` too: the names of the parts of a page that would be too long, each with an address. The ball rests on the open one |
| `Out` | in `web/src/app/` too: the whole page where there is nothing. The white step is the way back, the others are the other sections. No page ends without a button |
| `Stairs` | the steps, their jumps and the ball. With `climb` the ball touches every step on its way. The words in `.told`, in the same `main`, are never crossed: where they stand, the steps go up later |
| `Ball` | you: it waits, jumps, grows with the points |
| `Disc` | a ball that stays still, of any size and look: in a lesson, beside a name, in the shop |
| `Metronome` | you, on the road: the path as keys on a winding road, for whoever prefers it to the steps |
| `SpaceBar` | the one button of a page, pressed by the space bar too. Its label begins with `Premi spazio per`: a phone reads `Tocca per` in its place |
| `Stars` | three stars, won or not |
| `Upright` | words that stand up in a leaning box |
| `HighFive` | the hand at the end of a perfect stop |
| `Party` | the celebration that the person wears, with the ball and its points. It stands behind the white step |
| `TrailShow`, `PartyShow` | a trail, or a celebration, that is not worn yet: a still picture, played once when `turn` grows |
| `Way` | how far the text, or the time, has gone |
| `Hands` | the hands on the keyboard of the person, without the fingers that they do not use, with the keys met so far. `/look/hands` shows every keyboard, while developing; `?out=0,1` takes fingers out |
| `Keypad` | one hand on the digits of the keypad, for whoever has chosen it. It takes the place of `Hands` while a digit is wanted |
| `Fingers` | two hands where each finger is a checkbox, to say which ones somebody uses |
| `Emblem` | a rank and its division. With `from`, what is new is built before the eyes. `/look/emblems` shows all of them, while developing |
| `Field` | a white band to write in, with its label above and its error below |
| `Choice` | a few leaning blocks: the one that is on is ink and stands taller, and the ball hops there while somebody chooses. With `shown`, what each answer looks like stands beside it |
| `Toggle` | yes or no, as two blocks before their words |
| `Flight` | in `web/src/pages/path/`: a low flight of steps with its name above, for the whole path and for the branches |
| `Rows` | a list, with one large thing for each row, and yours in petrol |
| `TextButton` | an underlined word, for everything that is not the main thing to do |
| `Name` | somebody as the others see them: ball, name, title, plate, and what the row says at its end |
| `Plate` | what stands behind a name; it can fill any row |
| `Ask` | that word, and then a question in its place, before something that cannot be undone |

`pnpm dev` shows all of them, in every state, at `/look`.

### Trails and celebrations

Each is a file in `trails/` or `parties/`, named as in the shop, and only who wears it downloads it. It draws nothing by itself: it is a function that says, for a moment, where some flat pieces are (`scene/pieces.ts`), always the same number of them in the same order. Only their transform and opacity change. Lengths are in design pixels. Where the last moment does not say what it is, `best` names the one for whoever wants nothing to move. `/look/trails` plays all of them; its view `film` puts a picture every 40 ms side by side, which is how to judge the timing.

A field that is wrong gets a thick edge of ink and a sentence, never red. The first wrong one takes the focus.

## Balls and metronomes of the shop

One file for each, `web/public/looks/<id>.svg`, named after its id in the shop. `Disc` and `Metronome` take a part out of it with `use`, so that it wears the colors of the page and nobody downloads what nobody wears. `/look/balls` shows all of them.

- A ball is a disc of radius 50 around the middle, in the group `look`. A ring or a stalk may stick out by 15, the disc stays full.
- A metronome is 84 wide and 108 tall and stands on the middle of its lower edge. The group `arm` swings on a point 20 above the ground, only the pendulum hangs from the top; the group `stand` does not move and is petrol: it is yours.
- Two tones at least, and one of them in sight on each of the grounds, light, dark and yellow. Look at it at 24 pixels first.
- The points at the end of a stop stand on a petrol band across the foot of the ball, never on the drawing.
- One drawing for light and dark, with its colors as attributes: the server blocks styles written in a page, and Safari does not tell a file which theme the page has. In a metronome, a shape without a color is ink, and `currentColor` is your petrol.

## Typefaces, titles and plates of the shop

`/look/names` shows all of them during development.

- **Typefaces** are for the text to type, and five of them for the large titles too (`web/src/look/typefaces.ts`). `fonts/build.py` cuts them: every character of the Latin languages that its source has, l, I and 1 that differ, a zero with a mark, the same height and the same line as the first typeface, so that a lesson does not change its shape. The id in the shop is the name of the family. `wear` brings the one that is worn before a page opens, `bring` any other one to try on; text is measured only after that. Neither keeps a page waiting for more than a second and a half: then it has the usual letters until the next one.
- **Titles** are the names of the shop itself, two to five words. None says whether it is a woman or a man.
- **Plates** are files, `web/public/looks/<id>.svg`: a piece of 120 by 60 in the group `look` that repeats itself. They have no colors of their own but `--band`, `--mark`, `--light`, `--warm` and `--cool` of `Plate`, which stay so close to the ground that a name keeps a contrast of 4.5 on each. The row of oneself is petrol on every plate. The band leans, so what has to look round, as the polka dots, leans back.

## The shop

A flight of steps for each kind of thing, with one thing on each step: the higher it stands, the more it costs. What can only be won, or comes back with its season, stands at the top. Colors mean what they always do: ink is what you own, the soft tones are still to come.

- The ball jumps onto a step to try the thing on, bought or not, and the whole page wears it with everything else that is being tried. `tried`, beside `worn`, holds these looks: the settings hear of a thing only when somebody wears it, and leaving the shop puts everything back.
- On the white step stands a line that can be typed, as in a lesson, with the ball, the typeface and the sound that are being tried. Titles and plates are seen there on the name of the person. While somebody types the line, the space bar is a letter and buys nothing.
- Whatever is pressed on the page, a kind, a step, `Rivedi`, the space bar goes back to the button of the white step: its name takes the focus.
- One press buys and one more wears. Between the two the button does not listen for a moment.
- What is missing is said in points, and in stops, days or weeks at the pace of the last four weeks. A bar fills up where the button will be, for points, days in a row and levels.
- What was won is petrol until the shop has shown it once, and its step says so. On the next kind that has something, the small ball hops four times.
- The steps are its own, in `pages/shop/stand.ts`: `Stairs` is on the first page that anybody sees, and stays light.

## What we never do

It would look like every other generated page: cards with rounded corners, soft shadows, gradients, glass, pills, outlined buttons, capital labels above titles, dots between words, arrows after links, tiny gray captions, rows of icon plus bold word plus line of text, dashboards of tiles, badges, colored left borders, toasts, skeletons that shimmer.

## Checks before a page is finished

1. Look at it, as pictures: 1440 by 900 and 390 by 844, light and dark; then 1280 by 640, and forced colors.
2. Look at the hard cases: nothing yet, one thing, too many things, long names, the longest translation, offline.
3. Use it with the keyboard alone, and with a screen reader in mind: names, order, what is said when something changes.
4. Show the picture to somebody who does not know the page and ask what they see and what they would press.
