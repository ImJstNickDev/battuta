<script lang="ts">
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import { CORRECTED, UNTOUCHED, WRONG } from "../../engine/typing";
  import { loadCourse } from "../../learn/content";
  import type { Course } from "../../learn/types";
  import Choice from "../../look/Choice.svelte";
  import Disc from "../../look/Disc.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { accuracyOf, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { placeName } from "./places";
  import { linesOf, type Playback, playbackOf, pressesAt } from "./playback";
  import { agoDay, clockOf, count, speedWords, timeOf } from "./say";
  import { take } from "./take";

  const { params }: PageProps = $props();
  const run = $derived(app.runs.find(({ id }) => id === params["run"]));

  let course = $state.raw<Course>();
  let played = $state.raw<Playback>();
  /** Why there is nothing to play. */
  let lost = $state<string>();
  $effect(() =>
    run
      ? take(loadCourse(run.language), (loaded) => {
          course = loaded;
        })
      : undefined,
  );
  const asked = $derived(run && { run, online: app.online });
  $effect(() =>
    asked
      ? take(
          app.strokes(asked.run.id).catch(() => undefined),
          (strokes) => {
            // With the network again, the keys can come.
            if (!strokes) lost = m.me_replay_offline();
            else if (strokes.length > 0) played = playbackOf(asked.run, strokes);
            else lost = m.me_replay_erased();
          },
        )
      : undefined,
  );

  let time = $state(0);
  let playing = $state(false);
  let pace = $state<0.5 | 1 | 2 | 4>(1);
  const presses = $derived(played ? pressesAt(played, time) : 0);
  const frame = $derived(played?.after(presses));

  $effect(() => {
    if (!playing || !played) return;
    const { length } = played;
    let before = performance.now();
    let next = requestAnimationFrame(function step(now) {
      time = Math.min(length, time + (now - before) * pace);
      before = now;
      if (time < length) next = requestAnimationFrame(step);
      else playing = false;
    });
    return () => cancelAnimationFrame(next);
  });

  function turn(): void {
    if (!playing && played && time >= played.length) time = -400;
    playing = !playing;
  }

  /** To the moment just before a mistake, so that it can be seen coming. */
  const BEFORE = 900;
  const slips = $derived(played ? played.slips.map((press) => played?.times[press] ?? 0) : []);
  const last = $derived(slips.findLast((at) => at - BEFORE < time - 300));
  const next = $derived(
    slips.find((at) => at - BEFORE > time + 1 || (time <= 0 && !playing)),
  );
  let text = $state<HTMLElement>();
  const jump = (at: number | undefined) => {
    if (at === undefined) return;
    [playing, time] = [true, Math.max(0, at - BEFORE)];
    // In a low window the controls are below it.
    text?.scrollIntoView({ block: "nearest" });
  };

  /** After the mouse the space bar still plays and stops, as the button says. */
  function release({ pointerType }: PointerEvent): void {
    if (pointerType !== "mouse") return;
    setTimeout(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  }

  /** How many letters surely fit in a line: the ball has no room above a line that has wrapped. */
  let columns = $state(80);
  /** How wide a letter is, at most, as a share of the size of the type. */
  const WIDE = 0.58;
  function measured(element: HTMLElement) {
    const measure = () => {
      const { fontSize, width } = getComputedStyle(element);
      columns = Math.floor(Number.parseFloat(width) / Number.parseFloat(fontSize) / WIDE);
    };
    let waiting = 0;
    // Other lines change the height that is being observed: that has to wait for the next frame.
    const resized = new ResizeObserver(() => (waiting = requestAnimationFrame(measure)));
    resized.observe(element);
    measure();
    return () => {
      cancelAnimationFrame(waiting);
      resized.disconnect();
    };
  }
  const lines = $derived(run && played ? linesOf(run, played.cells, columns) : []);
  const at = $derived(frame?.position ?? 0);
  const row = $derived(Math.max(0, lines.findLastIndex(({ from }) => from <= at)));
  const SEEN = 3;
  const top = $derived(Math.max(0, Math.min(row - 1, lines.length - SEEN)));

  /** With the space bar, and without it. */
  const PLAY = [m.me_replay_play(), m.me_replay()] as const;
  const STOP = [m.me_replay_stop(), m.me_replay_stop_touch()] as const;
  const PACES = [
    { value: 0.5, label: `${count(0.5, 1)}×` },
    { value: 1, label: "1×" },
    { value: 2, label: "2×" },
    { value: 4, label: "4×" },
  ] as const;
</script>

{#if run}
  <Page
    ground="sky"
    here="me"
    name={m.me_replay()}
    title={speedWords(speedOf(run.score))}
    lead="{m.me_right({ right: accuracyOf(run.score) })}. {placeName(run, course)}, {agoDay(run.day)} {timeOf(run.at)}."
  >
    {#if played && frame}
      <div class="text" {@attach measured} bind:this={text} lang={run.language} class:code={run.glue === "\n"}>
        {#each lines.slice(top, top + SEEN) as line, index (top + index)}
          <p class:now={top + index === row} class:before={top + index < row}>
            {#each line.cells as cell, column (column)}
              {@const place = line.from + column}
              {@const mark = frame.marks[place] ?? UNTOUCHED}
              <span
                class:done={place < at}
                class:wrong={place < at && (mark === WRONG || mark === CORRECTED)}
                >{#if place === at}<i class:still={!playing}><Disc /></i>{#if frame.held}<b
                    >{frame.held === " " ? "␣" : frame.held}</b
                  >{/if}{/if}{cell === "\n" ? "↵" : cell}</span
              >{/each}
          </p>
        {/each}
      </div>

      <div class="controls" role="presentation" onpointerup={release}>
        <div class="does">
          <div class="play">
            <SpaceBar
              alone
              label={(playing ? STOP : PLAY)[keyboard.here ? 0 : 1]}
              onpress={turn}
            />
          </div>
          <p class="jumps">
            {#if slips.length > 0}
              {m.me_replay_slips({ count: slips.length })}
              <TextButton
                label={m.me_replay_before()}
                disabled={last === undefined}
                onpress={() => jump(last)}
              />
              <TextButton
                label={m.me_replay_after()}
                disabled={next === undefined}
                onpress={() => jump(next)}
              />
            {:else}{m.me_no_mistakes()}{/if}
          </p>
        </div>
        <label class="line">
          <span class="unseen">{m.me_replay_where()}</span>
          <span class="slips" aria-hidden="true" style:--many={slips.length}>
            {#each slips as slip, index (index)}<i style:left="{(100 * slip) / played.length}%"
              ></i>{/each}
          </span>
          <input
            type="range"
            min="0"
            max={played.length}
            step="100"
            value={Math.max(0, time)}
            aria-valuetext={m.me_replay_at({ at: clockOf(time), all: clockOf(played.length) })}
            style:--done-share={Math.max(0, time) / played.length}
            onkeydown={(event) => {
              if (event.key !== " " || event.repeat) return;
              event.preventDefault();
              turn();
            }}
            oninput={(event) => ([playing, time] = [false, event.currentTarget.valueAsNumber])}
          />
          <span aria-hidden="true"
            >{m.me_replay_at({ at: clockOf(time), all: clockOf(played.length) })}</span
          >
        </label>
        <Choice label={m.me_replay_pace()} options={PACES} bind:value={pace} />
      </div>
    {:else if lost}
      <p>{lost}</p>
      <p class="plain" lang={run.language}>{run.lines.join(run.glue || " ")}</p>
    {:else}<p>{m.app_wait()}</p>{/if}
    <p><a href="/me/about/runs">{m.me_runs()}</a></p>
  </Page>
{:else}
  <Out
    ground="sky"
    here="me"
    title={m.me_replay_none()}
    lead={m.me_replay_none_more()}
    name={m.me_runs()}
    label={m.me_replay_none_go()}
    onpress={() => go("/me/about/runs", true)}
  />
{/if}

<style>
  .text {
    --type: clamp(1.5rem, calc(46 * var(--d)), 3.75rem);

    font-size: var(--type);
    font-kerning: none;
    font-variant-ligatures: none;
  }

  .text p {
    margin-inline: calc(-1 * var(--margin));
    padding: 0.2em var(--margin);
    line-height: 1.6;
    text-wrap: balance;
    white-space: pre-wrap;
  }

  /* The line that was being typed: ink behind the ball, white before it. */
  .text .now {
    /* Room for the ball, which would hide the line before. */
    margin-top: calc(1.1 * var(--type));
    background: var(--strike);
    color: var(--on-strike);
  }

  span {
    position: relative;
  }

  .now .done {
    padding: 0.36em 0;
    background: var(--done);
    color: var(--on-done);
  }

  /* The ink begins at the edge of the window. */
  .now .done:first-child::before {
    position: absolute;
    inset: 0 100% 0 auto;
    width: var(--margin);
    background: inherit;
    content: "";
  }

  .now .done.wrong {
    color: var(--wrong);
  }

  .wrong {
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
    text-decoration-skip-ink: none;
  }

  .text i {
    position: absolute;
    z-index: 1;
    bottom: 1.55em;
    left: calc(50% - 0.4em);
    width: 0.8em;
    height: 0.8em;
    animation: land 90ms ease-out;
  }

  .text i.still {
    animation: none;
  }

  @keyframes land {
    from {
      transform: translate(-0.4em, -0.35em);
    }
  }

  /* What was pressed instead. */
  .text b {
    position: absolute;
    z-index: 1;
    top: 1.35em;
    left: 50%;
    padding: 0 0.3em;
    background: var(--done);
    color: var(--wrong);
    font-size: 0.75em;
    font-weight: 800;
    line-height: 1.35;
    transform: translateX(-50%);
  }

  .controls {
    display: grid;
    gap: 1.25rem;
  }

  .line {
    display: block;
    max-width: 60rem;
  }

  .slips {
    display: block;
    height: 1.25rem;
    margin: 0 0.875rem;
  }

  /* A mistake is an upright notch above the line: it says where to look. */
  .slips i {
    position: absolute;
    bottom: 0;
    /* Many mistakes are thin, so that they stay apart. */
    width: clamp(1px, calc(40% / var(--many)), 4px);
    height: 100%;
    background: var(--ink);
    transform: skewX(var(--lean));
  }

  /* The ball goes along the way of the run. */
  input {
    --thumb: 1.75rem;

    display: block;
    width: 100%;
    height: max(2.25rem, var(--finger));
    margin: 0.25rem 0;
    appearance: none;
    background: linear-gradient(var(--done) 0 0) 0 / calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--done-share)) 0.5rem no-repeat, linear-gradient(var(--later) 0 0) 0 / 100% 0.5rem no-repeat;
    cursor: pointer;
  }

  input:focus-visible {
    outline-offset: 0;
  }

  input::-webkit-slider-thumb {
    width: var(--thumb);
    height: var(--thumb);
    appearance: none;
    border-radius: 50%;
    background: var(--you);
  }

  input::-moz-range-thumb {
    width: var(--thumb);
    height: var(--thumb);
    border: 0;
    border-radius: 50%;
    background: var(--you);
  }

  .does {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 2.5rem;
    align-items: center;
  }

  /* The words of the button change, and what is beside it stays. */
  .play {
    min-width: min(100%, max(20rem, calc(450 * var(--d))));
  }

  .jumps {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.5rem;
    align-items: center;
  }

  .plain {
    max-width: 48rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .text i {
      animation: none;
    }
  }
</style>
