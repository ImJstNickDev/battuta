# Prototypes

Two visual directions for Battuta, built to be typed in and compared: _Due inchiostri_ (two inks) and
_Linee_ (lines). They share the same texts, the same simulated learners and the typing engine of the
app. One of them will be chosen; the other will be deleted.

```sh
pnpm prototypes   # http://127.0.0.1:8433
```

The bar at the top switches direction, page, data and theme; `F9` hides it. The address keeps the
choice, so a view can be shared. The pages follow each other as in the app: the space bar starts the
page of the day, the results open after the last letter, and the space bar closes them on a home page
that says what comes tomorrow.

- **Simulated**: the learners of day 1, day 20 and of a finished course (`data/learner.ts`).
- **Real**: type a page to the end and the results, then the home page "I tuoi", are drawn from your
  own key presses. Nothing is stored or sent.

Nothing in this folder is part of the app or of its image.

## Fonts

Each direction loads one font: Asap for _Due inchiostri_, Atkinson Hyperlegible Next for _Linee_.
`fonts/build.py` cuts them from a fixed commit of [google/fonts](https://github.com/google/fonts). Both
are under the SIL Open Font License; the licences are next to the files.

The letters of the alphabet are not a font. `inks/letters.ts` draws them, so a letter can be exactly as
wide as the time it took. It knows the lower case letters of Italian and English, the capitals and the
signs that these texts use, and nothing else.
