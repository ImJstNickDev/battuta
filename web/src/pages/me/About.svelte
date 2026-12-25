<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { isTrained } from "../../state/numbers";
  import { typedAsUsual } from "../../learn/look";
  import { lastDayOf, turnOf } from "../../learn/turns";
  import { keyboard } from "../../look/keyboard.svelte";
  import Board from "./about/Board.svelte";
  import Compare from "./about/Compare.svelte";
  import Fingers from "./about/Fingers.svelte";
  import { handsIn } from "./fingers";
  import Looks from "./about/Looks.svelte";
  import Language from "./about/Language.svelte";
  import Minute from "./about/Minute.svelte";
  import Mistakes from "./about/Mistakes.svelte";
  import Practice from "./about/Practice.svelte";
  import Rhythm from "./about/Rhythm.svelte";
  import Runs from "./about/Runs.svelte";
  import Signs from "./about/Signs.svelte";
  import Slow from "./about/Slow.svelte";
  import Speed from "./about/Speed.svelte";
  import Filter from "./Filter.svelte";
  import { chosenNow, filter } from "./filter.svelte";
  import { FROM_KEYS, headOf, NAMES, readyFor, type Subject, SUBJECTS } from "./heads";
  import { readings } from "./readings.svelte";

  const { params }: PageProps = $props();
  const subject = $derived<Subject>(SUBJECTS.find((one) => one === params["subject"]) ?? "speed");

  const read = readings(chosenNow, () => filter.period);
  const { runs, course, layout, speeds, keys, texts, known } = $derived(read);
  const about = (one: Subject) =>
    readyFor(one, read)
      ? headOf(one, { runs, speeds, keys, texts, layout, known, kind: filter.kind })
      : undefined;
  const head = $derived(about(subject));
  /** Those that have nothing to say yet are not worth a visit. */
  const others = $derived(SUBJECTS.filter((one) => one === subject || !about(one)?.early));
  /** The key logs that all of it rests on, if it needs them. */
  const rests = $derived(
    subject === "words" ? texts : FROM_KEYS.has(subject) ? keys : undefined,
  );
  const someErased = $derived(runs.some(({ at }) => at < app.erased));
  /** The title of the mistakes counts all of the runs, and slow words are only in some of them. */
  const from = $derived(
    subject === "mistakes" ? m.me_from_slips : subject === "words" ? m.me_from_texts : m.me_from,
  );
</script>

<Page
  ground="sky"
  here="me"
  name={NAMES[subject]()}
  title={head?.title ?? NAMES[subject]()}
  lead={head ? (head.lead ?? "") : m.app_wait()}
>
  {#if app.runs.length > 0 && subject !== "language"}<Filter {course} />{/if}
  {#if head && !head.early}
    {#if subject === "speed" && speeds}<Speed {speeds} raw={read.raw} old={read.old} looks={read.looks} {texts} />
    {:else if subject === "mistakes" && keys && layout}
      <Mistakes mistakes={keys.mistakes} cost={keys.cost} runs={typedAsUsual(runs)} {layout} />
    {:else if subject === "minute" && keys?.minute}<Minute minute={keys.minute} hands={handsIn(layout)} />
    {:else if subject === "practice"}
      <Practice {runs} {layout} />
    {:else if subject === "keys" && keys && layout}<Board {keys} {layout} />
    {:else if subject === "pairs" && keys}
      {@const slow = keys.times.pairs.filter(({ pair }) => keys.slow.includes(pair))}
      <Slow
        what="pairs"
        slow={slow.map((one) => ({ ...one, name: one.pair }))}
        language={chosenNow().language}
        left={(pair) => (isTrained(pair) ? undefined : lastDayOf(turnOf(app.today)))}
      >
        {#if app.settings.compare && layout}<Compare {layout} />{/if}
      </Slow>
    {:else if subject === "words" && texts}
      <Slow
        what="words"
        slow={texts.slow.map((one) => ({ ...one, name: one.word }))}
        language={chosenNow().language}
      />
    {:else if subject === "fingers" && keys && layout}<Fingers {keys} {layout} />
    {:else if subject === "signs" && keys}<Signs specials={keys.specials} />
    {:else if subject === "rhythm" && keys?.rhythm}<Rhythm rhythm={keys.rhythm} />
    {:else if subject === "language" && known}<Language {known} />
    {:else if subject === "runs"}
      {#if someErased}<p>{m.me_erased()}</p>{/if}
      <Runs {runs} {course} erased={app.erased} />
    {/if}
  {:else if head}
    {#if keyboard.here}<div><SpaceBar alone label={m.me_path_go()} onpress={() => go("/")} /></div>{/if}
    <!-- Two lines are enough for this one. -->
    {#if subject === "speed"}<Looks looks={read.looks} />{/if}
  {/if}
  {#if rests}
    {#if read.partial}<p>{m.me_partial()}</p>
    {:else if (head?.early || rests.runs === 0) && someErased}<p>{m.me_erased()}</p>
    {:else if rests.runs < runs.length && !head?.early}
      <p>{from({ count: rests.runs })}</p>
    {/if}
  {/if}

  <nav aria-label={m.me_subjects()}>
    <a href="/me">{m.me_name()}</a>
    <ul>
      {#each others as one (one)}
        <li><a href="/me/about/{one}" aria-current={one === subject ? "page" : undefined}>{NAMES[one]()}</a></li>
      {/each}
    </ul>
  </nav>
</Page>

<style>
  nav {
    display: grid;
    gap: 0.75rem;
    margin-top: 1rem;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.75rem;
  }

  a {
    display: inline-block;
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
    padding: 0.25rem 0;
  }

  [aria-current] {
    font-weight: 800;
    text-decoration: none;
  }
</style>
