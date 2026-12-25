<script lang="ts">
  import { tick } from "svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import {
    GAMES,
    type Game,
    gamePlace,
    lastRun,
    levelOf,
    type Test,
    testAt,
    testPlace,
    TESTS,
  } from "../../learn/free";
  import { ownPlace } from "../../learn/own";
  import Ball from "../../look/Ball.svelte";
  import Choice from "../../look/Choice.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { calm, during, HOP, type Point } from "../../look/stairs";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { partsOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { CODE, codeName } from "./code";
  import { prepare } from "../lesson/prepare";
  import { inPercent } from "../../app/numbers";
  import Shape, { type Thing } from "./Shape.svelte";

  const { runs } = app;
  const texts = $derived(app.texts);
  const code = $derived(app.settings.code);

  let test = $state.raw<Test>(
    testAt(lastRun(runs, "test")?.place ?? "") ?? { amount: 60, unit: "s", of: "words" },
  );
  /** The text that was typed last, or the newest one. */
  const own = $derived.by(() => {
    const [, id] = partsOf(lastRun(runs, "text")?.place ?? "");
    return texts.find((text) => text.id === id) ?? texts[0];
  });
  const levelIn = (game: Game) => levelOf(game, app.runs, app.path?.usual ?? 0);

  /** What was done last, if it can still be done. */
  function thingNow(): Thing {
    const [now, which] = partsOf(lastRun(runs)?.place ?? "");
    if (now === "text" && app.texts.some(({ id }) => id === which)) return now;
    if (now === "code") return now;
    return GAMES.find((game) => now === "game" && game === which) ?? "test";
  }
  let here = $state<Thing>(thingNow());

  const NAMES = {
    test: m.free_test,
    text: m.free_texts,
    rain: m.free_rain,
    echo: m.free_echo,
    beat: m.free_beat,
    code: m.free_code,
  };
  const HOW = { rain: m.free_rain_how, echo: m.free_echo_how, beat: m.free_beat_how };
  const THINGS = Object.keys(NAMES) as Thing[];

  /** What a step says before it is chosen: what there would be to type. */
  function moreOf(thing: Thing): string {
    if (thing === "test")
      return (test.unit === "s" ? m.free_test_seconds : m.free_test_count)({ amount: test.amount });
    if (thing === "text") return texts.length > 0 ? m.free_texts_count({ count: texts.length }) : "";
    if (thing === "code") return codeName(code);
    return m.free_level({ level: levelIn(thing) });
  }

  /** How much of that text is behind. Its pages come after the room, and only for who looks at them. */
  let share = $state<number>();
  $effect(() => {
    if (here === "text" && own) void measure(own.id);
  });
  async function measure(id: string): Promise<void> {
    const [text, { bookmarkOf, progressOf, readBook }] = await Promise.all([
      app.textOf(id),
      import("../../learn/books"),
    ]);
    if (text === undefined || id !== own?.id) return;
    const place = ownPlace(id);
    share = progressOf(readBook(place, "", text), bookmarkOf(place, app.runs)).share;
  }

  const press = $derived.by(() => {
    if (here !== "text") return m.free_go();
    if (!own) return m.free_add_go();
    return share && share < 1 ? m.free_go_on() : m.free_go();
  });

  /** What the space bar opens. */
  const place = $derived.by(() => {
    if (here === "text") return own && ownPlace(own.id);
    if (here === "test") return testPlace(test);
    return here === "code" ? `code:${code}` : gamePlace(here, levelIn(here));
  });
  $effect(() => prepare(place));

  let room: HTMLElement;
  /** Where the ball touched the step before. */
  let from: Point | undefined;

  const footOf = (ball: Element): Point => {
    const { left, bottom } = ball.getBoundingClientRect();
    return [left, bottom];
  };

  function choose(thing: Thing): void {
    const ball = room.querySelector(".ball > div");
    from = ball ? footOf(ball) : undefined;
    here = thing;
    // On a phone the white one may be out of sight.
    void tick().then(() => room.querySelector(".on")?.scrollIntoView({ block: "nearest" }));
  }

  function hop(ball: HTMLElement): void {
    if (!from || calm()) return;
    const to = footOf(ball);
    const away: Point = [from[0] - to[0], from[1] - to[1]];
    const frames = Array.from({ length: 21 }, (_, index) => {
      const [x, y] = during(away, [0, 0], 70, index / 20);
      return { transform: `translate(${x}px, ${y}px)` };
    });
    ball.animate(frames, HOP);
  }
</script>

