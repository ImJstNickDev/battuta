<script lang="ts">
  import { nameOf } from "../game/ranks";
  import type { Standing } from "../game/types";
  import Emblem from "../look/Emblem.svelte";

  const { standing }: { standing: Standing } = $props();
</script>

<!-- A rank as small as a word, in a line of text. -->
<span class="rank"><Emblem {standing} size={24} /><span class="name">{nameOf(standing)}</span></span>

<style>
  .rank {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
    white-space: nowrap;
  }

  /* Between a phone and a large window its line shares the header with the sections. */
  @media (min-width: 481px) and (max-width: 1359px) {
    .name {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
