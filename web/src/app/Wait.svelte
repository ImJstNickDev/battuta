<script lang="ts">
  import { m } from "../paraglide/messages";
  import Header, { type Section } from "./Header.svelte";

  interface Props {
    /** Without one, that of the last visit. */
    ground?: string;
    /** The section whose page is on its way, when it is known. */
    here?: Section;
  }

  const { ground = "", here }: Props = $props();
</script>

<!-- In place of a page that waits for the server or for a part of its own. -->
<div class="battuta {ground}" class:unknown={!here} aria-busy="true">
  <Header {here} waiting />
  <p class="unseen">{m.app_wait()}</p>
</div>

<style>
  div {
    min-height: var(--height);
  }

  /* Most of the times nobody sees it: it waits for a fifth of a second. */
  .unknown {
    animation: appear 1ms 200ms both;
  }

  @keyframes appear {
    from {
      visibility: hidden;
    }
  }
</style>
