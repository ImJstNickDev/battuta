<script lang="ts">
  import Page from "../../app/Page.svelte";
  import Parts from "../../app/Parts.svelte";
  import type { PageProps } from "../../app/routes";
  import { inFigures } from "../../app/numbers";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { door } from "../account/enter.svelte";
  import Data from "./Data.svelte";
  import { PARTS } from "./parts";
  import Played from "./Played.svelte";
  import Seen from "./Seen.svelte";
  import Typed from "./Typed.svelte";
  import Yours from "./Yours.svelte";

  const { params }: PageProps = $props();

  const PAGES = { type: Typed, play: Played, look: Seen, account: Yours, data: Data };
  const isPart = (name: string | undefined): name is keyof typeof PAGES =>
    name !== undefined && Object.hasOwn(PAGES, name);

  // An address written wrongly shows the first part: the names of the others are at its top.
  const part = $derived(isPart(params["part"]) ? params["part"] : "type");
  const Part = $derived(PAGES[part]);

  const count = $derived(app.runs.length);
  const title = $derived(
    {
      type: () => m.settings_title_type(),
      play: () => m.settings_title_play(),
      look: () => m.settings_title_look(),
      account: () => (app.info?.me ? m.settings_title_account() : m.settings_title_guest()),
      data: () => m.settings_title_data({ count, runs: inFigures(count) }),
    }[part](),
  );
  const guest = $derived(
    door.left > 0 ? m.account_out_left({ count: door.left }) : m.settings_guest_more(),
  );
  const lead = $derived(part === "account" && !app.info?.me ? guest : "");
</script>

{#snippet told()}<Parts label={m.settings_parts()} parts={PARTS} {part} />{/snippet}

<Page ground="lilac" here="settings" {title} name="{PARTS[part].name()}, {m.settings_name()}" {lead} {told}>
  <!-- The questions are what somebody looks for here. -->
  <div class="questions"><Part /></div>
</Page>

<style>
  .questions {
    --label: max(1.625rem, calc(32 * var(--d)));

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.75rem;
  }

  /* On the left the answers, on the right what they do. */
  .questions :global(.with) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.75rem 4rem;
    align-items: start;
  }

  .questions :global(.stack) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.75rem;
  }

  @media (min-width: 72rem) {
    .questions :global(.with) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
