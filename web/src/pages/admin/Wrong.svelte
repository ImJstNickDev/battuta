<script lang="ts">
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";

  interface Props {
    text: string;
    onagain?: () => void;
    /** At the foot of the window: whoever presses far down in a long page has to see it. */
    afloat?: boolean;
  }

  const { text, onagain, afloat = false }: Props = $props();
</script>

<!-- What went wrong, and what to do. It is heard at once. -->
<div aria-live="assertive" aria-atomic="true" class:afloat={afloat && text}>
  {#if text}
    <b>{text}</b>
    {#if onagain}<TextButton label={m.admin_again()} onpress={onagain} />{/if}
  {/if}
</div>

<style>
  .afloat {
    position: fixed;
    z-index: 4;
    right: 0;
    bottom: 0;
    left: 0;
    padding: 1rem var(--margin);
    background: var(--done);
    color: var(--on-done);
  }
</style>
