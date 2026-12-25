<script lang="ts">
  import type { Held } from "../../../worker/messages";
  import { canServe, held, keep } from "../../app/worker";
  import TextButton from "../../look/TextButton.svelte";
  import Way from "../../look/Way.svelte";
  import { m } from "../../paraglide/messages";
  import { getLocale } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import Part from "../account/Part.svelte";

  let now = $state.raw<Held>();
  /** It is not possible here, and this says why. */
  let never = $state(canServe ? "" : isSecureContext ? m.offline_none() : m.offline_insecure());
  /** Somebody has pressed the button: what comes of it is said aloud. */
  let asked = $state(false);
  let taking = $state(false);
  let failed = $state(false);

  const format = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
  const inMegabytes = (bytes: number): string => format.format(bytes / 1_000_000);

  const whole = $derived(now?.missing === 0 && now.all);
  const help = $derived.by(() => {
    if (never) return never;
    if (!now) return m.offline_arriving();
    if (whole) return m.offline_all({ size: inMegabytes(now.size) });
    return m.offline_help();
  });

  $effect(() => {
    if (!canServe) return;
    // Again when the network is back.
    void app.online;
    held().then(
      (answer) => (now = answer),
      (error) => {
        // The browser refuses its room, in a private window for instance. No network is no refusal.
        if (!(error instanceof TypeError)) never = m.offline_none();
      },
    );
  });

  async function press(): Promise<void> {
    if (taking) return;
    failed = false;
    if (whole) {
      now = await keep(false);
      return;
    }
    asked = taking = true;
    // The worker answers at the end. Until then the bar grows.
    const looking = setInterval(async () => (now = await held()), 400);
    now = await keep(true);
    clearInterval(looking);
    taking = false;
    failed = now.missing > 0;
  }
</script>

<Part title={m.offline_title()} {help}>
  {#if now && !whole}
    <div class="way"><Way share={1 - now.missing / now.size} /></div>
  {/if}
  {#if now}
    <p class="line">
      {#if !whole}
        <span>{m.offline_share({ held: inMegabytes(now.size - now.missing), size: inMegabytes(now.size) })}</span>
      {/if}
      <!-- One button all the time: whoever has pressed it stays on it. -->
      <span class:taking>
        <TextButton
          label={taking ? m.offline_taking() : whole ? m.offline_less() : m.offline_take()}
          onpress={press}
        />
      </span>
    </p>
  {/if}
  <div aria-live="polite" aria-atomic="true" class:unseen={!failed}>
    {failed ? m.offline_failed() : asked && whole ? m.offline_arrived() : ""}
  </div>
</Part>

<style>
  /* With room for the corners that lean out. */
  .way {
    max-width: 46rem;
    padding-inline: 0.25rem;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
  }

  .taking :global(button) {
    text-decoration: none;
    cursor: auto;
  }
</style>
