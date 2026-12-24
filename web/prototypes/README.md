# Prototype

The look of Battuta, built to be typed in: a path of stops, the lessons, a game, the end of a stop and
the ranks. It uses the typing engine of the app.

```sh
pnpm prototypes   # http://127.0.0.1:8433
```

The space bar does what the button says, `Esc` leaves, the arrows go from stop to stop. The bar at the
top switches learner and theme; `F9` hides it. The address keeps the choice, so a view can be shared.

- **Simulated**: where each learner starts from (`data/progress.svelte.ts`), and the words, a small list
  written by hand (`data/words.ts`).
- **Real**: from there on, everything. Marks, points, levels and ranks come from your own key presses.
  Nothing is stored or sent: a reload starts again.

Nothing in this folder is part of the app or of its image.

## Font

Atkinson Hyperlegible Next, under the SIL Open Font License: the licence is next to the file.
`fonts/build.py` cuts it from a fixed commit of [google/fonts](https://github.com/google/fonts).
