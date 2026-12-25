<script lang="ts" module>
  import { m } from "../../paraglide/messages";

  /** A step of the way: a question still to come, or what somebody has answered to it. */
  export interface Step {
    readonly name: string;
    /** Goes back to the question. */
    readonly onchange?: () => void;
  }

  /** Where one question is all there is, the steps after it say what is behind the door. */
  export const inside = (): readonly Step[] => [
    { name: "" },
    ...[m.path_name, m.ranks_name, m.rivals_name, m.shop_name].map((name) => ({ name: name() })),
  ];
</script>

<script lang="ts">
  import { type Snippet, untrack } from "svelte";
  import Page from "../../app/Page.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { go } from "../../app/router.svelte";
  import { app } from "../../state/app.svelte";
  import { getLocale, locales } from "../../paraglide/runtime";
  import { door } from "./enter.svelte";
  import { ownName } from "./languages";
  import { remember, type Typed } from "./secret";

  interface Props {
    title: string;
    /** For the tab of the browser. */
    name: string;
    lead?: string;
    /** What has to stand below the lead. */
    told?: Snippet;
    steps: readonly Step[];
    here: number;
    /** Height that the white step needs, in design pixels. */
    need?: number;
    /** What the one button does. */
    label: string;
    busy?: boolean;
    /** What to find again in another language. */
    typed?: Typed;
    onsubmit: () => void;
    /** What has been answered on other steps: the browser remembers name and password together. */
    kept?: Snippet;
    /** What the white step holds. */
    children: Snippet;
  }

  const {
    title,
    name,
    lead = "",
    told,
    steps,
    here,
    need = 300,
    label,
    busy = false,
    typed = {},
    onsubmit,
    kept,
    children,
  }: Props = $props();

  /** Where the ball comes from: the step before, or a later one when somebody goes back. */
  // svelte-ignore non_reactive_update
  let from = untrack(() => here - 1);
  $effect(() => void (from = here));

  /** Only a long name is written smaller: the other steps look all the same. */
  function longest(text: string): number | undefined {
    const letters = Math.max(...text.split(" ").map((word) => word.length));
    return letters > 9 ? letters : undefined;
  }

  const guests = $derived(app.info?.guests && (!app.info.me || app.gone));

  async function playAsGuest(): Promise<void> {
    if (app.gone) await app.change(app.gone);
    go("/");
  }

  /** The page is read again, with its new words. */
  function speak(locale: string): void {
    remember(typed);
    app.set("locale", locale);
  }

  function send(event: SubmitEvent): void {
    event.preventDefault();
    if (!busy) onsubmit();
  }
</script>

<!-- One question on each step. The form is the same all the way, for the managers of passwords. -->
<Page over ground="lilac" {title} {name} {lead} {aside} {...told && { told }}>
  <form class:tall={need > 350} onsubmit={send} novalidate>
    {@render kept?.()}
    {#key here}
      <Stairs count={steps.length} {here} {from} {need}>
        {#snippet step(index, state)}
          {@const one = steps[index]}
          {#if index === here}
            <div class="strike asked">
              <div class="answer">{@render children()}</div>
              <SpaceBar submit {label} {busy} />
            </div>
          {:else if one}
            <div class="sign" style:--letters={longest(one.name)}>
              <p><Upright text={one.name} /></p>
              {#if state === "done" && one.onchange}
                <p class="back">
                  <TextButton label={m.account_change()} about={one.name} onpress={one.onchange} />
                </p>
              {/if}
            </div>
          {/if}
        {/snippet}
      </Stairs>
    {/key}
  </form>
</Page>

{#snippet aside()}
  {#if !door.waiting}
    {#if guests}<TextButton label={m.account_guest_play()} onpress={() => void playAsGuest()} />{/if}
    <!-- Whoever is asked for a name can read first what is kept of them. -->
    {#if !app.info?.setup}<TextButton label={m.settings_privacy_name()} href="/privacy" />{/if}
    {#each locales.filter((locale) => locale !== getLocale()) as locale (locale)}
      <span lang={locale}><TextButton label={ownName(locale)} onpress={() => speak(locale)} /></span>
    {/each}
  {/if}
{/snippet}

<style>
  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  /* Here words take more lines than anywhere else. */
  @media (max-width: 480px) {
    .tall {
      min-height: 28rem;
    }
  }

  /* Written as it will be when the ball lands: the step uncovers it while it grows. */
  .asked:global(.strike) {
    width: var(--wide);
    height: var(--tall);
  }

  :global(.step:not(.now):has(> .asked)) {
    overflow: clip;
  }

  .asked {
    grid-template-rows: minmax(0, 1fr) auto;
  }

  @media (max-width: 360px) {
    .asked:global(.strike) {
      padding: 0.375rem 0.5rem 0.75rem;
    }
  }

  .sign {
    padding: calc(14 * var(--d)) 0 0 max(0.5rem, calc(40 * var(--d) - 1.35rem));
    /* The longest word of a name fits, down to what can still be read. */
    font-size: max(1rem, min(calc(24 * var(--d)), calc((var(--narrow) - 2.75rem) / ((0.58 + var(--spaced)) * var(--letters, 1)))));
    font-weight: 700;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }

  .back {
    font-size: max(1rem, calc(20 * var(--d)));
    font-weight: 500;
    /* One line stands up as one piece. */
    transform: skewX(calc(-1 * var(--lean)));
  }
</style>
