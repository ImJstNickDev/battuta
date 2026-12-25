<script lang="ts">
  import params from "../../../../shared/params.json";
  import { m } from "../../paraglide/messages";

  interface Props {
    kept: number;
    /** The one of this week: still to win, or just won. */
    prize: "open" | "won";
  }

  const { kept, prize }: Props = $props();

  const most = params.streak.pauses;
  const stateOf = (index: number) => {
    if (prize === "won" && index === kept - 1) return "won";
    if (index < kept) return "done";
    return prize === "open" && index === kept ? "open" : "";
  };
</script>

<!-- The pauses put aside, and the one to win. -->
<p>
  <span>{m.rivals_pauses({ kept, most })}</span>
  <span class="blocks">{#each { length: most }, index (index)}<i class={stateOf(index)}></i>{/each}</span>
</p>

<style>
  p {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    align-items: center;
  }

  .blocks {
    display: flex;
    gap: 6px;
    padding-left: calc(1.75rem * 5 / 24);
  }

  i {
    width: 3.5rem;
    height: 1.75rem;
    background: var(--later);
    transform: skewX(var(--lean));
  }

  .done {
    background: var(--done);
  }

  .open {
    background: var(--strike);
  }

  .won {
    background: var(--you);
  }

  @media (forced-colors: active) {
    .open {
      outline: 2px solid CanvasText;
      outline-offset: -2px;
    }
  }
</style>
