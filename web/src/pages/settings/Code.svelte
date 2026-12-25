<script lang="ts">
  import { loadText } from "../../learn/content";
  import { bring } from "../../look/typefaces";

  const { language }: { language: string } = $props();

  const LINES = 6;
  /** Notes about the code, and what a branch leaves out. */
  const NOTE = /^\s*(?:#|\/\/|\/\*|--|<!--)/u;

  let sample = $state("");
  $effect(() => {
    let left = false;
    void Promise.all([loadText(`code/${language}`), bring("typeface.code")]).then(([text]) => {
      if (!left) sample = text.split("\n").filter((line) => line && !NOTE.test(line)).slice(0, LINES).join("\n");
      return undefined;
    }).catch(() => {});
    return () => (left = true);
  });
</script>

<!-- What somebody would type. -->
<pre aria-hidden="true" lang="en" style:--lines={LINES}>{sample}</pre>

<style>
  pre {
    min-height: calc(var(--lines) * 1.4em);
    white-space: pre-wrap;
    align-self: end;
    font:
      500 max(1.125rem, calc(20 * var(--d))) / 1.4 "typeface.code",
      monospace;
  }
</style>
