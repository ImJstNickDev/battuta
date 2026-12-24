<script lang="ts">
  const { text }: { text: string } = $props();
</script>

<!-- Inside a leaning box the words stand up one by one: the lines follow the slope. -->
{#each text.split(" ") as word, index (index)}{index > 0 ? " " : ""}<span>{word}</span>{/each}

<style>
  span {
    display: inline-block;
    transform: skewX(calc(-1 * var(--lean)));
  }
</style>
