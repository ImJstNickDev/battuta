<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import { worn } from "../../look/worn.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundTrial } from "../../state/sounds";

  interface Props {
    /** The keys are heard here whatever the settings say. */
    loud: boolean;
    /** Somebody is typing it: the space bar is a letter now, and must not buy anything. */
    begun: boolean;
  }

  let { loud, begun = $bindable() }: Props = $props();

  const letters = [...m.shop_line()];
  /** How many letters are typed. */
  let typed = $state(0);
  let back: ReturnType<typeof setTimeout> | undefined;

  function onkeydown(event: KeyboardEvent): void {
    const { key, repeat } = event;
    if ([...key].length > 1 || repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (key === " " && typed === 0) return;
    event.preventDefault();
    const right = key.toLowerCase() === letters[typed]?.toLowerCase();
    if (right) typed++;
    const ends = typed === letters.length;
    if (loud || app.settings.sounds.keys) void soundTrial(worn.voice, key, right && ends);
    if (typed === 0) return;
    begun = true;
    clearTimeout(back);
    back = setTimeout(rewind, ends ? 900 : 2500);
  }

  /** At the end, or when nobody goes on. */
  function rewind(): void {
    typed = 0;
    begun = false;
  }

  $effect(() => () => {
    clearTimeout(back);
    begun = false;
  });
</script>

<svelte:window {onkeydown} />

<!-- A line as in a lesson, with the typeface, the ball and the sound that are tried on. Whoever has
     a keyboard can type it. -->
<p style:font-family='"{worn.typeface}", "Atkinson Next", sans-serif' aria-hidden="true"
  ><span class:typed={typed > 0}>{letters.slice(0, typed).join("")}</span
  >{#if typed < letters.length}<span class="next"
      >{#key typed}<i class:hop={typed > 0}><Disc /></i>{/key}{letters[typed]}</span
    >{letters.slice(typed + 1).join("")}{/if}</p>

<style>
  /* Its corner leans as the step, but where it was typed is told letter by letter. */
  p {
    width: fit-content;
    padding: 0.55em 0 0 0.6em;
    line-height: 1.35;
    white-space: pre;
    transform: skewX(calc(-1 * var(--lean)));
  }

  .typed {
    margin-left: -0.6em;
    padding: 0.1em 0 0.1em 0.6em;
    background: var(--on-strike);
    color: var(--strike);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 0.6em 100%);
  }

  .next {
    position: relative;
    color: var(--you-on-strike);
  }

  i {
    position: absolute;
    bottom: 100%;
    left: calc(50% - 0.27em);
    width: 0.54em;
  }

  .hop {
    animation: hop 130ms ease-out;
  }

  @keyframes hop {
    from {
      transform: translate(-0.5em, 0);
    }

    50% {
      transform: translate(-0.25em, -0.2em);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hop {
      animation: none;
    }
  }
</style>
