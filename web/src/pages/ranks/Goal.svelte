<script lang="ts">
  import params from "../../../../shared/params.json";
  import { nameOf } from "../../game/ranks";
  import type { RankState, Standing } from "../../game/types";
  import { keyboard } from "../../look/keyboard.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Upright from "../../look/Upright.svelte";
  import { type Exam, LETTERS_IN_A_WORD } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { inWords, lately } from "./speeds";
  import Tries from "./Tries.svelte";

  interface Props {
    rank: RankState;
    standing: Standing;
    /** The valid tests of the season. */
    valid: readonly Exam[];
    label: string;
    onpress: () => void;
  }

  const { rank, standing, valid, label, onpress }: Props = $props();

  const { needed, window } = params.exam;
  const told = $derived.by(() => {
    const { next } = rank;
    if (!next) return m.ranks_top();
    const speed = inWords(next.speed * LETTERS_IN_A_WORD, app.settings.unit);
    return m.ranks_goal({
      rank: nameOf(next.standing),
      speed,
      needed,
      window,
    });
  });
</script>

<!-- The rank, what the next one takes, and how far it is. -->
<h2 style:--letters={nameOf(standing).length}><Upright text={nameOf(standing)} /></h2>
<p><Upright text={told} /></p>
{#if rank.next}<Tries exams={lately(valid, rank)} tries={rank.next.tries} />{:else}<div></div>{/if}
{#if keyboard.here}<SpaceBar {label} {onpress} />{:else}<p><Upright text={m.path_touch()} /></p>{/if}
