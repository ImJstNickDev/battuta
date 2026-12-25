<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import Header from "../../app/Header.svelte";
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import Wait from "../../app/Wait.svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundEnd, soundOver } from "../../state/sounds";
  import { keyboard } from "../../look/keyboard.svelte";
  import Flight, { type Climber } from "./Flight.svelte";
  import Gate from "./Gate.svelte";
  import Listed from "./Listed.svelte";
  import { Live } from "./live.svelte";
  import { nearest, placeNow, ranked, reached } from "./race";
  import { recordOf } from "./run";
  import { MOST, told } from "./said";
  import Share from "./Share.svelte";
  import Spoken from "./Spoken.svelte";
  import Track, { type Lane } from "./Track.svelte";
  import type { Written } from "../lesson/Typing.svelte";
  import Typist from "./Typist.svelte";

  const { params }: PageProps = $props();

  const code = $derived(params["code"] ?? "");

  const REFUSED = {
    gone: { title: m.rivals_race_gone, more: m.rivals_race_gone_more },
    full: { title: m.rivals_race_full, more: m.rivals_race_full_more },
    elsewhere: { title: m.rivals_race_elsewhere, more: m.rivals_race_elsewhere_more },
    out: { title: m.rivals_guest_title, more: m.rivals_guest_more },
    old: { title: m.rivals_race_old, more: m.rivals_race_old_more },
    slow: { title: m.rivals_race_slow, more: m.rivals_race_slow_more },
    guessed: { title: m.rivals_race_guessed, more: m.rivals_race_guessed_more },
  };

  let live = $state.raw<Live>();
  /** A number: `info` is a new object every time that the network is back, and the race goes on. */
  const me = $derived(app.info?.me?.id);
  $effect(() => {
    if (me === undefined) return;
    const line = new Live(code);
    live = line;
    return () => line.leave();
  });

  const race = $derived(live?.race);
  /** Letters behind us. */
  let at = $state(0);
  const runners = $derived(
    (race?.runners ?? []).map((one) => (one.id === race?.me ? reached(one, at) : one)),
  );
  const mine = $derived(runners.find(({ id }) => id === race?.me));
  const host = $derived(runners.find(({ id }) => id === race?.host));
  const hosting = $derived(race !== undefined && race.me === race.host);
  const letters = $derived(race ? [...race.lines.join(" ")].length : 0);

  /** Everybody at the end, as a list. */
  let all = $state(false);
  /** The text is over for us, and maybe the server does not know yet. */
  let typed = $state(false);
  $effect(() => {
    if (race?.state === "counting") [typed, all, at, spoken] = [false, false, 0, ""];
  });
  /** What this page is about now. */
  const now = $derived.by(() => {
    if (!race) return "nothing";
    if (race.state === "waiting") return race.state;
    // Who is slow keeps what they have typed: the text ends first, and then its page.
    if (race.state === "over") return mine && !mine.place && !typed && at > 0 ? "typing" : "over";
    if (!mine) return "watching";
    if (typed || mine.place) return "arrived";
    // A phone watches. The first key of a real keyboard brings the text.
    return keyboard.here ? "typing" : "watching";
  });

  /** Why there is no way back into the room. Nobody loses the text under their hands for it, or a result. */
  const refused = $derived(now === "typing" || now === "over" ? undefined : live?.refused);

  const lanes = $derived(
    runners.map(
      ({ id, person, at: letter, place, here }): Lane => ({
        id,
        person,
        me: id === race?.me,
        at: place ? 1 : letter / Math.max(1, letters),
        place,
        here,
      }),
    ),
  );

  const near = $derived(race?.state === "running" ? nearest(runners, race.me) : undefined);

  /** Seconds before the start. */
  let left = $state(0);
  $effect(() => {
    if (race?.state !== "counting") {
      // The clock of the server decides, also when it is ahead of this one.
      left = 0;
      return;
    }
    const { start } = race;
    const count = () => {
      if (start === Number.POSITIVE_INFINITY) {
        left = 3;
        return;
      }
      left = Math.max(0, Math.ceil((start - performance.now()) / 1000));
      if (left > 0) next = setTimeout(count, start - performance.now() - 1000 * (left - 1));
    };
    let next: ReturnType<typeof setTimeout> | undefined;
    count();
    return () => clearTimeout(next);
  });

  // Who listens hears the place at every quarter of the text, and the end.
  let spoken = $state("");
  let quarter = 0;
  function onmove(index: number): void {
    at = index;
    live?.move(index);
    const passed = Math.floor((4 * index) / Math.max(1, letters));
    if (passed <= quarter || passed === 4 || !race) return;
    quarter = passed;
    spoken = m.rivals_race_position({ place: placeNow(runners, race.me), count: runners.length });
  }

  async function onfinish(written: Written): Promise<void> {
    typed = true;
    const record = await recordOf((await app.finish({ place: `race:${code}`, ...written })).run);
    if (record) live?.done(record);
  }

  const placeName = (place: number) =>
    [m.rivals_race_first, m.rivals_race_second, m.rivals_race_third][place - 1]?.() ?? m.rivals_race_place({ place });
  const resultOf = ({ speed, accuracy }: { speed: number | null; accuracy: number | null }) =>
    speed === null ? "" : m.rivals_race_result({ speed: told(speed), accuracy: accuracy ?? 0 });

  const lead = $derived.by(() => {
    if (!mine) return "";
    if (mine.speed !== null || now !== "over") return resultOf(mine);
    return at < letters ? m.rivals_race_time() : m.rivals_race_refused();
  });

  const people = $derived(
    ranked(runners).map(
      (one): Climber => ({
        person: one.person,
        me: one.id === race?.me,
        place: one.place ?? undefined,
        told: one.speed === null ? m.rivals_race_out() : told(one.speed),
      }),
    ),
  );
  const title = $derived(
    mine?.place ? placeName(mine.place) : now === "over" ? m.rivals_race_over() : m.rivals_race_done(),
  );
  /** The others who are not at the end yet. */
  const behind = $derived(runners.filter(({ id, place }) => id !== race?.me && !place));
  const still = $derived(behind.filter(({ here }) => here).length);

  $effect(() => {
    // The page has changed under whoever is reading it.
    if (now === "nothing" || now === "typing") return;
    void all;
    quarter = 0;
    void tick().then(toTitle);
  });

  // The place is what the title says: the first one hears all the three notes.
  const place = $derived(mine?.place);
  $effect(() => {
    if (!place) return;
    void soundEnd({ stars: place === 1 ? 3 : 1 });
    return soundOver;
  });

  onDestroy(() => live?.leave());
