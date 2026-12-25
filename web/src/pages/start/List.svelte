<script lang="ts">
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import type { Layout } from "../../learn/types";
  import { m } from "../../paraglide/messages";
  import { ASKED, writtenOn } from "./keyboard";
  import Question from "./Question.svelte";
  import { inWords, titleOf } from "./words";

  interface Props {
    layouts: readonly Layout[];
    /** What the three keys write, when none of these keyboards does. */
    written: readonly string[];
    onfound: (layout: Layout) => void;
    onkeys: () => void;
  }

  const { layouts, written, onfound, onkeys }: Props = $props();
</script>

<!-- Every keyboard by its three keys: whoever does not know its name can look at their own. -->
<Question
  title={written.length > 0 ? m.start_list_unknown() : m.start_list()}
  lead={written.length > 0
    ? m.start_list_unknown_more({ keys: inWords(written) })
    : m.start_list_more()}
  over={false}
>
  <ul>
    {#each layouts as layout (layout.id)}
      <li>
        <button type="button" onclick={() => onfound(layout)}>
          <span class="keys">
            <i class="from"><Upright text="L" /></i>
            {#each ASKED as code, index (code)}
              <i><Upright text={writtenOn(layout, index) ?? m.hands_enter()} /></i>
            {/each}
          </span>
          <b>{titleOf(layout)}</b>
          {#if typeof layout.keys["Quote"]?.[0] === "object"}<span>{m.start_list_dead()}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  <p class="ways"><TextButton label={m.start_list_back()} onpress={onkeys} /></p>
</Question>

<style>
  ul {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr);
    gap: calc(20 * var(--d)) calc(36 * var(--d));
  }

  .ways,
  button > span:last-child {
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  li,
  button {
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    align-items: center;
  }

  @media (max-width: 860px) {
    button {
      grid-template-columns: auto;
      gap: 0.25rem;
      justify-content: start;
    }
  }

  .keys {
    display: flex;
    gap: 4px;
    /* The first corner stands at the margin. */
    margin: 0 0.5rem 0 calc(var(--tall) * 5 / 12);
    --tall: min(max(3.25rem, calc(80 * var(--d))), 15vw);
  }

  i {
    display: grid;
    place-content: center;
    min-width: var(--tall);
    height: var(--tall);
    padding: 0 0.6em;
    background: var(--later);
    font-size: calc(0.45 * var(--tall));
    font-style: normal;
    font-weight: 700;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .from {
    background: var(--done);
    color: var(--on-done);
  }

  button:hover i:not(.from) {
    background: var(--strike);
    color: var(--on-strike);
  }

  b {
    font-size: max(1.625rem, calc(44 * var(--d)));
    line-height: 1.1;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  button:hover b {
    text-decoration: underline 3px;
    text-underline-offset: 0.2em;
  }
</style>
