# Content

Everything a person types or presses: words, sentences, code, books and keyboards. It is data, not code: a new language or keyboard needs no change to the app, and [docs/translate.md](../docs/translate.md) is the guide for whoever brings one. This page is the reference.

| Path | Contains |
| --- | --- |
| `languages/<code>/language.json` | name, letters, marks and the order in which the rows bring new letters |
| `languages/<code>/course.json` | the path: sections and units |
| `languages/<code>/words.tsv` | words with their frequency, the most frequent first |
| `languages/<code>/early.tsv` | real words, frequent or not, for the first units, when few letters are known |
| `languages/<code>/alone.tsv` | short words that can stand alone, or before a period |
| `languages/<code>/names.tsv` | people and places that everybody knows |
| `languages/<code>/numbers.tsv` | short phrases with places for numbers |
| `languages/<code>/sentences/*.tsv` | sentences, one file for each kind |
| `languages/<code>/branches/*.txt` | longer texts for the branches after the common path |
| `code/<id>.txt` | snippets of one programming language |
| `code/terminal.tsv` | commands, each with what it does |
| `books/<code>/<id>.txt` | whole books out of copyright |
| `layouts/<id>.json` | what each physical key types, alone, with Shift, with AltGr and after a dead key |

`node tools/content.ts check` reads all of it and lists what is wrong. `pnpm check` runs it too.

## Rules for every text

- UTF-8, NFC, one line feed at the end of every line, no spaces at the ends of a line.
- Only characters that all the keyboards of that language can type. Straight `'` and `"`, a plain `-`, three dots instead of `…`.
- The same goes for capitals: Italian has no `È`, because its keyboard of Windows cannot type it.
- Nothing vulgar, violent, sexual or discriminating, no politics, no brands, no living people.
- Our own words, or a source whose license allows it. Never a list whose origin is unknown.

## Formats

**`words.tsv`** has two columns, separated by a tab: the word, and how many times it appears in a million words. The number is the geometric mean of two frequencies, the one in books and the one in everyday sentences: books alone put the words of law and science before `ciao` and `gatto`. Then the list was read and corrected by hand. **`early.tsv`** has only the word, and is where words with a hyphen, a slash or an apostrophe go. With few letters there are few words: a word that nobody recognizes stays out, even if the list becomes short.

**`alone.tsv`** has the words that the units about marks put before `.`, `?` or `;`, and inside quotes and brackets: `ciao`, `domani`, `dove`, never `del` or `la`. A hundred are enough, and at least twenty must be there with the letters known when the first mark is taught. **`names.tsv`** has one name in each line, for `words:names`: first names, cities, countries, the ones that people type every day. Both can be left out: the app then takes frequent short words, and the names that it finds in the sentences.

The list of words is in small letters. Words that always have a capital, such as the English "I", are in the field `capitals` of `language.json`.

`never` has the vulgar words of the language: the check finds them in every text but the books, which are as they were printed.

`spaced` has the marks that want a space before them, as in French: `"?!:;"`.

`missing`, in `language.json`, says what people write where a keyboard lacks a character: `{ "accent": "'", "€": "euro" }`. With `accent`, the one at the end of a word becomes that mark: `perché` is `perche'` on an American keyboard. An accent inside a word has no rule, and the texts that have one stay out.

**`numbers.tsv`** has a kind and a phrase: `any`, `dates` or `prices`, a tab, then `il treno delle {6-22}:{10-59}`. The app puts a number between those two in each place, made only of digits already met, with as many digits as the first one at least: `{00-59}` can give `07`. No false facts and no sums: any number must do.

**`sentences/<kind>.tsv`** has the sentence, written as in a book, with its capital and its period. Facts have a second column, the address of the page that proves them. Between 20 and 80 characters. A kind can have several files, such as `facts-sky.tsv`. The path uses the same sentence without capitals and periods until they have been taught, so a sentence that also reads well that way can be used earlier.

| Kind | What it is |
| --- | --- |
| `absurd` | funny and a little absurd: "Il coniglio paga l'affitto in carote." |
| `everyday` | what people really write: "Domani esco presto, ci vediamo al bar." |
| `proverbs` | proverbs and sayings: "Chi dorme non piglia pesci." |
| `facts` | small true facts, checked on a source: "Il polpo ha tre cuori." |
| `marks` | sentences for the marks that the others rarely have: `;`, `()`, `-`, `"` |
| `possessives` | only in English: "My sister's bike is leaning against the baker's window." |
| `early` | any of these, written with the letters of the first rows only, without capitals and periods: only the commas that it cannot do without, and no questions |
| `exam` | the reserve of the official tests: everyday sentences, all about equally hard. Nothing else may use them, so that nobody has met them before a test. At least 170, for three tests without a sentence twice; a language with none uses all the others |

**`branches/<id>.txt`**, **`code/<id>.txt`** and **`books/<code>/<id>.txt`** are lists of records. A record starts with a line `# title` and goes on until the next one. In `branches` and `books` every other line is a paragraph, and empty lines do not count. In `code` lines are kept as they are, with spaces and never tabs.

**`code/terminal.tsv`** has the command, then what it does in each language of the interface. Its first row names the columns, and does not count as a record.

