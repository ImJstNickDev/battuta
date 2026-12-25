# Content

Everything a person types or presses: words, sentences, code, books and keyboards. It is data, not code: a new language or keyboard needs no change to the app.

| Path | Contains |
| --- | --- |
| `languages/<code>/language.json` | name, letters, marks and the order in which the rows bring new letters |
| `languages/<code>/course.json` | the path: sections and units |
| `languages/<code>/words.tsv` | words with their frequency, the most frequent first |
| `languages/<code>/early.tsv` | real words, frequent or not, for the first units, when few letters are known |
| `languages/<code>/sentences/*.tsv` | sentences, one file for each kind |
| `languages/<code>/branches/*.txt` | longer texts for the branches after the common path |
| `code/<id>.txt` | snippets of one programming language |
| `code/terminal.tsv` | commands, each with what it does |
| `books/<code>/<id>.txt` | whole books out of copyright |
| `layouts/<id>.json` | what each physical key types, alone, with Shift, with AltGr and after a dead key |

`node tools/content.ts check` reads all of it and lists what is wrong. `pnpm check` runs it too.

## Rules for every text

- UTF-8, NFC, one line feed at the end of every line, no spaces at the ends of a line.
- Only characters that the keyboards of that language can type. Straight `'` and `"`, a plain `-`, three dots instead of `…`.
- No capital with an accent: the Italian keyboard of Windows cannot type `È`.
- Nothing vulgar, violent, sexual or discriminating, no politics, no brands, no living people.
- Our own words, or a source whose licence allows it. Never a list whose origin is unknown.

## Formats

**`words.tsv`** has two columns, separated by a tab: the word, and how many times it appears in a million words. **`early.tsv`** has only the word.

**`sentences/<kind>.tsv`** has the sentence, written as in a book, with its capital and its full stop. Facts have a second column, the address of the page that proves them. Between 20 and 80 characters. A kind can have several files, such as `facts-sky.tsv`. The path uses the same sentence without capitals and full stops until they have been taught, so a sentence that also reads well that way can be used earlier.

| Kind | What it is |
| --- | --- |
| `absurd` | funny and a little absurd: "Il coniglio paga l'affitto in carote." |
| `everyday` | what people really write: "Domani esco presto, ci vediamo al bar." |
| `proverbs` | proverbs and sayings: "Chi dorme non piglia pesci." |
| `facts` | small true facts, checked on a source: "Il polpo ha tre cuori." |
| `early` | any of these, written with the letters of the first rows only, without capitals and marks |

**`branches/<id>.txt`**, **`code/<id>.txt`** and **`books/<code>/<id>.txt`** are lists of records. A record starts with a line `# title` and goes on until the next one. In `branches` and `books` every other line is a paragraph, and empty lines do not count. In `code` lines are kept as they are, with spaces and never tabs.

**`code/terminal.tsv`** has three columns: the command, what it does in English, what it does in Italian.

**`layouts/<id>.json`** describes one keyboard of one system:

```json
{
  "id": "it-windows",
  "name": { "en": "Italian (Windows)", "it": "Italiana (Windows)" },
  "system": "windows",
  "shape": "iso",
  "keys": { "KeyE": ["e", "E", "€", null], "BracketLeft": ["è", "é", "[", "{"], "Equal": [{ "dead": "^" }, null, null, null] },
  "dead": { "^": { "a": "â", "e": "ê", " ": "^" } }
}
```

Keys have the names of [`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values). Each gives four characters: alone, with Shift, with AltGr (Option on a Mac), with both; `null` where nothing comes out. The space bar is left out. `shape` is `iso` or `ansi`.

**A sentence is known by its text**: the app hides one, or counts it, by a short code made from the text itself. Changing a sentence makes a new one.

## Licences

The AGPL-3.0 of the code does not cover this folder. Every file says where it comes from in a file with the same name plus `.licence.json`; a folder can hold one `licence.json` for all the files that have none of their own.

```json
{
  "title": "What it is",
  "author": "Who made it",
  "url": "https://where.it/comes/from",
  "licence": "CC-BY-3.0",
  "changes": "What was changed, or an empty string"
}
```

What was written for Battuta is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [The research page on content](../docs/research/content.md) lists the sources that were checked, and those left out. The app shows all of them in its page about sources.
