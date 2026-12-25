<script lang="ts">
  import type { Snippet } from "svelte";
  import Page from "../../app/Page.svelte";
  import Parts from "../../app/Parts.svelte";
  import { m } from "../../paraglide/messages";
  import type { Asking } from "./asking.svelte";
  import { PARTS, type PartName } from "./parts";
  import Wrong from "./Wrong.svelte";

  interface Props {
    /** The part that is open. */
    part: PartName;
    title: string;
    lead?: string;
    /** What the page has to read before it can show anything. */
    reading?: Asking;
    onagain?: () => void;
    children?: Snippet;
  }

  const { part, title, lead = "", reading, onagain, children }: Props = $props();
</script>

{#snippet told()}<Parts label={m.admin_name()} parts={PARTS} {part} />{/snippet}

<Page ground="sky" here="admin" {title} name="{PARTS[part].name()}, {m.admin_name()}" {lead} {told}>
  {#if reading?.wrong}<Wrong text={reading.wrong} {...onagain && { onagain }} />{/if}
  {@render children?.()}
</Page>
