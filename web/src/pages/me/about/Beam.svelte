<script lang="ts">
  /** Between 0 and 1: how much of the row it takes. */
  const { share }: { share: number } = $props();
</script>

<span aria-hidden="true" style:--share={share}></span>

<style>
  span {
    display: block;
    width: calc((100% - 1rem) * var(--share));
    height: 1.25rem;
    margin: 0.375rem 0 0.375rem 0.5rem;
    background: var(--done);
    transform: skewX(var(--lean));
  }
</style>
