<script lang="ts">
  import { type Snippet, onMount } from "svelte";
  import { readToken } from "../../api/client";
  import type { TokenKind } from "../../api/generated/TokenKind";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Climb, { inside } from "./Climb.svelte";
  import Closed from "./Closed.svelte";
  import { takeSecret } from "./secret";

  interface Props {
    /** What the link has to be for. */
    kind: TokenKind;
    /** The page, once the server has said that the link is good. */
    open: Snippet<[secret: string, name: string | null]>;
  }

  const { kind, open }: Props = $props();

  let secret = $state("");
  let found = $state.raw<{ secret: string; name: string | null } | "wrong">();
  const attempt = new Attempt();

  async function look(): Promise<void> {
    await attempt.run(async () => {
      const info = await readToken({ token: secret });
      found = info.kind === kind ? { secret, name: info.name } : "wrong";
    });
    if (attempt.code === "bad_token" || attempt.code === "bad_request") found = "wrong";
  }

  function read(): void {
    secret = takeSecret();
    // Somebody has just come in, and their language has read the page again.
    if (!secret && app.info?.me) return go("/", true);
    found = secret ? undefined : "wrong";
    if (secret) void look();
  }

  onMount(() => {
    read();
    // Another link, pasted over this page.
    const another = () => location.hash && read();
    addEventListener("hashchange", another);
    return () => removeEventListener("hashchange", another);
  });
</script>

{#if found === "wrong"}
  <Closed title={m.account_link_wrong()} lead={m.account_link_wrong_more()} />
{:else if found}
  {#key found}{@render open(found.secret, found.name)}{/key}
{:else if attempt.code}
  <Climb
    title={m.account_link_unread()}
    name={m.account_link_unread()}
    lead={attempt.shown}
    steps={inside()}
    here={0}
    need={210}
    label={m.account_retry_space()}
    busy={attempt.held}
    onsubmit={() => void look()}
  >
    <h2 style:--letters={m.app_retry().length}><Upright text={m.app_retry()} /></h2>
  </Climb>
{:else}
  <!-- A server that answers at once is faster than these words. -->
  <div class="wait" aria-busy="true">
    <Page ground="lilac" title={m.app_wait()} {aside} />
  </div>
{/if}

{#snippet aside()}{/snippet}

<style>
  .wait :global(main) {
    animation: appear 1ms 400ms both;
  }

  @keyframes appear {
    from {
      visibility: hidden;
    }
  }
</style>