**`layouts/<id>.json`** describes one keyboard of one system:

```json
{
  "id": "it-windows",
  "name": { "en": "Italian (Windows)", "it": "Italiana (Windows)" },
  "system": "windows",
  "suggest": ["it"],
  "shape": "iso",
  "keys": { "KeyE": ["e", "E", "€", null], "BracketLeft": ["è", "é", "[", "{"], "Equal": [{ "dead": "^" }, null, null, null] },
  "dead": { "^": { "a": "â", "e": "ê", " ": "^" } }
}
```

Keys have the names of [`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values). Each gives four characters: alone, with Shift, with AltGr (Option on a Mac), with both; `null` where nothing comes out. The space bar is left out. `shape` is `iso` or `ansi`. `suggest` has the languages of a browser, in small letters, for which this keyboard is the first guess.

**`languages/<code>/course.json`** is the path. `web/src/learn/course.ts` has its exact type.

```json
{
  "language": "it",
  "recipes": { "keys": [["keys", 1], ["mix", 2], ["challenge", 2]] },
  "sections": [
    {
      "id": "it.home",
      "names": { "en": "Home row", "it": "Riga centrale" },
      "hard": true,
      "units": [
        { "id": "it.fj", "kind": "keys", "names": { "en": "F and J", "it": "F e J" }, "keys": ["f", "j"] },
        { "id": "it.hands", "kind": "drill", "names": { "en": "One hand at a time", "it": "Una mano alla volta" }, "drill": ["asdf", "jklò"] },
        { "id": "it.first", "kind": "words", "names": { "en": "First words", "it": "Prime parole" }, "source": "words:early" }
      ]
    }
  ],
  "branches": []
}
```

A recipe is a list of stops: what to do, and for how many minutes. Every kind of unit has one, and the challenge always comes last. A unit can name another one with `recipe`, or have `stops` of its own. Ids never change once released: they are written in what people have already typed. Stops are known by their number in the unit, the challenge by its name (`it.fj.challenge`): new stops go just before the challenge.

`places` holds the keys that the first rows teach for where they are, with their `KeyboardEvent.code`: `{ "ò": "Semicolon", "-": "Slash" }`. On another keyboard the same units teach what that place types there, and units about characters that the keyboard does not have are left out.

Names need English, which stands in for every language that is missing. A language that the first section has must be in all the others too.

The section named `<code>.words` is the first after the rows of the keys. Its challenges, and those after it, ask for 95 letters right out of 100.

`language.json` lists in `keyboards` the ones made for that language: they have to type everything that the course teaches. The check also counts the words and the sentences that each unit can use with the letters known by then, and wants every record of `branches/` in one unit. The files of `code/` can be left out, but only whole.

`source` says which texts a unit wants:

| Source | What it gives |
| --- | --- |
| `words:early` | real words made only of the letters met so far, the ones of the unit first |
| `words:1-100` | the most frequent words, from the first to the hundredth |
| `words:doubles`, `words:same-finger`, `words:one-hand`, `words:long`, `words:apostrophe`, `words:capitals`, `words:names` | frequent words that have that thing |
| `words:with:ch,gh`, `words:with:è,é`, `words:with:ing ,ed ` | frequent words with one of those groups, or letters; a space is the beginning or the end of the word |
| `sentences:early` | sentences made only of the letters met so far |
| `sentences:everyday,absurd` | sentences of those kinds, `sentences:all` for every kind |
| `marks:.,` | sentences rich in those marks, and single words that have them |
| `digits:47`, `digits:dates`, `digits:prices`, `digits:all` | numbers in short everyday phrases |
| `file:code/rust.txt#1-15` | those records of a file of this folder |
| `own` | words and sentences dense with the pairs that slow this person down, and groups of letters for those that hardly any word has |

A unit can have a second name, `without`, for the keyboards that lack some characters that it is about. Whoever types with one hand sees the names, and the reason, of `alone`: a unit about one hand is about one side of the keyboard for them.

A `reason` is one useful fact in at most eight words, for a unit or a branch whose name does not say enough. Branches that belong together share a `family`, such as all the programming languages. A branch that is a whole book has `book` instead of units: it is read page after page, from where the person stopped.

**A sentence is known by its text**: the app hides one, or counts it, by [a short code](../docs/architecture.md#content) made from the text itself. Changing a sentence makes a new one.

## Licenses

The AGPL-3.0 of the code does not cover this folder. Every file says where it comes from in a file with the same name plus `.licence.json`; a folder can hold one `licence.json` for all the files that have none of their own. A file made from two sources has one more, such as `words.tsv.tatoeba.licence.json`.

```json
{
  "title": "What it is",
  "author": "Who made it",
  "url": "https://where.it/comes/from",
  "licence": "CC-BY-3.0",
  "changes": "What was changed, or an empty string"
}
```

A book stays as its author wrote it. One with words that nobody would use today has a `note` too, in every language of the interface: one plain sentence with the year, which its page shows before the first chapter. Nothing else in the app takes a text from such a book.

What was written for Battuta is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [The research page on content](../docs/research/content.md) lists the sources that were checked, and those left out. The app shows all of them in its page about sources.
