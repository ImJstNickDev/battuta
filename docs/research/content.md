# Words, sentences, keyboards and letter order

This page covers the material a learner types and the data that decides when they type it: which word lists and sentences may be redistributed, how a language pack is built and how large it is, how the order of new letters is generated from a language and a keyboard, where the keyboard layouts come from, and how contributors add new ones. The measurements are for Italian and English unless stated otherwise.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

## What we decided

- The code is AGPL-3.0. Words and sentences carry their own separate licences (LIC-6, CON-2).
- Words come from Google Books n-grams, CC BY 3.0, and from the sentences of Tatoeba, CC BY 2.0 FR, of which only the words are counted (LIC-1, CUR-4). The frequency is the geometric mean of the two. In the Italian list made from books alone, *comma* was the 128th word, *giudice* the 283rd and *ciao* the 2,391st; *buongiorno* was not among the first 6,000. After the blend the list is read and corrected by hand.
- Sentences come from Tatoeba, CC BY 2.0 FR, and from the files written by Mozilla Common Voice volunteers, CC0. The Common Voice files extracted from Wikipedia are left out (LIC-1, PACK-8).
- The keybr, Monkeytype, wordfreq and FrequencyWords lists are excluded for licence or origin (LIC-2, LIC-3).
- `khangtu22/touch-typing-tutor` has no licence, so only ideas are taken from it, never code or texts. keyflow serves as a list of features and everything is rewritten (LIC-7).
- A "Sources" page in the app credits every source (LIC-1, CON-2).
- A word pack holds 5,000 words with their frequency in about 11 KB. The first 300 words are already in the page (PACK-1, PACK-3).
- The key order is computed for each language and keyboard: real words as early as possible, different fingers, and never two neighbouring keys introduced together. The rules on fingers and neighbouring keys were not part of the generator measured below. The classic order stays available as a setting (CUR-2, CUR-3, CUR-4, CUR-8, CUR-10).
- The course starts with six letters shown in pairs in the first lesson. In Italian they are I and S, A and M, E and T, which give about seventy real words. Every exercise starts with the index fingers on the bumps of F and J (CUR-2, CUR-7). This differs from the first six letters the research generator chose; see "Risks and open points".
- Later letters arrive two at a time, when the active ones are fast and accurate enough, and after 35 minutes in any case. No finding on this page sets these two values; the research here proposed one key at a time.
- New keys and slow pairs are practised inside real words. Targeted exercises are complete real sentences, chosen because they are dense in the pair being trained (CUR-5, CUR-10).
- Capitals, punctuation, accents and digits arrive as soon as real sentences can be typed, with exercises of their own (PACK-5, CUR-7).
- The sentences of the first lessons are picked by hand (CUR-5).
- Vulgar words are always excluded (PACK-7).
- Keyboards come from CLDR 43.1 and are compared with xkeyboard-config. `it-linux` and `us-intl-linux` were also typed key by key, with real key events of an X server (`setxkbmap it`, `us intl`), in Chromium, and `it-linux` in Firefox too: every character and every dead key gives what `content/layouts` says. Those of Windows and macOS were only compared. The launch set is Italian (Windows, Linux, macOS), US, UK and US International (LAY-1, LAY-2, LAY-3, LAY-5).
- The layout is detected automatically in Chromium and with three key presses elsewhere, and can always be corrected by hand (LAY-4).
- Every text is filtered by what the active keyboard can type (PACK-6, CUR-11, LAY-3).
- A new typing language is a folder in `content/languages/<code>/`, with no code change. CI checks licence, characters, duplicates, vulgar words, and how many words are available with 6 and 10 letters (CON-1).
- Data from the Aalto typing dataset is not used in the app, because it is non-commercial. No finding on this page depends on it; the reviewer asked for the question to be settled once for the whole project.

## Findings

### Licences and sources

#### LIC-1: Google Books n-grams, Tatoeba and the volunteer-written files of Common Voice can be redistributed with the app, but the Common Voice files taken from Wikipedia cannot be treated as CC0

- Google Books: the information page says the data may be used freely for any purpose, and the version 3 dataset page states CC BY 3.0. The cleaned list `orgtre/google-books-ngram-frequency` is also CC BY 3.0. It has 10,000 manually checked words per language from books of 2010 to 2019, with names removed, covering 85.8% of Italian and 74.2% of English tokens. Italian contractions are split in it (l', dell'). Attribution needs name, link, licence and a note that the data was modified, for both Google and orgtre.
- Common Voice: the sentence files are labelled CC0 1.0, except `europarl-*`. They hold 1,000,209 Italian sentences (9.76 million tokens) and 1,581,124 English ones (16.3 million). However, 985,785 of the Italian lines (98.6%) are Wikipedia text. By bytes the Wikipedia share is 98.7% for Italian, 97.0% for English, 99.3% for Spanish, 91.3% for French, 80.3% for German and 0% for Portuguese. Wikipedia is CC BY-SA 4.0. Mozilla staff justified taking at most 3 sentences per article with the United States doctrine of fair use, which a CC0 label does not settle for a publisher in the European Union. Leave out every `wiki.*` file. The volunteer files need no attribution.
- Tatoeba: CC BY 2.0 FR by default, with 997,588 Italian and 2,043,615 English sentences. The CC0 subset is only 19 Italian and 41,516 English sentences. Attribution needs sentence id, author, link and licence (section 6.5 of the terms). The `_detailed` export has the author column, filled in all 20,000 rows read. Verbatim sentences stay CC BY 2.0 FR, which does not allow sublicensing, so a pack that contains them cannot be relabelled CC BY 4.0 as a whole.

The first version accepted all Common Voice files except `europarl-*` as CC0 and proposed publishing whole packs as CC BY 4.0.

Source: https://books.google.com/ngrams/info ; https://storage.googleapis.com/books/ngrams/books/datasetsv3.html ; https://github.com/orgtre/google-books-ngram-frequency (README) ; https://github.com/common-voice/common-voice/tree/main/server/data (LICENSE; repository README lines 45-49) ; https://tatoeba.org/en/terms_of_use sections 6.2 and 6.5 ; https://tatoeba.org/en/downloads. Reviewer: https://discourse.mozilla.org/t/38783 ; the cv-sentence-extractor README ; https://creativecommons.org/licenses/by/2.0/legalcode.en

Status: Corrected. Basis: read in a source; the line counts are measured.

#### LIC-2: wordfreq, FrequencyWords and lists derived from Wikipedia carry CC BY-SA 4.0 data, so a pack derived from them must stay CC BY-SA 4.0

- wordfreq: code Apache-2.0, data CC BY-SA 4.0. Credit must name exactly "Robyn Speer". The data is frozen at 2021.
- FrequencyWords: MIT for code, CC BY-SA 4.0 for content, last push 2022-02-07.
- Wikipedia text: CC BY-SA 4.0 and GFDL.
- `IlyaSemenov/wikipedia-word-frequency` (release 2026-12-20) is an MIT repository that does not state a licence for the data. It lowercases everything, so names can no longer be filtered by casing.