<!-- A room with six things to do, each on its step. The white one is wide, and says the rest. -->
<Page ground="mint" here="free" over="wide" title={m.free_title()} name={m.free_name()}>
  <div class="room" bind:this={room} role="group" aria-label={m.free_title()}>
    {#each THINGS as thing, index (thing)}
      {@const on = thing === here}
      <div class="step" class:on class:now={on} style:--index={index}>
        <div class="shape"><Shape {thing} /></div>
        <label>
          <input type="radio" name="thing" checked={on} onchange={() => choose(thing)} />
          <b class:big={on} style:--letters={NAMES[thing]().length}><Upright text={NAMES[thing]()} /></b>
          {#if !on}<span><Upright text={moreOf(thing)} /></span>{/if}
        </label>
        {#if on}
          <div class="more">
            {#if thing === "test"}
              {#each ["s", "w"] as const as unit (unit)}
                <div class="row">
                  <Choice
                    beside
                    label={unit === "s" ? m.free_in_seconds() : m.free_in_words()}
                    options={TESTS.filter((one) => one.unit === unit).map(({ amount }) => ({
                      value: amount,
                      label: String(amount),
                    }))}
                    value={test.unit === unit ? test.amount : undefined}
                    onchoose={(amount) => (test = { ...test, unit, amount })}
                  />
                </div>
              {/each}
              <div class="row">
                <Choice
                  label={m.free_of()}
                  unseen
                  options={[
                    { value: "words", label: m.free_of_words() },
                    { value: "sentences", label: m.free_of_sentences() },
                  ]}
                  value={test.of}
                  onchoose={(of) => (test = { ...test, of })}
                />
              </div>
              {#if keyboard.here}
                <div class="row links"><TextButton label={m.free_covered()} href="/free/covered" /></div>
              {/if}
            {:else if thing === "code"}
              <div class="row many">
                <Choice
                  label={m.free_which_code()}
                  unseen
                  short
                  options={CODE.map(({ id, name }) => ({ value: id, label: name }))}
                  value={code}
                  onchoose={(id) => app.set("code", id)}
                />
              </div>
            {:else if thing === "text"}
              <p class:title={own}><Upright text={own?.title ?? m.free_texts_what()} /></p>
              {#if own}
                {#if share}
                  <p><Upright text={share < 1 ? m.path_book_at({ share: inPercent(share) }) : m.path_book_finished()} /></p>
                  <div class="bar" aria-hidden="true"><i style:width="{100 * share}%"></i></div>
                {/if}
                <div class="row links">
                  <TextButton label={m.free_text_open()} href="/free/text/{own.id}" />
                  <TextButton label={texts.length > 1 ? m.free_texts_all() : m.free_add()} href="/free/text" />
                </div>
              {/if}
            {:else}
              <p><Upright text={HOW[thing]()} /></p>
              {@const level = levelIn(thing)}
              {@const first = Math.max(1, level - 4)}
              <p class="title"><Upright text={m.free_level({ level })} /></p>
              <div class="levels" aria-hidden="true">
                {#each { length: 8 } as _, index (index)}
                  <i
                    class:behind={first + index < level}
                    class:mine={first + index === level}
                    style:--at={index}
                  ></i>
                {/each}
              </div>
            {/if}
          </div>
          <div class="go">
            {#if keyboard.here || (thing === "text" && !own)}
              <SpaceBar label={press} onpress={() => go(place ? `/type/${place}` : "/free/text")} />
            {:else}<p><Upright text={m.path_touch()} /></p>{/if}
          </div>
          <div class="ball"><div {@attach hop}><Ball x={0} y={0} /></div></div>
        {/if}
      </div>
    {/each}
  </div>
</Page>

<style>
  /* In the dark, what is off on the white step has to stay pale. */
  .room {
    /* A window that is not wide for its height, as a tablet, has room for smaller steps only. */
    --d: clamp(0.72px, min(calc(var(--height) / 810), calc(100vw / 1300)), 1.6px);
    --pale: light-dark(var(--later), color-mix(in oklab, var(--strike), var(--later) 35%));
    /* What the white step says needs this height. The others go up as far as the title lets them. */
    --low: calc(max(21.5rem, 440 * var(--d)) * (1 + 1.5 * var(--spaced)));
    --rise: clamp(
      0px,
      calc((var(--height) - var(--low) - 4.5rem - 234 * var(--d)) / 3),
      calc(27 * var(--d))
    );

    display: flex;
    gap: 6px;
    align-items: end;
    height: 100%;
    padding-left: calc(var(--margin) + var(--low) * 5 / 12);
  }

  /* Everything inside leans too: what is written has to stand up again. */
  .step {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    height: calc(var(--low) + var(--index) * var(--rise));
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .step:not(.on):hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .step:has(> label > :focus-visible) {
    z-index: 1;
    outline: 4px solid var(--ink);
    outline-offset: -2px;
  }

  .on {
    --ink: var(--on-strike);
    --later: var(--pale);

    display: flex;
    flex: none;
    flex-direction: column;
    gap: calc(8 * var(--d));
    width: max(27.5rem, calc(500 * var(--d)));
    padding: calc(16 * var(--d)) calc(28 * var(--d)) calc(24 * var(--d));
    background: var(--strike);
    color: var(--on-strike);
  }

  .shape {
    position: absolute;
    bottom: 100%;
    left: 5%;
    width: min(88%, calc(124 * var(--d)));
    color: var(--later);
    pointer-events: none;
  }

  .on .shape {
    left: calc(28 * var(--d));
    color: var(--strike);
  }

  label {
    display: grid;
    align-content: start;
    height: 100%;
    padding: calc(16 * var(--d)) 0 0 calc(14 * var(--d));
    font-size: max(1.125rem, calc(18 * var(--d)));
    line-height: 1.2;
    cursor: pointer;
  }

  .on label {
    height: auto;
    padding: 0;
  }

  b {
    font-size: max(1.125rem, calc(21 * var(--d)));
    font-weight: 700;
  }

  .big {
    font-family: var(--titles);
    font-size: min(max(2.25rem, calc(72 * var(--d))), calc(max(26rem, 460 * var(--d)) / ((0.52 + var(--spaced)) * var(--letters))));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
    white-space: nowrap;
  }

  /* The real button lies over its whole step. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .on > label > input {
    pointer-events: none;
  }

  .more {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr);
    gap: calc(10 * var(--d));
    align-content: start;
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  .title {
    font-weight: 700;
  }

  /* It stands up, and its place still follows the slope. */
  .row {
    font-size: max(1.125rem, calc(22 * var(--d)));
    transform: skewX(calc(-1 * var(--lean)));
  }

  .row :global(.label) {
    font-size: 1em;
  }

  /* More than one line of blocks: each stands on the slope, instead of all of them together. */
  @media (width >= 1120px) {
    .many {
      transform: none;
    }

    .many :global(label) {
      transform: none;
    }
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
  }

  /* The levels behind, this one, and the next ones. */
  .levels {
    display: flex;
    gap: 4px;
    align-items: end;
    height: calc(120 * var(--d));
    margin-top: calc(8 * var(--d));
  }

  .levels i {
    flex: 0 1 calc(44 * var(--d));
    height: calc(30% + 10% * var(--at));
    background: var(--later);
  }

  .levels .behind {
    background: var(--done);
  }

  .levels .mine {
    background: var(--you-on-strike);
  }

  .bar {
    --thick: max(1.25rem, calc(26 * var(--d)));

    transform: none;
  }

  .ball {
    position: absolute;
    top: 0;
    left: 70%;
    height: 0;
    transform: skewX(calc(-1 * var(--lean)));
  }

  /* There the title stands above, and the ball and the shapes need their room below it. */
  @media (width >= 1120px) and (max-height: 540px) {
    .room {
      padding-top: calc(110 * var(--d));
    }
  }

  /* Side by side they would be too narrow: the white one has a line of its own, above the others. */
  @media (width < 1120px) {
    .room {
      --low: max(6.5rem, calc(120 * var(--d)));
      --shapes: calc(84 * var(--d));

      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: calc(var(--shapes) + 1.25rem) 5px;
      align-content: space-between;
      padding: calc(var(--shapes) + 1.25rem) 0 0 calc(var(--margin) + var(--low) * 5 / 12);
    }

    .step {
      height: var(--low);
    }

    .shape {
      width: calc(1.1 * var(--shapes));
    }

    label {
      padding: 0.75rem 0 0 0.625rem;
      font-size: 1.125rem;
    }

    .on {
      z-index: 0;
      grid-column: 1 / -1;
      gap: 1rem;
      order: -1;
      width: auto;
      height: auto;
      margin-left: calc(var(--low) * -5 / 12);
      padding: 1rem 0 1.5rem;
      background: none;
      transform: none;
    }

    /* It begins outside the window, and only its end leans. */
    .on::before {
      position: absolute;
      z-index: -1;
      inset: 0 3.25rem 0 -100vw;
      background: var(--strike);
      content: "";
      transform: skewX(var(--lean));
      transform-origin: 0 0;
    }

    .on:has(> label > :focus-visible) {
      outline: none;
    }

    .on:has(> label > :focus-visible)::before {
      outline: 4px solid var(--ink);
      outline-offset: -4px;
    }

    .on :is(.big, .more > p, .ball) {
      --lean: 0deg;
    }

    .on .shape,
    .bar,
    .levels,
    .go {
      transform: skewX(var(--lean));
      transform-origin: 0 100%;
    }

    .on .shape {
      left: calc(var(--shapes) * 5 / 12);
    }

    .row {
      transform: none;
    }

    .big {
      font-size: min(max(2.25rem, calc(68 * var(--d))), calc((100vw - 6rem) / ((0.52 + var(--spaced)) * var(--letters))));
    }

    .more > p {
      max-width: calc(100% - 4.5rem);
    }

    .levels {
      margin-left: calc(40 * var(--d));
    }

    .bar {
      max-width: min(26rem, calc(100% - 3.5rem));
      margin-left: 0.5rem;
    }

    .go {
      max-width: 26rem;
      margin: 0 3.5rem 0 1.5rem;
    }

    .ball {
      left: auto;
      right: 7rem;
    }
  }

  @media (640px <= width < 1120px) {
    .room {
      --low: max(6.5rem, 22svh);
    }
  }

  @media (width < 640px) {
    .room {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  /* There is no room for the words beside their blocks. */
  @media (width < 360px) {
    .room {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .row :global(.beside) {
      display: block;
    }
  }

  /* White on white: a line says what comes now, and the shape has to be seen. */
  @media (forced-colors: active) {
    .on .shape {
      color: CanvasText;
    }

    @media (width < 1120px) {
      .on {
        outline: none;
      }

      .on::before {
        outline: 2px solid CanvasText;
      }
    }
  }
</style>
