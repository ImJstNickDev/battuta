<script lang="ts">
  import { begin, type Typed } from "../../engine/session";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Lines from "../lesson/Lines.svelte";
  import { type Sheets, TextPage } from "../lesson/text";

  const { text, ondone }: { text: string; ondone: (typed: Typed) => void } = $props();

  /**
   * With one letter too many a line is over before its last key, which comes when the next line is
   * here already. Whoever types slowly needs all this time.
   */
  const LATE = 2000;

  let field: HTMLTextAreaElement;
  let frame: HTMLElement;
  let parts = $state.raw<Sheets>();

  /** Mistakes do not stop anybody here: it is about how somebody types already. */
  $effect(() => {
    if (!parts) return;
    const session = begin(field, {
      lines: [text],
      manner: "flow",
      page: new TextPage({ frame, ...parts }, [text]),
      fresh: new Set(),
      patience: Number.POSITIVE_INFINITY,
      late: LATE,
      onneed() {},
      onfinish: ondone,
    });
    field.focus({ preventScroll: true });
    return session.stop;
  });
</script>

<!-- A text as in a lesson, with nothing around it. -->
<div class="reading" bind:this={frame}>
  <Lines bind:parts language={app.settings.language} />
  <p class="unseen" id="line" lang={app.settings.language}>{text}</p>
  <textarea
    aria-label={m.start_line_here()}
    aria-describedby="line"
    autocapitalize="off"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    bind:this={field}
  ></textarea>
  <p class="lost">{m.start_line_lost()}</p>
</div>

<style>
  .reading {
    --type: clamp(1.75rem, calc(54 * var(--d)), 4.5rem);
    --strip: calc(1.9 * var(--type));
    --row: calc(2.45 * var(--type));
    --ball: calc(1.1 * var(--type));
    /* Rows to come that are in sight. */
    --ahead: 1;

    position: relative;
    margin: 0 calc(-1 * var(--margin));
    padding: calc(1.6 * var(--type)) var(--margin) 0;
    overflow-x: clip;
    font-size: var(--type);
    font-kerning: none;
    font-variant-ligatures: none;
  }

  @media (max-width: 39rem) {
    .reading {
      --ahead: 3;
    }
  }

  textarea {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
  }

  .lost {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    background: color-mix(in srgb, var(--ground), transparent 10%);
    font-size: 1.625rem;
    font-weight: 700;
    pointer-events: none;
  }

  textarea:focus + .lost {
    visibility: hidden;
  }
</style>