</script>

{#snippet track(size: "" | "large" = "")}
  <Track {lanes} {size} room={now === "waiting" ? MOST : 0} label={m.rivals_race()} />
{/snippet}

{#snippet lanesAbove()}
  <div class="above">
    {@render track()}
    <div aria-live="polite" aria-atomic="true">{live?.refused === "gone" ? m.rivals_race_closed() : live?.lost ? m.rivals_race_lost() : ""}</div>
    <div class="unseen" aria-live="polite" aria-atomic="true">{spoken}</div>
  </div>
{/snippet}

{#snippet again()}
  <div class="again">
    {#if live?.refused}<p>{m.rivals_race_closed()}</p>
    {:else if hosting}
      <SpaceBar alone deaf={1200} label={m.rivals_race_again()} onpress={() => live?.start()} />
      <p>{m.rivals_race_again_more()}</p>
    {:else if host}<p>{m.rivals_race_again_wait({ name: host.person.name })}</p>{/if}
    {#if all}<TextButton label={m.rivals_steps()} onpress={() => (all = false)} />{/if}
    <TextButton label={m.rivals_back()} href="/rivals" />
  </div>
{/snippet}

<Gate>
  {#if refused === "gone" && typed}
    <Out ground="pink" here="rivals" title={m.rivals_race_closed()} lead={m.rivals_race_closed_more()} name={m.rivals_name()} label={m.rivals_back_space()} onpress={() => go("/rivals")} />
  {:else if refused}
    {@const why = REFUSED[refused]}
    {#if refused === "old" || refused === "slow" || refused === "guessed"}
      <Out ground="pink" here="rivals" title={why.title()} lead={why.more({ most: MOST })} name={m.rivals_race()} label={m.rivals_race_return()} onpress={() => location.reload()} />
    {:else}
      <Out ground="pink" here="rivals" title={why.title()} lead={why.more({ most: MOST })} name={m.rivals_name()} label={m.rivals_back_space()} onpress={() => go("/rivals")} />
    {/if}
  {:else if now === "waiting" && race}
    <div class="battuta pink room">
      <Header here="rivals" />
      <main>
        <div class="told">
          <h1>{m.rivals_room_count({ count: runners.length })}</h1>
          <div aria-live="polite" aria-atomic="true">
            {#if runners.length === 1}{m.rivals_room_alone_more()}
            {:else}{m.rivals_room_more({ free: MOST - runners.length })}{/if}
          </div>
          <Spoken language={race.language} />
          {#if !keyboard.here}<p>{m.path_touch()}</p>{/if}
        </div>
        {@render track()}
        <div class="door">
          <div class="now">
            <p><Upright text={m.rivals_room()} /></p>
            <p class="code" aria-hidden="true"><Upright text={code} /></p>
            <p class="unseen">{Array.from(code).join(" ")}</p>
            {#if !hosting && host}<p><Upright text={m.rivals_room_wait({ name: host.person.name })} /></p>
            {:else if runners.length > 1}<SpaceBar label={m.rivals_room_go()} onpress={() => live?.start()} />
            {:else}<p><Upright text={m.rivals_room_two()} /></p>{/if}
          </div>
          <Share bare path="/race/{code}" />
        </div>
      </main>
    </div>
  {:else if now === "typing" && race}
    <!-- Another race is another text, for a page that starts again. -->
    {#key race.lines.join("\n")}
      <Typist
        name={m.rivals_race()}
        intro={m.rivals_race_ready()}
        leaving={m.rivals_race_leaving()}
        lines={race.lines}
        language={race.language}
        wait={left}
        above={lanesAbove}
        over={race.state === "over"}
        {...near && { ghost: { look: near.person.ball, at: near.at } }}
        {onmove}
        {onfinish}
        onleave={() => go("/rivals/race")}
      />
    {/key}
  {:else if now === "over"}
    <Page ground="pink" here="rivals" {title} name={m.rivals_race()} {lead} told={again} over={!all}>
      {#if all}<Listed {people} label={m.rivals_race()} />
      {:else}<Flight {people} label={m.rivals_race()} onall={() => (all = true)} />{/if}
    </Page>
  {:else if race}
    <Page
      ground="pink"
      here="rivals"
      title={!mine ? m.rivals_race_late() : now === "arrived" ? title : m.rivals_race()}
      name={m.rivals_race()}
      lead={!mine ? m.rivals_race_late_more() : now === "arrived" ? lead : m.path_touch()}
    >
      <div aria-live="polite" aria-atomic="true">
        {#if live?.lost && !mine?.place && now === "arrived"}{m.rivals_race_kept()}
        {:else if still > 0}{m.rivals_race_still({ count: still })}
        {:else if behind.length > 0}{m.rivals_race_held()}{/if}
      </div>
      {@render track("large")}
    </Page>
  {:else}
    <Wait ground="pink" here="rivals" />
  {/if}
</Gate>

<style>
  .room {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: var(--height);
  }

  .room main {
    display: grid;
    grid-template-rows: auto auto minmax(max-content, 1fr);
    grid-template-columns: minmax(0, 1fr);
    gap: calc(22 * var(--d));
    padding: calc(12 * var(--d)) var(--margin) 0;
  }

  h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
    text-wrap: balance;
  }

  .told :is(p, [aria-live]) {
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  /* A step at the bottom of the window. */
  .door {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem calc(60 * var(--d));
    align-items: end;
  }

  .now {
    --tall: calc(252 * var(--d));

    display: grid;
    align-content: space-between;
    align-self: end;
    width: min(calc(520 * var(--d)), 100% - var(--tall) * 5 / 12);
    min-height: var(--tall);
    margin-left: calc(var(--tall) * 5 / 12);
    padding: calc(14 * var(--d)) calc(28 * var(--d)) calc(20 * var(--d));
    background: var(--strike);
    color: var(--on-strike);
    font-size: max(1.125rem, calc(24 * var(--d)));
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .code {
    font-size: min(max(3.25rem, calc(92 * var(--d))), 15vw);
    font-weight: 800;
    letter-spacing: 0.04em;
    /* A code may have a g in it, and the button is right below. */
    line-height: 1.15;
  }

  .door > :global(.share) {
    padding-bottom: 2rem;
  }

  .above [aria-live]:not(.unseen) {
    /* It comes while somebody types, and no letter may move. */
    position: static;
    height: 1.75rem;
    line-height: 1.75rem;
    text-align: right;
  }

  @media (max-width: 860px) {
    .above [aria-live]:not(.unseen) {
      height: 3rem;
      line-height: 1.5rem;
      text-align: left;
    }
  }

  .again {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    margin-top: calc(22 * var(--d));
  }
</style>