These lists can sit beside differently licensed code as separate files, but the derived pack keeps the ShareAlike condition. The reviewer noted that the same rule had not been applied to the Wikipedia part of Common Voice; LIC-1 now does so.

Source: https://github.com/rspeer/wordfreq/blob/master/NOTICE.md ; https://github.com/rspeer/wordfreq/blob/master/SUNSET.md ; https://github.com/hermitdave/FrequencyWords (README.md) ; https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use ; https://github.com/IlyaSemenov/wikipedia-word-frequency

Status: Confirmed. Basis: read in a source.

#### LIC-3: monkeytype, keybr and the LibreOffice Italian dictionary are under copyleft licences, and the first two do not document where their word lists come from

- monkeytype: GPL-3.0, with no source or licence field per list. Its `italian_7k` list is alphabetical, not ordered by frequency.
- keybr: AGPL-3.0. Its documentation leaves the information about the dictionary file still to be written.
- LibreOffice `it_IT` 5.1.1: GPL 3.
- Morph-it!: CC BY-SA 2.0 plus LGPL, while its page also quotes GPL v2 or later. It has 504,906 entries but no frequencies.
- English is easier: SCOWL/ESDB and `en_US` are permissive if the Atkinson notice is kept.

Source: https://github.com/monkeytypegame/monkeytype ; https://github.com/aradzie/keybr.com (docs/custom_language.md) ; https://github.com/LibreOffice/dictionaries (it_IT/README_it_IT.txt, en/README_en_US.txt) ; https://docs.sslmit.unibo.it/doku.php?id=resources:morph-it ; https://github.com/en-wl/wordlist/blob/v2/Copyright

Status: Confirmed for the monkeytype and keybr licences. The reviewer did not search exhaustively for the origin of their lists. Basis: read in a source.

#### LIC-4: SUBTLEX-IT, PAISÀ, CoLFIS and itWaC cannot be bundled

- SUBTLEX-IT: Creative Commons Attribution-NonCommercial-ShareAlike.
- PAISÀ: CC BY-NC-SA, frequency files included.
- CoLFIS (3,798,275 tokens): a free download, but no licence statement was found.
- itWaC: a third-party TEI header says it can be downloaded with permission; no licence was found. The itWaC site shows a human check that was not passed, so its own terms are unread.

Source: https://osf.io/download/dnxtc/ ; https://www.corpusitaliano.it/it/contents/description.html ; https://www.istc.cnr.it/it/grouppage/colfis ; https://nl.ijs.si/tei/teiHeaders/itwac-teiHeader-en.html

Status: Not re-checked. Basis: read in a source.

#### LIC-5: OPUS OpenSubtitles, Liber Liber, Project Gutenberg and Wikisource need care, and the licence of Leipzig could not be verified

- OPUS OpenSubtitles: no licence file, only a request to link opensubtitles.org and cite the paper. Do not ship its sentences.
- Liber Liber: the underlying works are free, but its editions are CC BY-NC-SA 4.0.
- Project Gutenberg: public domain in the United States only. Its name and licence text must be removed to redistribute freely.
- Wikisource: public domain or CC BY-SA 4.0 depending on the work. It is a better choice than Liber Liber for Italian classics.
- Leipzig: every request timed out. A search index of its usage page says website data are CC BY-NC and downloadable corpora CC BY. Read that page before using any Leipzig file.

Source: https://opus.nlpl.eu/legacy/OpenSubtitles-v2018.php ; https://www.liberliber.it/online/opere/libri/licenze/ ; https://www.gutenberg.org/policy/license.html ; https://wikisource.org/wiki/Wikisource:Copyright ; https://wortschatz.uni-leipzig.de/en/usage (timed out)

Status: Not re-checked. Basis: read in documentation.

#### LIC-6: The recommended sources leave the choice of app licence open, provided the Wikipedia files of Common Voice are left out

- CC0 and CC BY data can accompany MIT, Apache-2.0 and AGPL-3.0 code if the content keeps its own licence and notices.
- Creative Commons lists CC BY-SA 4.0 as compatible one way with GPLv3 only and does not list AGPL. Such data could be used only as separate files.
- GPL-3.0 lists cannot go into a distribution presented as MIT or Apache-2.0; they are possible with AGPL-3.0.
- Non-commercial data is never acceptable.
- Creative Commons advises against its licences for software, so code and content need separate licences.
- CC 3.0 unported does not license European Union database rights, while 4.0 does. Google's own statement that the data may be used for any purpose reduces that gap.
- The Apache Foundation rule that CC BY material must be binary-only applies to its own projects, not to every Apache-2.0 app.

The points on AGPL and database rights are a reading of the texts, not legal advice. The GNU licence list could not be reached.

Source: https://creativecommons.org/share-your-work/licensing-considerations/compatible-licenses/ ; https://creativecommons.org/faq/ ; https://www.apache.org/legal/resolved.html

Status: Confirmed, on the condition stated in the title. Basis: read in documentation.

#### LIC-7: khangtu22/touch-typing-tutor has no licence, so its code, lessons and word lists cannot be copied; keyflow is MIT

touch-typing-tutor has no LICENSE file, no mention of a licence in the README, and `"private": true` in `package.json`. Only ideas, such as which metrics exist, can be taken and implemented again. keyflow has little content, in English only, and generates lessons at run time for QWERTY, AZERTY and QWERTZ. Both teach the home row first.

Source: https://github.com/khangtu22/touch-typing-tutor (tree, README, package.json:4) ; https://github.com/Dinoopdas/keyflow (LICENSE; README lines 15, 23, 78, 111)

Status: Confirmed. Basis: read in a source.

### Word packs

The blend mentioned below is the median of word frequencies from Google Books, Common Voice and Tatoeba. Its Common Voice part included the Wikipedia files that are now excluded. Every figure based on the blend therefore describes a prototype, and must be recomputed on the list that ships.

#### PACK-1: A 5,000-word pack with frequencies costs 10,590 bytes in Italian and 11,002 in English after brotli, about 35% and 30% less than a JSON word list without frequencies

The format is alphabetical order, front coding, and a separate string of 6-bit log2 frequencies, compressed with brotli at quality 11. Sizes are bytes for words plus bytes for frequencies.

| Words | Italian | English |
|---|---|---|
| 1,000 | 1,996 + 401 | 2,053 + 411 |
| 2,000 | 3,719 + 787 | 3,927 + 805 |
| 5,000 | 8,577 + 2,013 | 8,902 + 2,100 |
| 10,000 | 15,672 + 4,488 | 16,613 + 4,513 |
| 20,000 | 30,306 + 9,884 | 32,252 + 10,120 |

