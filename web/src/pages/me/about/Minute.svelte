<script lang="ts">
  import type { Cause } from "../../../metrics/run";
  import { m } from "../../../paraglide/messages";
  import type { Minute } from "../facts";
  import type { HandsInUse } from "../fingers";
  import { NAMES, type Subject } from "../heads";

  const { minute, hands }: { minute: Minute; hands: HandsInUse } = $props();

  /** Each cause, with what to do about it or the subject that tells more. */
  const WORDS: Readonly<Record<Cause, { name: () => string; more?: (hands: HandsInUse) => string; about?: Subject }>> =
    {
      mistakes: { name: m.me_cause_mistakes, about: "mistakes" },
      letters: { name: m.me_cause_slow, about: "pairs" },
      starts: { name: m.me_cause_starts, more: m.me_advice_starts },
      hesitations: { name: m.me_cause_pauses },
      capitals: { name: m.me_cause_capitals, more: m.me_advice_capitals_more },
      marks: { name: m.me_cause_marks, about: "signs" },
      space: { name: m.me_cause_space, more: m.me_advice_space },
    };

  const pieces = $derived.by(() => {
    let from = 0;
    return [{ cause: undefined, seconds: minute.typing }, ...minute.parts].map(
      ({ cause, seconds }) => {
        const start = from;
        from += seconds;
        return { cause, seconds, start };
      },
    );
  });
</script>

<!-- One minute, cut where the time goes: every piece begins where the one above it ends. -->
<ol>
  {#each pieces as { cause, seconds, start } (cause)}
    {@const { name, more, about } = cause
      ? WORDS[cause]
      : { name: m.me_piece_typing, more: undefined, about: undefined }}
    <li class:typing={!cause} style:--start={start / 60} style:--share={seconds / 60}>
      <i aria-hidden="true"></i>
      <div>
        <h2><b>{m.me_seconds_whole({ count: seconds })}</b> {name()}</h2>
        {#if more}<p>{more(hands)}</p>{/if}
        {#if about}<p><a href="/me/about/{about}">{NAMES[about]()}</a></p>{/if}
      </div>
    </li>
  {/each}
</ol>

<style>
  ol {
    --wide: 46vw;

    display: grid;
    gap: 5px;
  }

  li {
    --tall: max(4.25rem, calc(76 * var(--d)));

    display: grid;
    grid-template-columns: calc(var(--share) * var(--wide)) minmax(0, 34rem);
    gap: calc(var(--tall) * 5 / 12 + 1rem);
    align-items: center;
    padding-left: calc(var(--start) * var(--wide) + var(--tall) * 5 / 12);
  }

  i {
    height: var(--tall);
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .typing i {
    background: var(--done);
  }

  h2 {
    font-size: max(1.375rem, calc(30 * var(--d)));
    font-weight: 500;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  b {
    font-weight: 800;
  }

  p {
    font-size: 1.125rem;
    line-height: 1.3;
  }

  /* The words have no room beside their piece: they stand below it. Each line shows the whole
     minute, or a short piece would be alone on the other side of the window. */
  @media (max-width: 1000px) {
    ol {
      gap: 1.75rem;
    }

    li {
      display: block;
      padding-left: 0;
    }

    i,
    .typing i {
      --from: calc(var(--start) * 100%);
      --to: max(calc((var(--start) + var(--share)) * 100%), calc(var(--from) + 4px));

      display: block;
      height: 1.5rem;
      margin: 0 0.625rem 0.5rem;
      background: linear-gradient(
        to right,
        var(--later) var(--from),
        var(--done) var(--from) var(--to),
        var(--later) var(--to)
      );
    }
  }
</style>
