<script lang="ts">
  import { tick } from "svelte";
  import { whoIsOnRidges } from "../../learn/layouts";
  import { afresh } from "../../look/aloud";
  import Fingers from "../../look/Fingers.svelte";
  import Hands from "../../look/Hands.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import type { Layout } from "../../learn/types";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Question from "./Question.svelte";
  import Sitting from "./Sitting.svelte";

  const { layout, ondone, onback }: { layout: Layout; ondone: () => void; onback: () => void } = $props();

  /** The two keys with a ridge: the first ones that anybody strikes here. */
  const HOME = ["f", "j"];
  const known = new Set(HOME);

  const words = $derived({
    space: m.hands_space(),
    shift: m.hands_shift(),
    altGr: m.hands_alt_gr({ system: layout.system }),
    enter: m.hands_enter(),
    backspace: m.hands_backspace(),
    tab: m.hands_tab(),
  });

  let struck = $state(0);
  /** Somebody does not use all the fingers: the question takes the place of the drawing. */
  let asked = $state(app.settings.fingers.length > 0);
  let you: HTMLElement;

  /** The link goes away: the focus goes to the first finger. */
  async function ask(): Promise<void> {
    asked = true;
    await tick();
    you.querySelector("input")?.focus();
  }
  let note = $state("");

  function onkeydown(event: KeyboardEvent): void {
    const { key, repeat, ctrlKey, altKey, metaKey } = event;
    const wanted = HOME[struck];
    if (repeat || ctrlKey || altKey || metaKey || key.length > 1 || !wanted) return;
    if (event.target instanceof Element && event.target.closest("button, a, input") && key === " ") return;
    event.preventDefault();
    if (key.toLowerCase() !== wanted) {
      note = afresh(m.start_ready_wrong({ key: wanted.toUpperCase() }), note);
      return;
    }
    struck += 1;
    note = "";
    if (struck === HOME.length) ondone();
  }
</script>

<svelte:window {onkeydown} />

<Question title={struck === 0 ? m.start_ready({ who: whoIsOnRidges(layout) }) : m.start_ready_next()} lead={m.start_ready_more()} {note}>
  {#snippet more()}
    <p class="ways">
      <TextButton label={m.start_ready_go()} onpress={ondone} />
      {#if !asked}
        <TextButton label={m.start_ready_fingers()} onpress={() => void ask()} />
      {/if}
      <TextButton label={m.start_line_back()} onpress={onback} />
    </p>
  {/snippet}
  <div class="scene">
    <div class="you" class:asked bind:this={you}>
      {#if asked}
        <Fingers out={app.settings.fingers} onchoose={(out) => app.set("fingers", out)} />
      {:else}<Sitting />{/if}
    </div>
    <div class="hands"><Hands {layout} {known} wanted={HOME[struck]} {words} /></div>
  </div>
</Question>

<style>
  .scene {
    position: relative;
    min-height: 100%;
  }

  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
  }

  /* The hands stand where the first stop will have them. */
  .hands {
    position: absolute;
    inset: auto 0 0;
    height: max(16rem, calc(330 * var(--d)));
  }

  .you {
    position: absolute;
    top: 0;
    right: calc(1.5 * var(--margin));
    width: min(38vw, calc(440 * var(--d)));
  }

  /* Its words begin after those of the title. */
  .asked {
    right: var(--margin);
    width: min(38vw, calc(400 * var(--d)));
  }

  /* The title reaches it there: it moves down, as far as the hands let it. */
  @media (min-width: 1001px) and (max-aspect-ratio: 159/100) {
    .you {
      top: calc(76 * var(--d));
      width: calc(370 * var(--d));
    }
  }

  /* Below the title, or nowhere: it stands beside it only in a wide window. */
  @media (min-width: 641px) and (max-width: 1000px) {
    .you {
      top: 14rem;
      width: 24rem;
    }
  }

  @media (min-width: 641px) and (max-width: 1000px) and (max-height: 920px) {
    .you {
      display: none;
    }
  }

  /* There is no room for all the fingers: the two that matter are in the middle. */
  @media (max-width: 640px) {
    .scene {
      display: grid;
      grid-template-rows: auto 19rem;
      grid-template-columns: minmax(0, 1fr);
      gap: 3rem;
      align-content: space-between;
      padding-top: 1.5rem;
      overflow: hidden;
    }

    .you,
    .hands {
      position: relative;
      inset: auto;
      width: auto;
    }

    .you {
      margin: 0 var(--margin) 0 7.5rem;
    }

    .asked {
      margin-left: var(--margin);
    }

    .hands {
      left: 50%;
      width: 54rem;
      height: auto;
      translate: -50%;
    }
  }
</style>