- Plain JSON with words only, at 5,000 words: 16,461 bytes (Italian) and 15,608 (English).
- Sentences: 500 take 6,707 bytes (Italian) and 6,146 (English); 1,000 take 12,417 and 11,658.
- Starter list for the first 8 letters: 277 Italian words in 469 bytes and 312 English words in 565 bytes, small enough to inline in the page. The plan requires a restrictive Content Security Policy with hashes for anything inlined, so this list needs one.
- Core plus 500 sentences is about 17 KB per language. keybr ships about 49 KB (Italian) and 57 KB (English) as a model plus a 10,000-word list.

The reviewer re-encoded the OpenSubtitles top 5,000 and obtained 8,437 + 2,727 bytes for Italian and 8,572 + 2,779 for English. The words are within 4% of the claim; the reviewer's frequency string used finer steps. The review also noted that the frontend research budgeted 5 KB for the first practice data, which is met only if the 0.5 KB starter list loads first and the core later.

Source: in-memory build (python3, node v24.20.0, brotli q11) over the sources of LIC-1, including the Common Voice files now excluded; keybr files compressed again with the same settings from https://github.com/aradzie/keybr.com

Status: Confirmed for the 5,000-word sizes. Basis: measured.

#### PACK-2: No n-gram model needs to be downloaded, because the client can build it from the word list in about 5 ms

- Decoding 5,000 front-coded words: median 0.31 to 0.38 ms, against 0.56 to 0.61 ms for `JSON.parse`.
- Building a 3-gram model: about 4.2 ms. Building a 4-gram model: 4.3 to 5.5 ms.
- keybr's shipped models are 15,803 bytes (Italian) and 23,117 bytes (English) after brotli.
- These times were measured in node on a desktop, not on phones.
- Do not decompress brotli in JavaScript: `DecompressionStream('brotli')` is missing in Chrome, and present in Firefox 147 and Safari 18.4. Serve precompressed `.br` files through HTTP `Content-Encoding`.

The model was meant for generating pseudo-words. The approved plan bases exercises on real words and sentences and gives pseudo-words no role.

Source: node v24.20.0 timings; https://github.com/mdn/browser-compat-data/blob/main/api/DecompressionStream.json

Status: Confirmed for browser support. The model-building time is Not re-checked. Basis: measured; browser support read in a source.

#### PACK-3: 5,000 words is the right core size, because 10,000 nearly doubles the bytes for a few more points of coverage

| Top words | Italian tokens covered | English tokens covered |
|---|---|---|
| 1,000 | 81.6% | 86.5% |
| 2,000 | 87.9% | 91.4% |
| 3,000 | 91.0% | 93.7% |
| 5,000 | 94.3% | 96.2% |
| 10,000 | 97.6% | 98.5% |

These shares are within the validated list. The top 5,000 of the blend covers 83.9% (Italian) and 90.2% (English) of the letter-only tokens of OpenSubtitles, while that corpus's own top 5,000 covers 89.6% and 93.6%. Part of the gap is proper names, excluded on purpose, so the ShareAlike lists are not needed for quality.

The reviewer recomputed 89.7% and 93.9% for the subtitle list. On raw tokens, going from 5,000 to 10,000 words adds 4.3 points in Italian and 2.8 in English, a little more than the 2 to 3 points first stated, for about 1.9 times the bytes. The blend's coverage must be measured again without the Wikipedia files.

Source: in-memory comparison of the blend with https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/it/it_50k.txt and the matching en_50k.txt

Status: Confirmed. Basis: measured.

#### PACK-4: Raw frequency lists need heavy filtering, since 6,149 Italian and 5,952 English entries had to be read to get 5,000 clean words

| Removed | Italian | English |
|---|---|---|
| Names | 681 | 776 |
| Not confirmed by a second source | 399 | 68 |
| Not alphabetic | 52 | 69 |
| Single letters | 17 | 22 |
| Contraction stems such as "didn" | not listed | 17 |

- The second-source rule also removes scanning errors ("iike", "aii"). In Italian it drops good clitic forms (dammi, scusami) unless Tatoeba is the third voter.
- Names are found by casing: a word is a name when it is capitalised more often than lowercase in positions other than the start of a sentence.
- Accent repair touched 0.59% of Italian tokens: "sara" to "sarà", "e'" to "è", "cioe" to "cioè", "é" to "è".
- In the subtitle-only list "perche" and "piu" probably stay wrong, because Wikipedia has the same typing errors. Use edited books as the arbiter. The median of three sources did not show this problem.

The run used Common Voice as one of its references, including the Wikipedia files, so the counts will change with the final sources.

Source: in-memory cleaning run over FrequencyWords 2018 with Google Books, Common Voice and Tatoeba as references

Status: Not re-checked. Basis: measured.

#### PACK-5: Accents and the apostrophe are core Italian skills, and elided forms can be stored as ordinary words

The counts below come from the complete Italian Common Voice files (1,000,209 sentences), which are 98.6% Wikipedia. They describe encyclopaedic Italian and are not usable as parameters until recounted on the texts that ship.

- Per 1,000 characters: è 3.39, apostrophe 2.61, à 1.39, ò 1.26, ù 0.59, ì 0.42, é 0.27. Together they are about 10.0, against 4.08 for j, k, w, x and y together.
- 4.64% of tokens contain an accented letter and 1.66% are elided.
- Elisions are concentrated: l' 77,040, dell' 29,489, all' 15,995, d' 10,017, un' 6,247. 190 forms cover 75% of the 137,545 elided tokens.

The blended top 5,000 has 64 Italian and 80 English apostrophe forms and 178 accented Italian words, so no elision grammar is needed. keybr's Italian alphabet is a to z only: its 10,000-word list has no accented word, and coverage stops at 96.5%.

The rank of è depends on the corpus. The blend gives è 6.3 and q 5.3 per 1,000 letters; the reviewer's count on the subtitle top 5,000 gives è 3.1 and q 8.0, with accented letters at 0.68% of all letters. The reviewer's advice is to place è early because real sentences need the word "è", not because of its rank.

Source: counts over Common Voice Italian (1,000,209 sentences); https://github.com/aradzie/keybr.com packages/keybr-keyboard/lib/language.ts

Status: Not re-checked. Basis: measured.

#### PACK-6: The capital È cannot be typed at any level of the Windows Italian layout, and it starts roughly 1 to 3% of the Italian sentences in the usable sources

