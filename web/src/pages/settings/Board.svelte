<script lang="ts">
  import { placeOf } from "../../learn/layouts";
  import type { KeyValue, Layout } from "../../learn/types";
  import type { Settings } from "../../model";

  interface Props {
    layout: Layout;
    /** The key to press now. While somebody presses, nothing is written on the others. */
    asked?: string | undefined;
    /** What came out of the keys pressed so far, by key. */
    struck?: Readonly<Record<string, string>> | undefined;
    /** Where the digits are typed: those keys are ink. */
    digits: Settings["digits"];
  }

  const { layout, asked, struck, digits }: Props = $props();

  /** The keypad, from its top row. */
  const PAD = ["789", "456", "123", "0"].flatMap((keys, row) =>
    Array.from(keys, (digit, lane) => ({ digit, row, lane })),
  );

  const written = (value: KeyValue | undefined): string =>
    typeof value === "string" ? value : (value?.dead ?? "");

  const keys = $derived(
    Object.entries(layout.keys).flatMap(([code, [plain]]) => {
      // Until somebody has pressed the key before Enter, nobody knows whether it is there.
      const place = placeOf(code, struck ? "iso" : layout.shape);
      // A letter has its capital on it, as on a real key.
      const own = written(plain);
      const text = struck ? (struck[code] ?? "") : /^\p{Ll}$/u.test(own) ? own.toUpperCase() : own;
      return place ? [{ code, text, ...place }] : [];
    }),
  );
</script>

<!-- The four rows of a keyboard and its keypad: the columns lean as they do under the fingers. -->
<div class="board" aria-hidden="true">
  <div>
    {#each keys as { code, text, row, lane } (code)}
      <span class:asked={code === asked} class:struck={struck ? struck[code] : digits === "row" && /^Digit/u.test(code)} style:--row={row} style:--lane={lane}>
        <b>{text}</b>
      </span>
    {/each}
    {#each PAD as { digit, row, lane } (digit)}
      <span
        class="pad"
        class:wide={digit === "0"}
        class:struck={!struck && digits === "keypad"}
        style:--row={row}
        style:--lane={lane}
      >
        <b>{struck ? "" : digit}</b>
      </span>
    {/each}
  </div>
</div>

<style>
  .board {
    container-type: inline-size;
  }

  .board div {
    /* Fourteen keys and what the rows are shifted by, then the keypad. */
    --key: calc(100cqi / 19.5);

    position: relative;
    height: calc(4 * var(--key));
  }

  span {
    position: absolute;
    top: calc(var(--row) * var(--key));
    left: calc((var(--lane) + 1.5 + var(--row) * 5 / 12) * var(--key));
    display: grid;
    place-content: center;
    width: calc(var(--key) - 3px);
    height: calc(var(--key) - 3px);
    background: var(--later);
    font-size: max(1rem, 0.46 * var(--key));
    line-height: 1;
    transform: skewX(var(--lean));
  }

  .pad {
    left: calc((var(--lane) + 15 + var(--row) * 5 / 12) * var(--key));
  }

  .wide {
    width: calc(2 * var(--key) - 3px);
  }

  b {
    font-weight: 700;
    transform: skewX(calc(-1 * var(--lean)));
  }

  .asked {
    background: var(--strike);
  }

  .struck {
    background: var(--done);
    color: var(--on-done);
  }

  /* There the keypad stands below, or nobody could read the keys. */
  @container (max-width: 34rem) {
    .board div {
      --key: calc(100cqi / 15);

      height: calc(8.5 * var(--key));
    }

    .pad {
      top: calc((var(--row) + 4.5) * var(--key));
      left: calc((var(--lane) + 9 + var(--row) * 5 / 12) * var(--key));
    }
  }

  @media (forced-colors: active) {
    .asked {
      outline: 3px solid CanvasText;
    }
  }
</style>
