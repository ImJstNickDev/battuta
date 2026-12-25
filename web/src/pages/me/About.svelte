<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { hands } from "../path/hands.svelte";
  import Fingers from "./about/Fingers.svelte";
  import Language from "./about/Language.svelte";
  import Minute from "./about/Minute.svelte";
  import Mistakes from "./about/Mistakes.svelte";
  import Pairs from "./about/Pairs.svelte";
  import Practice from "./about/Practice.svelte";
  import Rhythm from "./about/Rhythm.svelte";
  import Runs from "./about/Runs.svelte";
  import Signs from "./about/Signs.svelte";
  import Speed from "./about/Speed.svelte";
  import Filter from "./Filter.svelte";
  import { chosenNow, filter } from "./filter.svelte";
  import { FROM_KEYS, headOf, NAMES, readyFor, type Subject, SUBJECTS } from "./heads";
  import { columnsOf, isWeekly } from "./practice";
  import { erasedBefore, readings } from "./readings.svelte";
  import { count } from "./say";

  const { params }: PageProps = $props();
  const subject = $derived<Subject>(SUBJECTS.find((one) => one === params["subject"]) ?? "speed");

  const read = readings(chosenNow, () => filter.period);
  const { runs, course, layout, speeds, keys, known } = $derived(read);
  const head = $derived(
    readyFor(subject, read) ? headOf(subject, { runs, speeds, keys, known }) : undefined,
  );
  const someErased = $derived(runs.some(({ at }) => at < erasedBefore()));
</script>

<Page
  ground="sky"
  here="me"
  name={NAMES[subject]()}
  title={head?.title ?? NAMES[subject]()}
  lead={head?.lead ?? m.me_reading()}
>
  {#if app.runs.length > 0 && subject !== "language"}<Filter {course} />{/if}
  {#if head && !head.early}
    {#if subject === "speed" && speeds}<Speed {speeds} />
    {:else if subject === "mistakes" && keys && layout}
      <Mistakes mistakes={keys.mistakes} {runs} {layout} />
    {:else if subject === "minute" && keys?.minute}<Minute minute={keys.minute} />
    {:else if subject === "practice"}
      <Practice days={columnsOf(runs, app.today)} weekly={isWeekly(runs, app.today)} />
    {:else if subject === "pairs" && keys}<Pairs {keys} language={chosenNow().language} />
    {:else if subject === "fingers" && keys && layout}<Fingers {keys} {layout} />
    {:else if subject === "signs" && keys}<Signs specials={keys.specials} />
    {:else if subject === "rhythm" && keys?.rhythm}<Rhythm rhythm={keys.rhythm} />
    {:else if subject === "language" && known}<Language {known} />
    {:else if subject === "runs"}
      {#if someErased}<p>{m.me_runs_erased()}</p>{/if}
      <Runs {runs} {course} erased={erasedBefore()} />
    {/if}
  {:else if head && hands.typing}
    <div><SpaceBar alone label={m.me_to_path()} onpress={() => go("/")} /></div>
  {/if}
  {#if FROM_KEYS.has(subject) && keys}
    {#if read.partial}<p>{m.me_partial()}</p>
    {:else if head?.early && someErased}<p>{m.me_erased()}</p>
    {:else if keys.runs > 0 && !head?.early}
      <p>{m.me_from({ count: keys.runs, letters: count(keys.letters) })}</p>
    {/if}
  {/if}

  <nav aria-label={m.me_subjects()}>
    <a href="/me">{m.me_back()}</a>
    <ul>
      {#each SUBJECTS as one (one)}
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
    gap: 0.25rem 1.75rem;
  }

  a {
    display: inline-block;
    padding: 0.25rem 0;
  }

  [aria-current] {
    font-weight: 800;
    text-decoration: none;
  }
</style>
