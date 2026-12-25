# Bring a language

Three things, each useful without the others, and none of them needs code:

- [the interface](#translate-the-interface), in another language;
- [a language to type](#add-a-language-to-type), with its words, its sentences and its path;
- [a keyboard](#add-a-keyboard).

[CONTRIBUTING.md](../CONTRIBUTING.md) says how to set up. Then `pnpm dev` shows the app and reloads at every change, and `pnpm format` arranges your files and `pnpm check web` lists what is missing or wrong. If you have to touch a `.ts`, a `.svelte` or a `.rs` file, that is a mistake of ours: open an issue.

Use one code for a language everywhere: the shortest that browsers use for it, in small letters, such as `es` or `vec`. Only the interface can have a region, such as `pt-BR`, and only if it needs two.

## Translate the interface

1. Copy the folder `web/messages/en` to `web/messages/<code>`.
2. Add the code to `locales` in `web/project.inlang/settings.json`. The app offers the new language at once, and what you have not translated yet stays in English.
3. Translate the values, never the keys. What stands in braces, such as `{names}`, stays as it is. [DESIGN.md](../DESIGN.md#words) says how the app speaks: short sentences, second person, what to do and then why.
4. Plurals use the [ICU format](https://unicode-org.github.io/icu/userguide/format_parse/messages/): `{count, plural, one {# word} other {# words}}`. Where a word changes with the person, as `Novizio` and `Novizia` in Italian, the `level_` keys of `web/messages/it/app.json` show how. Write [the forms that your language has](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html), not those of English. Where `one` is also for 0 or 21, the check wants the number in it: `=1 {One word} one {# word}`.
5. A few files elsewhere have words of the interface too. English takes the place of what is missing.
   - The names in `content/languages/<each language>/course.json`: `"names": { "en": "Home row", "es": "Fila central" }`. Begin with the first section: from then on the check asks for all the others.
   - `name` in each `content/layouts/*.json`: `"es": "Italiana (Windows)"`.
   - A column in `content/code/terminal.tsv`, with the code in its first row.
   - `description_localized` in `web/public/app.webmanifest`, for whoever installs the app.

## Add a language to type

Everything stands in `content/languages/<code>/`. [content/README.md](../content/README.md) has the format of each file, and the rules for the texts. The shortest way is a copy of the English folder where you replace one file at a time: `node tools/content.ts check <code>` says after each what is still wrong.

| File | How much | Without it |
| --- | --- | --- |
| `language.json` | letters, marks, keyboards | nothing works |
| `course.json` | twenty units are a path, Italian has seventy | nothing works |
| `early.tsv` | twenty words for each unit of the first rows | nothing works |
| `words.tsv` | 1,000 are a good beginning, Italian has 6,000 | nothing works |
| `sentences/*.tsv` | twenty for each unit about sentences, and for each mark that the path teaches; 500 so that they do not come back too soon | nothing works |
| `sentences/exam*.tsv` | 170 or more, 600 are better | the official tests use all the sentences |
| `alone.tsv` | a hundred short words such as `yes`, `tomorrow`, `where` | marks stand after any short word, such as `the.` |
| `names.tsv` | two hundred names of people and places | the names are those in the sentences |
| `numbers.tsv` | fifty phrases | numbers come alone, without words |
| `branches/*.txt`, `../../books/<code>/*.txt` | what you like | the path has fewer branches at its end |

1. **`language.json`**, first. `keyboards` are the ones that can type everything in it: if yours is not in `content/layouts`, [add it](#add-a-keyboard) now. `stages` are the rows of the path, in order, and only the check reads them.
2. **What people write on a keyboard without their letters** is `missing` in the same file. Italian has `{ "accent": "'" }`, so `perché` becomes `perche'` on an American keyboard. German would have `{ "ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss" }`, and an entry for each capital, such as `"Ä": "Ae"`. Without a rule, a text with such a letter is left out on that keyboard.
3. **A space before some marks**, as in `Tu viens ?`, is `"spaced": "?!:;"`.
4. **Vulgar words** go in `"never"`, each in all its forms: then no text can have one by mistake.
5. **The path**, `course.json`. Keep the order of the rows, F and J first, and choose the pairs of keys for your keyboard.
   - All ids begin with the code: `es.fj`. They never change once released.
   - Names in English are enough. Add your own language next to them.
   - The first units have `stops` of their own, because no word can be written with F and J.
   - `places` holds the letters that the first rows teach for where they are, such as `ñ` on the key `Semicolon`. On another keyboard the same unit teaches the key that is there.
   - The section after the rows is called `<code>.words`. Challenges ask for more from there on.
   - Teach the letters that only foreign words have too, as Italian does with J, K, W, X and Y: the branches about code need them.
   - A branch about code is the same in every language: copy it, and change its ids and its names. It needs `/`, `%` and `$` too: teach them with the prices, as English does.
6. **Words and sentences.** Write them, or take them from a source whose license allows it. Anything that is not ours has a `<file>.licence.json`, as every book has, and the page about sources shows it. [What was checked for Italian and English](research/content.md) tells you where to look.
7. **Look at the numbers** that the check prints: for each section the words and the sentences of the poorest unit, then every problem with its line. `not taught yet: D ¿` names the characters that keep texts away from a unit: teach them earlier, or write some texts without them.
8. **Type it.** Choose the language in the settings of `pnpm dev`, and open these addresses: `/` for the first lesson, `/?as=twentieth` for the middle of the path, `/?as=finished` for the branches, `/type/test:60s` for words of any kind.

A test takes about 55 sentences out of the reserve, and three of them place somebody in a season. That is why fewer than 170 are worse than none: the same sentences would come back at once. The server has the sentences inside: build it again to try an official test.

## Add a keyboard

One file for each system where it differs, `content/layouts/<id>.json`. `id` is the name of the file: the keyboard and its system, such as `es-windows`. Without a system it is the same on all of them, like `us`.

1. Copy the nearest one. `system` is `windows`, `mac`, `linux`, or `any`. `shape` is `iso` if there is a key between the left Shift and Z, `ansi` if there is not.
2. Write what each key gives alone, with Shift, with AltGr, and with both. A dead key is `{ "dead": "´" }`, and `dead` says what it makes with each letter. Look at the keyboard viewer of your system rather than at a picture.
3. `suggest` has the languages of a browser for which this keyboard is the first guess: `["es"]`, or `["en-gb"]` for a region. Browsers that tell which keys they have are believed first.
4. Add its id to `keyboards` in the `language.json` of the languages that it can type whole.
5. `/look/hands?layout=<id>`, in `pnpm dev`, shows the hands on it.

`content/layouts/licence.json` already stands for all of them: what a key types is a fact.

## What is not there yet

- **Languages written from right to left**, such as Arabic and Hebrew. The ball, the lines and the steps only go to the right.
- **Letters that join or stand on each other**, as in Arabic, Hindi and Thai: the app draws every letter by itself.
- **Chinese, Japanese and Korean**, which are typed through a program that turns keys into characters.
- **Greek, Cyrillic and other alphabets** work, from the first key to a rank, but our typefaces do not have their letters. `web/src/look/fonts/build.py` cuts the typefaces, and a test asks for every letter of every language. Their keyboards cannot type the branches about code.
- **Some Latin letters**, such as `ŭ` in Esperanto and most of the Vietnamese ones, for the same reason. The typeface Tondo of the shop has only those of Western Europe: the others are drawn with the usual one.
- **Keyboards with other keys**, such as the Brazilian and the Japanese ones: a key that is not on an ISO or ANSI keyboard has no finger yet.