- 2.87% of Italian Tatoeba sentences start with "È". In the two volunteer files of Common Voice the shares are 1.93% and 0.84%.
- All seven modifier sets of the Windows Italian layout, Caps Lock included, lack È, À, Ò, Ù, Ì and É.
- Linux `it` gives è, é, [ and { on that key. Caps Lock behaviour there was not tested.
- macOS "Italian - Pro" has È on Option+Shift+E.

Practice text must therefore be filtered by what the active layout can produce, not only by language. Do not teach E' as the correct form.

The first version said that 3 to 4% of Italian sentences start with È, based on 4.41% in all of Common Voice; that is mostly an effect of the Wikipedia files, where the share is 4.4 to 4.8%.

Source: https://github.com/unicode-org/cldr/blob/release-43-1/keyboards/windows/it-t-k0-windows.xml ; keyboards/osx/it-t-k0-osx-extended.xml ; output of `xkbcli compile-keymap --layout it`

Status: Corrected. Basis: measured.

#### PACK-7: Real words and pseudo-words both need a profanity filter, and the public Italian list has false positives

- LDNOOBW (CC BY 4.0) has 168 Italian and 403 English entries. It matches 8 Italian words in the blended top 5,000, including the harmless pesce, regina, spagnola, cadavere and battere, and 7 English words. In the top 20,000 it matches 23 and 45.
- Each word needs a severity level reviewed by a person.
- Pseudo-words would also need a substring check, because the English generator produced a vulgar one.
- With few letters, many pseudo-words are already real words: 40, 38, 32 and 25% in Italian and 16, 21, 19 and 20% in English with 5, 6, 8 and 10 letters.
- 3,000 draws from the 3-gram model gave 337 to 997 distinct Italian strings and 575 to 960 distinct English ones.

Source: https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words ; in-memory generator run

Status: Confirmed for the licence of the list. The match counts are Not re-checked. Basis: measured.

#### PACK-8: CC0 sentences come only from the volunteer files of Common Voice, about 14,400 Italian and 61,500 English lines before filtering, so whether they are enough on their own must be recounted

- Italian volunteer files: `frasi.txt` with 11,110 lines and `sentence-collector.txt` with 3,314.
- The reviewer considers 500 to 1,000 sentences per language enough.
- Usable Tatoeba sentences: 451,588 Italian and 972,230 English.
- The filter for a usable sentence was: 12 to 80 characters, every word in the top 20,000, no digits, no capitals inside the sentence, no profanity.
- Known biases: the documentation of Common Voice admits occasional copyrighted or bad sentences. Tatoeba overuses the name "Tom", which appears 116,894 times in Italian and 460,657 in English.

The first version counted 157,175 Italian and 348,467 English usable CC0 sentences and concluded that CC0 alone was enough from about 14 letters. Nearly all of those are Wikipedia extracts, so these counts are not usable. The same holds for the CC0 counts per step it derived from them: 81 Italian and 155 English sentences at 10 letters, 644 and 650 at 12, 3,714 and 2,203 at 14.

Source: in-memory filter over both corpora; https://github.com/common-voice/common-voice (docs/SENTENCES.md)

Status: Corrected. Basis: measured.

### Key order

"Rows" is the classic home-row-first order. "Generated" is the order produced by the research generator (CUR-6 gives its formula). The approved plan uses a generated order with different first letters and extra rules, so the figures below show what kind of order works; they are not the figures of the final course.

The reviewer compared the three proposed orders and the rows order on one Italian list, by share of running words that can be typed:

| Order | At 10 letters | At 16 letters |
|---|---|---|
| Learning research (a e t n i o first) | 31.4% | 77.0% |
| This research, with F and J as anchors | 30.3% | 74.5% |
| keyflow research (F and J first) | 22.2% | 66.2% |
| Rows | 4.3% | 24.0% |

The first two are within 3 points of each other. Putting F and J first costs 8 to 11 points until about 16 letters. The reviewer's advice was to call the order a product decision without evidence on learning, and to version it so that it can change.

#### CUR-1: Classic courses teach rows or mixed fingers and postpone very frequent letters, while keybr teaches by letter frequency

- TypingClub: fjdksl, a;gh, rueiwo, qypt, vmc, then z and bn, so N comes last.
- AgileFingers: fdjk, gh, sal;, ei, ru, ty, wo, qp, vm, bn, c, zx.
- Ratatype: home row first.
- typing.com mixes rows: JF, URK, DEI, CGN, TSL, OBA, VHM, WX, QYP, Z. Its first four groups come from an outline by a third party, because the site renders its lessons in the browser, so they are not confirmed at the source.
- keybr starts with 6 letters and adds one when all current keys reach the target speed (175 characters per minute by default), filling with pseudo-words. Its order, decoded from the shipped models, is `eniarltosudycghpmkbwfzvxqj` for English and `ieoatrnlcsumgzdbpvfhqkwyxj` for Italian.

Source: https://login.typingclub.com/m/edclubdocs/media/pdf/typing-jungle-handbook.pdf ; https://agilefingers.com/lessons ; https://www.typing.com/student/lessons ; https://github.com/aradzie/keybr.com (guided.ts, settings.ts, phoneticmodel.ts, model data)

Status: Not re-checked. Basis: read in a source.

#### CUR-2: In Italian, after 10 letters, the rows order gives 21 of the top 5,000 words, typing.com 43, keybr 800 and the generated order 645

Measured on the OpenSubtitles list with an Italian ISO keyboard. Each cell is the number of words that can be typed and the share of tokens they cover.

| Letters | Rows | typing.com | keybr | Generated |
|---|---|---|---|---|
| 4 | 0, 0% | 1, 0% | 7, 6.7% | 25, 10.4% |
| 6 | 2, 0% | 1, 0% | 72, 8.9% | 58, 18.9% |
| 8 | 18, 5.3% | 21, 7.8% | 235, 22.5% | 176, 24.4% |
| 10 | 21, 6.2% | 43, 8.8% | 800, 34.3% | 645, 36.8% |
| 12 | 47, 7.0% | 111, 14.1% | 1,406, 48.4% | 1,606, 49.0% |
| 14 | 237, 24.1% | 283, 21.9% | 1,873, 52.3% | 2,645, 63.4% |
| 16 | 413, 30.2% | 889, 38.0% | 2,689, 65.0% | 3,611, 76.8% |
| 18 | 437, 31.6% | 2,690, 64.6% | 4,189, 81.7% | 4,118, 87.6% |
| 20 | 1,222, 44.9% | 3,544, 81.2% | 4,745, 92.8% | 4,745, 92.8% |
| 22 | 1,916, 57.2% | 3,553, 81.2% | 4,821, 96.4% | 4,816, 97.5% |
| 24 | 2,798, 70.1% | 3,637, 84.7% | not listed | 4,943, 98.5% |
| 26 | 4,870, 96.8% | 4,576, 94.8% | 4,842, 96.5% (final, no accents) | 4,961, 99.3% |
| 28 | 4,880, 98.2% | not listed | not applicable | not listed |
| 32 | 5,000, 100% | 5,000, 100% | not applicable | 5,000, 100% |

Letters needed to cover 25, 50, 75 and 90% of tokens: rows 16, 21, 26, 26; typing.com 15, 17, 20, 26; keybr 9, 13, 18, 20; generated 9, 13, 16, 19.

- Rows order: `fjdkslaòghrueiwoqyptvmczbnxèàùìé`. Generated order: `aledistorncpmvugfhbzèqàòùìékwxyj`.
- Teaching N last keeps 1,800 of the 5,000 words locked until then.
- keybr unlocks more word types at 10 letters. The generated order leads on token coverage, except for a tie at 20 letters.

The reviewer recomputed the 10-letter step with a different cleaning: rows 23, keybr 800, generated 671.

Source: in-memory simulation (python3 cleaning, node simulation; an earlier independent Python version agreed within a few words) over https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/it/it_50k.txt

Status: Confirmed at 10 letters. Basis: measured.

#### CUR-3: In English, after 10 letters, the rows order gives 39 of the top 5,000 words, typing.com 59, keybr 388 and the generated order 447

Measured on the OpenSubtitles list with a US ANSI keyboard, in the same format.

| Letters | Rows | typing.com | keybr | Generated |
|---|---|---|---|---|
| 4 | 0, 0% | 1, 0% | 8, 8.1% | 13, 10.8% |
| 6 | 0, 0% | 1, 0% | 34, 9.5% | 76, 12.9% |
| 8 | 20, 3.4% | 29, 5.3% | 128, 18.9% | 207, 24.2% |
| 10 | 39, 4.0% | 59, 5.4% | 388, 24.1% | 447, 31.6% |
| 12 | 226, 8.9% | 213, 10.7% | 718, 36.3% | 898, 43.5% |
| 14 | 418, 20.5% | 606, 16.9% | 1,440, 43.2% | 1,594, 51.6% |
| 16 | 628, 28.5% | 1,190, 33.9% | 2,424, 62.4% | 2,622, 59.1% |
| 18 | 952, 38.7% | 2,251, 48.4% | 3,225, 73.5% | 3,268, 79.4% |
| 20 | 1,739, 63.6% | 3,273, 72.1% | 4,023, 89.0% | 4,103, 90.1% |
| 22 | 2,727, 73.4% | 3,671, 82.4% | 4,477, 95.3% | 4,794, 98.6% |
| 24 | 3,107, 78.1% | 4,139, 95.4% | 4,910, 99.1% | 4,935, 99.7% |
| 26 | 5,000, 100% | 5,000 | 5,000 | 5,000 |

Letters needed to cover 25, 50, 75 and 90% of tokens: rows 15, 19, 24, 25; typing.com 15, 19, 21, 24; keybr 11, 15, 19, 21; generated 9, 14, 18, 20.

- Rows order: `fjdkslaghrueiwoqyptvmczbnx`. Generated order: `aistlehrdongmcupywfbkvxjqz`.
- keybr is ahead on tokens at 16 letters.
- English letters sit on the same keys on the Italian layout, so these numbers hold there too.

The reviewer recomputed the 10-letter step: rows 49, keybr 430, generated 458.

Source: same simulation over https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt

Status: Confirmed at 10 letters. Basis: measured.

#### CUR-4: The result also holds on the three-source blend and on Google Books alone

Google Books is the source the plan chose for words. On its top 5,000, at 10 letters, the rows order gives 17 Italian and 31 English words and the generated order gives 625 and 467.

The blend figures below included the excluded Wikipedia files, so they are not usable for the shipped pack. They only show that the pattern does not depend on one corpus.

| Letters | Rows | typing.com | keybr | Generated |
|---|---|---|---|---|
| Italian, 4 | | | | 21, 15.4% |
| Italian, 6 | | | 64, 8.2% | 56, 27.4% |
| Italian, 8 | 14, 8.3% | | | 182, 30.7% |
| Italian, 10 | 17, 8.9% | 48, 10.6% | 809, 34.8% | 633, 43.0% |
| Italian, 12 | 37, 10.0% | | | 1,588, 54.0% |
| Italian, 14 | | | | 2,520, 69.0% |
| Italian, 16 | 367, 36.3% | 957, 39.8% | 2,660, 67.8% | 3,531, 78.4% |
| Italian, 20 | 1,128, 48.2% | 3,423, 79.9% | 4,676, 91.5% | 4,459, 90.0% |
| Italian, 24 | | | | 4,888, 98.4% |
| Italian, 26 | 4,819, 94.6% | | 4,761, 94.0% (final) | |
| English, 4 | | | | 14, 7.1% |
| English, 6 | | | 30, 7.7% | 50, 11.3% |
| English, 8 | 18, 3.9% | | | 157, 29.9% |
| English, 10 | 32, 5.0% | 51, 1.8% | 350, 22.2% | 412, 40.5% |
| English, 12 | 203, 10.2% | | | 939, 45.8% |
| English, 14 | | | | 1,680, 52.9% |
| English, 16 | 535, 27.8% | 1,101, 30.5% | 2,401, 60.5% | 2,644, 62.0% |
| English, 20 | 1,559, 56.7% | 3,192, 75.3% | 3,800, 82.1% | 4,038, 88.0% |
| English, 24 | | | | 4,868, 99.1% |
| English, 26 | 4,920, 97.0% | | | |

Empty cells were not reported. Generated orders on the blend: Italian `aldeistorncpmuvgfhzàbèqò'ùìékwxyj`, English `asidhetnroclpmugfywvbk'xjqz`.

Source: same simulation over the median blend of Google Books, Common Voice and Tatoeba

Status: Not re-checked. Basis: measured.

#### CUR-5: With the generated order real sentences start at 6 letters, while with the rows order none is possible before 12 to 14

The pool was 608,763 Italian and 1,320,697 English usable sentences. Of the Italian ones, 157,175 are from Common Voice and nearly all of those from Wikipedia; the English pool has 348,467 from Common Voice with the same problem. The positive counts below are therefore not usable and must be recounted on the sentences that can ship. The zeros still hold, because removing sentences cannot add any.

| Letters | Italian rows | Italian keybr | Italian generated | English rows | English keybr | English generated |
|---|---|---|---|---|---|---|
| 6 | 0 | | 2 | 0 | | 13 |
| 8 | 0 | 51 | 50 | 0 | 11 | 181 |
| 10 | 0 | 1,658 | 1,260 | 0 | 115 | 1,266 |
| 12 | 0 | 7,666 | 8,671 | 29 | 1,296 | 4,292 |
| 14 | 62 | | 37,486 | 483 | | |
| 16 | 430 | | | 1,365 | | |
| 20 | 4,512 | | | | | |

Empty cells were not reported. Examples: "Lei si siede." (6 letters), "Io sono di ritorno stanotte." (10), "I hate the heat." (8). The first sentences need picking by hand: 5 of 9 English samples at 6 letters are about death.

The approved plan quotes over 1,300 Italian sentences with 10 letters and over 11,000 with 12, all in lowercase. It does not name the pool behind those figures, so confirm them on the shippable pool before showing them anywhere.

Source: in-memory filter of 608,763 Italian and 1,320,697 English usable sentences against each key order

Status: Not re-checked. The reviewer asked for a recount on the pool that can be shipped. Basis: measured.

#### CUR-6: The generated order asks for more reaching away from the home row than classic courses, which is the price of early vocabulary

The generator is a beam search. The score is the sum of the square roots of the frequencies of the words that can be typed, minus lambda times the key cost, with a discount of 0.93 per step and a left/right balance limit of 3. The key cost is 0 for a home key, 1 for an index-finger reach or an easy top-row key, and 2 for a bottom-row stretch.

| Order | Mean cost of the first 10 keys, Italian | English |
|---|---|---|
| Rows | 0.20 | 0.30 |
| typing.com | 0.64 | 0.64 |
| Generated | 0.69 | 0.66 |
| keybr | 0.83 | 0.79 |

The recommended starting value of lambda is 0.03. Doubling it to 0.06 gives 400 Italian words instead of 645 at 10 letters, and lowers the total cost after 8 keys from 4.6 to 3.3. The costs are the researcher's own estimates. The published Carpalx effort model could not be reached because of an expired certificate.

Source: beam search with the score described above

Status: Not re-checked. The reviewer noted that the cost scale has no external source to test it against. Basis: measured, on a reasoned cost scale.

#### CUR-7: The shortage of words with the first letters is solved by searching a deeper list, not by changing the order

Words that can be typed from the top 30,000 of the blend, in the generated order:

| Letters | Italian | English |
|---|---|---|
| 4 | 24 | 20 |
| 5 | 46 | 38 |
| 6 | 99 | 100 |
| 7 | 298 | 222 |
| 8 | 550 | 417 |
| 9 | 1,374 | 991 |
| 10 | 2,605 | 1,493 |
| 12 | 7,646 | 4,054 |

- From the 7th letter on, each common new letter brings at least 50 words of the 5,000-word core that contain it.
- Rare Italian letters do not: è 4, ù 6, ì 17, é 12, k 3, w 4, x 2, y 3, j 1.
- è is rare as a word type, but the single word "è" is among the most frequent. Gate it on sentences, not on word count.
- In the rows order none of the first 12 letters brings more than 15 new Italian words.

These counts use the blend, which included the excluded Wikipedia files, and need recomputing.

Source: simulation output, count of typable words containing the newly added key (blend list)

Status: Not re-checked. Basis: measured.

#### CUR-8: One generator handles new languages and layouts without hand-written lessons, including dead keys, Shift and AltGr

It was run on CLDR Windows layouts with the raw FrequencyWords top 5,000. Each cell is words and share of tokens. The research states eight pairs but reports figures for seven.

| Language and layout | Generated, 10 keys | Rows, 10 keys | Generated, 16 keys |
|---|---|---|---|
| Italian, Italian | 674, 36% | 27, 6% | 3,534, 76% |
| English, US | 455, 35% | 58, 4% | 2,608, 59% |
| German, German | 511, 30% | 37, 5% | 2,188, 69% |
| French, AZERTY | 519, 30% | 15, 0% | 2,719, 71% |
| Spanish, Spanish | 510, 35% | 31, 7% | 2,928, 69% |
| Portuguese, Brazilian | 498, 29% | 28, 4% | 2,749, 62% |
| Italian, US | 674, 38% | 38, 6% | not listed |

- Only œ on Windows French AZERTY could not be typed.
- A beam width of 200 takes 105 to 198 ms in node. A greedy version takes 1.3 to 5.1 ms.
- A character is modelled as a sequence of skills (physical key, Shift, AltGr, dead key). A word can be typed when all its skills are known.

Source: in-memory run on eight pairs with https://github.com/unicode-org/cldr/tree/release-43-1/keyboards/windows

Status: Not re-checked. Basis: measured.

#### CUR-9: Small changes in the word list reorder letters, so the generated order must be frozen and versioned

English gives a i s t l e h r d o on subtitles and a s i d h e t n r o on the blend, with similar yield (447 and 412 words at 10 letters). In Italian the first 10 letters are the same set in both. Store the order in the pack with a version, and record a learner's progress by physical key and modifier, so that a pack update never moves or resets anybody.

The reviewer did not test stability, but counted 458 and 491 words at 10 letters for the two English orders on the same list, which agrees with the finding.

Source: generated orders from CUR-2, CUR-3 and CUR-4

Status: Not re-checked. Basis: measured.

#### CUR-10: No controlled study was found showing that any order of introducing keys makes better typists

Three searches found no comparison of home-row and mixed orders. The advantage measured on this page is a yield of words and sentences, not proven learning.

Yamaguchi and Logan (2014) report that acquiring a new association between letter and key depends on several levels of linguistic units and on the sequences before and after the key. That supports practising a new key inside many different words instead of isolated drills. The study tested people who could already type, with one key moved, so applying it to beginners is an inference.

The reviewer also found no controlled comparison. West's review (1969) says that no order has been shown to be the most advantageous; it also says that home-row or strong-finger words are easier for the student.

Source: https://doi.org/10.1037/xlm0000026 (abstract read through Europe PMC). Reviewer: https://files.eric.ed.gov/fulltext/ED018630.pdf

Status: Confirmed. Basis: read in a source (one study and a literature search).

#### CUR-11: Language and layout must be checked together, because Italian cannot be typed in full on a plain US layout

On US ANSI without dead keys only 4,846 of the top 5,000 Italian words can be typed (96.59% of tokens), and "è" itself is missing. The app should compute this for every pair, hide the words that cannot be typed and tell the learner, or suggest US International. The reviewer recomputed 4,898 words and 97.2% of tokens, also without "è".

Source: simulation of the Italian list restricted to the characters available in keyboards/windows/en-t-k0-windows.xml

Status: Confirmed. Basis: measured.

### Keyboard layouts

#### LAY-1: CLDR Keyboard 3.0 has no Italian, US, UK, German or Spanish layout, so the usable data are the older platform files at tag release-43-1

- `keyboards/3.0` in the current release (49.1, 2026-12-23) holds 13 files: bn, egy, fr, fr-test, two ja, two mt, pcm, pgd, pt-abnt2, sa, xct.
- Up to release 43 there were 209 Windows, 137 macOS, 55 ChromeOS and 175 Android files. Release 44 removed them.
- The specification says the 3.0 DTD is not compatible with earlier ones and points to v43.1 for older files.
- keybr also generates its 100 layouts from a copy of CLDR 43.
- Licence: Unicode-DFS-2016 text at v43, Unicode-3.0 now. Both are permissive; keep the notice.

Source: https://github.com/unicode-org/cldr/tree/release-43-1/keyboards ; https://github.com/unicode-org/cldr/tree/main/keyboards/3.0 ; https://github.com/unicode-org/cldr/blob/main/docs/ldml/tr35-keyboards.md

Status: Confirmed. Basis: read in a source.

#### LAY-2: The frozen CLDR 43 Windows data are still correct, with no difference from current Windows data on the eight layouts compared

- Italian, US, UK, German, French, Spanish, Brazilian and Swiss German were compared with kbdlayout.info (Windows build 10.0.29667): 0 differences in base, Shift and AltGr.
- Against xkeyboard-config, base and Shift are identical except for the extra ISO key on US, which a US ANSI board does not have.
- AltGr differs in UK (7 keys), Swiss (3) and Brazilian (1). Linux defines about 30 to 37 more AltGr characters on seven of the layouts.
- One apparent German difference was a parser error, checked with xkbcli.

The reviewer repeated the comparison for Italian only and found no difference in base, Shift and Caps, apart from the Enter and Tab entries.

Source: in-memory comparison of CLDR XML, https://kbdlayout.info/kbdit/download/cldr (and seven others) and `xkbcli compile-keymap`

Status: Confirmed for Italian. The other seven layouts are Not re-checked. Basis: measured.

#### LAY-3: "Italian layout" is at least three layouts, and the obvious macOS file is the wrong one

- Windows Italian has no `~` and no backtick at any level, so code practice must exclude them. Linux `it` has `~` on AltGr+ì.
- CLDR's `it-t-k0-osx.xml` ("Italian") is the old QZERTY arrangement, with & on the 1 key, @ left of Z and m right of L.
- `it-t-k0-osx-extended.xml` ("Italian - Pro") is the QWERTY one. It differs from Windows on only two unshifted keys, B00 and E00, where backslash and < are swapped.
- Model a layout as language, operating system variant and geometry (ISO, ANSI, ABNT2).

Source: https://github.com/unicode-org/cldr/tree/release-43-1/keyboards/osx ; the `it` symbols file of xkeyboard-config

Status: Confirmed. Basis: measured.

#### LAY-4: The layout can be detected automatically in Chromium and with a few key presses elsewhere

- `navigator.keyboard.getLayoutMap()` works in Chrome 69 and later and in Edge, not in Firefox or Safari, and is marked experimental.
- `KeyboardEvent.code` is available in every current engine (Chrome 48, Firefox 38, Safari 10.1).
- Two unshifted keys separate all ten layouts tested: the key right of L (code `Semicolon`) and code `Backslash`.

| Layout | `Semicolon` | `Backslash` |
|---|---|---|
| Italian | ò | ù |
| US | ; | \ |
| UK | ; | # |
| German | ö | # |
| French | m | * |
| Spanish | ñ | ç |
| Brazilian | ç | ] |
| Swiss | ö | $ |
| Dvorak | s | \ |
| Colemak | o | \ |

These two keys do not separate US from US International, or one operating system variant from another. The approved plan asks for three key presses. The other research topics proposed five presses or silent inference while typing.

Source: https://github.com/mdn/browser-compat-data/blob/main/api/Keyboard.json and KeyboardEvent.json ; combination search over the ten CLDR maps

Status: Confirmed for `getLayoutMap`. The claim that two key presses are enough is Not re-checked. Basis: measured.

#### LAY-5: xkeyboard-config is a safe second source, and kbdlayout.info should only be used as a cross-check

xkeyboard-config 2.49 (2026-10-21) carries permissive notices in the style of MIT, X11 and HPND in COPYING, but its format needs xkbcli or a parser. kbdlayout.info offers 217 drivers and 218 layouts as cldr, html, json, kbdtables, klc and xml. No licence statement was found there, and its KLC files carry a Microsoft copyright notice with all rights reserved.

Source: https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config (COPYING) ; https://kbdlayout.info/kbdit

Status: Confirmed for xkeyboard-config. The missing licence on kbdlayout.info is Not re-checked. Basis: read in a source.

#### LAY-6: Layout data are small enough to ship all launch layouts in the first download

Character maps (base, Shift, AltGr, dead keys) after brotli, in bytes: Italian 143, US 102, UK 165, German 262, French 256, Spanish 303, Brazilian 299, Swiss 299, Dvorak 101, US International 341. All ten compressed together take 940 bytes. Names, finger maps and geometry are not included.

Source: brotli q11 on compact strings built from CLDR release-43 XML

Status: Not re-checked. Basis: measured.

### Contributions and licence records

#### CON-1: Existing contribution formats check shape, not content, and errors get through

monkeytype's checker validates schema, duplicates, file name, registration and groups. It does not check source, licence, alphabet or code points. Its `italian_qwerty.json` has U+2018 instead of U+0027 on the apostrophe key and no AltGr level, and it passes. Adding a language or layout to monkeytype or keybr also requires editing TypeScript files.

The research proposed this format for contributions, where the registry is generated from folders:

- `languages/<bcp47>/manifest.json`: alphabet, required characters, direction, apostrophe rule, sources with SPDX identifier, reviewer.
- `languages/<bcp47>/words.tsv`, `sentences.tsv` (text, source, id, author) and `exclude.tsv` (word, severity, reason).
- `layouts/<id>.json`: operating system, geometry, keys by `KeyboardEvent.code` with up to four levels, dead keys, source.
- A versioned JSON Schema for all of them.

Its proposed automatic checks go further than the ones named in the plan: schema; NFC normalisation; characters inside the declared alphabet; U+0027 and not U+2018 or U+2019; duplicates; share of names by casing; agreement of two sources; accent errors against edited books; profanity severity; a list of allowed licences; minimum word counts at 6 and 10 letters; every alphabet character typable on at least one declared layout; maximum core size; a difference report against CLDR and xkeyboard-config; and identical output for identical input. A pull request would show the generated key order, the coverage table and random samples to a native reviewer.

Source: https://github.com/monkeytypegame/monkeytype (docs/LANGUAGES.md, docs/LAYOUTS.md, frontend/scripts/check-assets.ts, frontend/static/layouts/italian_qwerty.json) ; https://github.com/aradzie/keybr.com (docs/custom_language.md)

Status: Confirmed for the monkeytype layout file. The proposed format is a recommendation and was not reviewed. Basis: read in a source; the proposal is reasoned.

#### CON-2: REUSE 3.3 with SPDX identifiers can carry the licence record of each file, with one custom identifier

REUSE specification 3.3 is current and supports `REUSE.toml`. The tool is at v6.2.0 (2025-10-27). SPDX has CC-BY-3.0, CC-BY-4.0, CC0-1.0 and Unicode-3.0, but no CC-BY-2.0-FR, so Tatoeba content needs `LicenseRef-CC-BY-2.0-FR` plus the licence text. The research recommends recording source URL, licence, retrieval date and hash for each file there, and generating the "Sources" page from the same data.

Source: https://reuse.software/spec-3.3/ ; https://github.com/fsfe/reuse-tool/releases ; SPDX licence list

Status: Not re-checked. Basis: read in documentation.

## Parameters

"Decided" means the value is in the approved plan. "Provisional" means it is a research proposal or a value used in a measurement, to be confirmed on the data that ships.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| Core pack size | 5,000 | words | PACK-3 | decided |
| Core pack weight | about 11 | KB, compressed | PACK-1 | decided as a target |
| Core pack maximum in CI | 12 | KB, brotli | CON-1 | provisional |
| Starter words in the page | 300 | words | PACK-1 | decided; about 0.5 KB |
| First batch of sentences | 500 | sentences | PACK-1 | provisional; 6 to 7 KB |
| Extended list | up to 20,000 | words | PACK-1 | provisional; about 40 KB, loaded on demand |
| Frequency encoding | 6, log2 | bits per word | PACK-1 | provisional |
| Sources that must contain a word | at least 2 | sources | PACK-4 | provisional |
| Sentence length | 12 to 80 | characters | PACK-8 | provisional |
| Vocabulary limit for sentences | top 20,000 | words | PACK-8 | provisional |
| Letters in the first lesson | 6, in pairs | letters | CUR-7 | decided |
| Letters added each time | 2 | letters | none on this page | decided |
| Longest wait before new letters | 35 | minutes | none on this page | decided |
| Reach cost | 0, 1 or 2 | none | CUR-6 | provisional; own estimate |
| Lambda, weight of the reach cost | 0.03 | none | CUR-6 | provisional |
| Discount per step | 0.93 | factor | CUR-6 | provisional |
| Left/right balance limit | 3 | unit not stated | CUR-6 | provisional |
| Beam width | 200 | candidates | CUR-8 | provisional |
| Core words containing a new key before it unlocks | 50 | words | CUR-7 | provisional; use sentences for rare letters |
| Minimum words at 6 letters, main layout | 50 | words | CON-1 | provisional; the plan sets the check, not the value |
| Minimum words at 10 letters, main layout | 400 | words | CON-1 | provisional; same note |
| Text normalisation | NFC, apostrophe U+0027 | none | CON-1 | provisional |
| Layout data version | CLDR 43.1, tag release-43-1 | none | LAY-1 | decided |
| Key presses for manual layout detection | 3 | key presses | LAY-4 | decided; the research tested 2 |

## Options discarded

- wordfreq, FrequencyWords and Wikipedia lists: ShareAlike data, for a small gain in coverage (89.6% against 83.9% in Italian, 93.6% against 90.2% in English, partly names). See LIC-2 and PACK-3.
- Common Voice files taken from Wikipedia: the CC0 label is disputable. See LIC-1.
- monkeytype and keybr lists: copyleft licences and undocumented origin. AGPL-3.0 code would allow them, but the origin problem remains. See LIC-3.
- SUBTLEX-IT, PAISÀ, CoLFIS and itWaC: non-commercial terms or no licence found. See LIC-4.
- Tables derived from the Aalto dataset: non-commercial terms.
- One CC BY 4.0 licence for the whole pack: Tatoeba sentences must stay CC BY 2.0 FR. See LIC-1.
- An n-gram model shipped as keybr does: 16 to 23 KB for something the client builds in about 5 ms. See PACK-2.
- Rows first as the default order: 17 Italian and 32 English words after 10 letters on the blend, and no sentences until 12 to 14 letters. It remains available as a setting. See CUR-4 and CUR-5.
- Pure letter frequency, as in keybr: similar early yield and more Italian word types at 10 letters (809 against 633 on the blend), but more reaching, lower token coverage at most steps, and no accents. See CUR-4 and CUR-6.
- One new key at a time after the first six letters: the research proposed it, and the plan chose two at a time.
- A first stage with only F and J and no words: the plan starts with real letters and words, and uses the bumps of F and J to place the hands.
- Placing è by its rank in letter frequency: the rank changes with the corpus. See PACK-5.
- LDML Keyboard 3.0 as native format: only 13 files and none for the main layouts. An importer can come later. See LAY-1.
- Hand-written lessons: they do not scale to every combination of language and layout. See CUR-8.
- Decompressing brotli in JavaScript: missing in Chrome. See PACK-2.
- An optional setting to allow vulgar words: the plan always excludes them.

## Risks and open points

- Figures to recount. Everything measured on the blend or on Common Voice included Wikipedia text: PACK-4, PACK-5, PACK-8, CUR-4 (except its Google Books figures), CUR-5, CUR-7, and part of LIC-1, PACK-1, PACK-3, PACK-7 and CUR-9. The CUR-2, CUR-3, CUR-8 and CUR-11 figures come from FrequencyWords, which will not ship. Recompute all of them on the final list.
- Word source. The list that ships blends two sources, Google Books and Tatoeba, and was read by hand. The cleaned orgtre list has 10,000 words, fewer than the 20,000-word extended list and the 30,000-word list used in CUR-7.
- Final key order. The plan starts Italian with I, S, A, M, E, T and adds two letters at a time; the research generator starts with a, l, d, e, i, s and was measured without the rule on neighbouring keys. The generator must implement the plan's rules, and its yield must be measured again. The first letters for English are not stated in the plan.
- Learning effect. The order is optimised for vocabulary, not for proven learning, and the reach costs are estimates. Early keys away from the home row (mean cost 0.69 against 0.20 in Italian) may form bad finger habits if finger guidance is weak. The structure should allow comparing the generated and classic orders.
- Licence of each pack. Sentences from Tatoeba, sentences from Common Voice and words from Google Books keep different terms. The exact licence of the derived word list is not stated in the plan. Because the plan also uses Tatoeba for targeted exercises, attribution by sentence is needed throughout the course, not only for the first letters as the research proposed.
- Legal limits. The licence conclusions are not legal advice. The Leipzig page, the itWaC site and the GNU licence list could not be read. CC BY 3.0 does not cover European Union database rights.
- Editorial work. Picking the first sentences, reviewing the severity of borderline words and checking Italian and English samples need native speakers. The reviewer noted that no one was assigned and no amount of work was estimated.
- Layout maintenance. CLDR no longer maintains the Windows and macOS files, so future changes must be tracked by the project. The macOS files were not compared with a second source, US International was not among the eight layouts compared, and Caps Lock with accented letters on Linux was not tested.
- Layout detection. It is not verified that three key presses separate US from US International or tell operating system variants apart. Manual correction covers the remaining cases.
- Slow devices. Decoding and model-building times were measured in node on a desktop only. Phones and low-end laptops were not tested.
- Pack updates. A changed list changes the generated order. Without a frozen, versioned order a content update could reshuffle a learner's path (CUR-9).
- Languages beyond the Latin script. The chosen fonts do not cover Cyrillic or Greek, and Arabic and Hebrew also need right-to-left typing. The reviewer found no plan for input methods or layouts for these languages.
