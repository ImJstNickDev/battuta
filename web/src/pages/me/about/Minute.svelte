<script lang="ts">
  import { m } from "../../../paraglide/messages";
  import type { Cause } from "../../../metrics/run";
  import type { Minute } from "../facts";

  const { minute }: { minute: Minute } = $props();

  /** Each cause, what to do about it, and the subject that tells more. */
  const WORDS: Readonly<Record<Cause, { name: () => string; more: () => string; about?: string }>> =
    {
      mistakes: { name: m.me_cause_mistakes, more: m.me_cause_mistakes_more, about: "mistakes" },
      letters: { name: m.me_cause_slow, more: m.me_cause_slow_more, about: "pairs" },
      starts: { name: m.me_cause_starts, more: m.me_cause_starts_more },
      hesitations: { name: m.me_cause_pauses, more: m.me_cause_pauses_more },
      capitals: { name: m.me_cause_capitals, more: m.me_cause_capitals_more, about: "signs" },
      marks: { name: m.me_cause_marks, more: m.me_cause_marks_more, about: "signs" },
      space: { name: m.me_cause_space, more: m.me_cause_space_more },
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
      : { name: m.me_cause_typing, more: m.me_cause_typing_more, about: undefined }}
    <li class:typing={!cause} style:--start={start / 60} style:--share={seconds / 60}>
      <i aria-hidden="true"></i>
      <div>
        <h2><b>{m.me_seconds_whole({ count: seconds })}</b> {name()}</h2>
        <p>
          {more()}
          {#if about}<a href="/me/about/{about}">{m.me_look()}<span class="unseen"> {name()}</span></a>{/if}
        </p>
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

  /* The words have no room beside their piece: they stand below it. */
  @media (max-width: 1000px) {
    ol {
      --wide: calc(100vw - 2 * var(--margin) - 2rem);

      gap: 1.25rem;
    }

    li {
      --tall: 2.75rem;

      display: block;
      padding-left: 0;
    }

    i {
      display: block;
      width: calc(var(--share) * var(--wide));
      min-width: 4px;
      margin: 0 0 0.375rem calc(var(--start) * var(--wide) + var(--tall) * 5 / 12);
    }
  }
</style>
