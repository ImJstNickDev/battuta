<script lang="ts" module>
  import type { Deed } from "../../engine/typing";
  import type { Typed } from "../../state/app.svelte";

  /** What a game adds to a text. */
  export interface Rules {
    /** The ball stays on the letters, and does not jump over the words. */
    readonly flat?: boolean;
    /** The page is here, with the ball. What it gives back is called at the end. */
    open?(ball: HTMLElement): () => void;
    /** A key has typed something, and the ball is above the letter at `position`. */
    press?(did: Deed["did"], position: number): void;
    /** The first key press, and every time that the page stops or goes on. */
    run?(going: boolean): void;
  }

  /** Everything but the place, which only the page knows. */
  export type Written = Omit<Typed, "place">;

  export interface TypingProps {
    /** What is being done, for who listens. */
    name: string;
    /** Of the text. */
    language: string;
    ground: string;
    lines: readonly string[];
    glue?: Glue;
    manner?: Manner;
    layout: Layout;
    /** For the characters of a text of others that the keyboard lacks: the key to press. */
    instead?: ReadonlyMap<string, string>;
    /** Every character met so far: the keys of the others are not drawn. */
    known: ReadonlySet<string>;
    /** Letters that have just arrived: the hands show them at once. */
    fresh?: string;
    /** Letters a minute, as a rule. */
    usual: number;
    /** What to do, in one sentence, until the first letter. */
    intro: string;
    /** It says something that nobody knows yet: large, and never missed. */
    first?: boolean;
    /** What each line is for. */
    notes?: readonly string[];
    /** It ends with its time, not with its text. */
    seconds?: number;
    /** It is read page after page: whoever leaves in the middle goes on from there. */
    keeps?: boolean;
    /** That time never stands still: the server measures it too. */
    strict?: boolean;
    /** The time of everybody is over, wherever the text is. */
    over?: boolean;
    /** Seconds before the keys do anything, for who starts together with others. */
    wait?: number;
    /** Somebody else on the same text: their look, and the letters that they have behind them. */
    ghost?: { readonly look: string; readonly at: number };
    onfinish: (written: Written) => void;
    /** `written`: what has to be kept of it. */
    onleave: (written?: Written) => void;
  }
</script>

<script lang="ts">
  import { type Snippet, untrack } from "svelte";
  import { cutShort } from "../../engine/cut";
  import { begin, type Slip } from "../../engine/session";
  import { characters, isBlank } from "../../engine/typing";
  import type { Layout } from "../../learn/types";
  import { afresh } from "../../look/aloud";
  import Disc from "../../look/Disc.svelte";
  import Hands from "../../look/Hands.svelte";
  import { calm, pop } from "../../look/stairs";
  import Way from "../../look/Way.svelte";
  import { worn } from "../../look/worn.svelte";
  import { figureOf, type Glue, type Manner } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { isDigit } from "../../look/keypad";
  import Keypad from "../../look/Keypad.svelte";
  import { prepareSounds, soundKey } from "../../state/sounds";
  import Count from "./Count.svelte";
  import Lost from "./Lost.svelte";
  import { BOUNCE } from "./pulse";
  import { directions, lineOf, nameOf, oneByOne, spelled } from "./say";
  import { Stay } from "./stay.svelte";
  import { TextPage } from "./text";
  import You from "./You.svelte";

  interface Props extends TypingProps {
    rules?: Rules;
    /** In place of the words in a row: what the game counts. */
    counter?: Snippet;
    /** The text is typed from memory: neither the hands nor the voice may give it away. */
    memory?: boolean;
    /** And now it cannot be seen. */
    veiled?: boolean;
    /** What to say to who listens in place of the next letter. */
    told?: string;
    /** What leaving in the middle means, said before it happens. */
    leaving?: string;
    /** Between the header and the text. It must not move the text. */
    above?: Snippet;
  }

  const {
    name,
    language,
    ground,
    lines,
    glue = " ",
    manner = "stop",
    layout,
    instead,
    known,
    fresh = "",
    usual,
    intro,
    first = false,
    notes,
    seconds = 0,
    keeps = false,
    strict = false,
    wait = 0,
    over = false,
    ghost,
    onfinish,
    onleave,
    rules,
    counter,
    memory = false,
    veiled = false,
    told,
    leaving = m.lesson_leaving(),
    above,
  }: Props = $props();

  /** After so many wrong keys in a row, somebody is looking at their hands. */
  const STUCK = 5;
  /** Without a key for so long, there is time to listen. */
  const PAUSE = 500;
  const HOUR = 3_600_000;

  const code = $derived(glue === "\n");
  /** Read once: chosen on another device, a typeface must not change a text under the fingers. */
  const face = worn.typeface;
  const chosen = untrack(() => ({ language, layout: layout.id }));
  const helped = $derived(app.settings.hands !== "never");
  const words = $derived({
    space: m.hands_space(),
    shift: m.hands_shift(),
    altGr: m.hands_alt_gr({ system: layout.system }),
    enter: m.hands_enter(),
    backspace: m.hands_backspace(),
    tab: m.hands_tab(),
  });

  let frame: HTMLElement;
  let later: HTMLElement;
  let lit: HTMLElement;
  let typed: HTMLElement;
  let gap: HTMLElement;
  let jumps: SVGElement;
  let ball = $state<HTMLElement>();
  let other = $state<HTMLElement>();
  let page = $state.raw<TextPage>();

  let wanted = $state<string>();
  /** Of a text with nothing but digits the hand never leaves the keypad, and Enter gives the space. */
  const onPad = $derived(app.settings.digits === "keypad");
  const alone = $derived(!/[^\d\s]/u.test(lines.join("")));
  const pad = $derived(onPad && (alone || isDigit(wanted)));
  let row = $state(0);
  let run = $state(0);
  let share = $state(0);
  let speed = $state(0);
  const inWords = $derived(app.settings.unit === "words");
  /** What is counted beside the way, when the text is not a game with a count of its own. */
  const counted = $derived(app.settings.count);
  const some = $derived(counted === "speed" ? speed > 0 : counted === "row" && run > 1);

  // svelte-ignore state_referenced_locally
  const stay = new Stay(() => onleave(keeps ? written?.() : undefined), { strict, keeps });

  /** What was typed so far, up to the last whole word. */
  let written: (() => Written | undefined) | undefined;
  /** Says how to go on, at the next pause. */
  let listen: (() => void) | undefined;

  // svelte-ignore state_referenced_locally
  let note = $state(intro);
  let noted = $state(true);
  /** The note is about a mistake, and not about what to do. */
  let urgent = $state(false);
  let spoken = $state("");
  /** What the note is about to say. */
  let saying = "";

  /** The letter first: whatever else a key press changes waits for the frame that shows it. */
  const afterFrame = (change: () => void) => requestAnimationFrame(() => setTimeout(change));

  function say(text: string): void {
    saying = text;
    // The words take room, too.
    afterFrame(() => {
      if (saying) [note, noted, urgent] = [saying, true, true];
    });
  }

  function hush(): void {
    [noted, saying] = [false, ""];
  }

  $effect(() => {
    if (stay.leaving) spoken = leaving;
  });

  // What is shown a second time is said a second time.
  $effect(() => {
    if (told) listen?.();
  });

  // Settings may change under the hands, from another device: the text does not start again.
  $effect(() => untrack(() => ball && stay.field && play(stay.field, ball)));

  function play(input: HTMLTextAreaElement, you: HTMLElement) {
    const cells = characters(lines.join(glue));
    const sheet = new TextPage(
      { frame, later, lit, typed, ball: you, gap, jumps },
      lines,
      glue,
      (line) => (row = line),
      rules?.flat,
    );
    page = sheet;
    let position = 0;
    /** The letter that the note is about: once it is behind, the note goes. */
    let about = -1;
    let stuck = 0;
    let slipped = "";
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let fading: ReturnType<typeof setTimeout> | undefined;

    /** Where each line begins: the spaces before the code are never typed. */
    const starts = new Map<number, string>();
    let begins = 0;
    for (const line of lines) {
      starts.set(begins + line.search(/\S|$/u), line.trimStart());
      begins += characters(line + glue).length;
    }

    /** The mistake, the line or the word that begins, and the letter with the way to it. */
    const speak = () => {
      const end = cells.findIndex((cell, at) => at > position && isBlank(cell));
      const word = cells.slice(position, end < 0 ? cells.length : end).join("");
      const line = starts.get(position);
      const begun = position > 0 && !isBlank(cells[position - 1]);
      const next = cells[position];
      const hidden = memory && !slipped;
      const text = [
        stay.caps ? m.lesson_caps() : slipped,
        told ?? "",
        begun || hidden ? "" : line ? lineOf(line) : word.length > 1 ? `${spelled(word)}.` : "",
        next === undefined || hidden ? "" : directions(layout, instead?.get(next) ?? next, onPad),
      ].join(" ");
      spoken = afresh(text, spoken);
      slipped = "";
    };
    listen = () => {
      clearTimeout(quiet);
      quiet = setTimeout(speak, PAUSE);
    };

    const slip = ({ cell, wanted: right, typed: key, held }: Slip) => {
      const again = manner === "word" && !held;
      if (!held && !again) return;
      sheet.bump(cell);
      about = cell;
      stuck += 1;
      const both = { typed: nameOf(key), wanted: nameOf(right) };
      slipped = again ? m.lesson_slip_word(both) : m.lesson_slip(both);
      say(stuck < STUCK || again ? slipped : m.lesson_slip_again(both));
    };

    void prepareSounds();
    const pace = 60_000 / usual;
    const session = begin(input, {
      lines,
      glue,
      manner,
      page: {
        mark: (cell, mark) => sheet.mark(cell, mark),
        moveCaret(cell) {
          position = cell;
          sheet.moveCaret(cell);
        },
        destroy: () => sheet.destroy(),
      },
      ...(instead && { instead }),
      fresh: new Set(memory ? "" : fresh),
      patience: memory
        ? HOUR
        : { always: 0, new: Math.max(900, 3 * pace), never: Number.POSITIVE_INFINITY }[
            app.settings.hands
          ],
      onneed(character) {
        wanted = (character && instead?.get(character)) || character;
        const how = wanted && stay.begun && !pad && oneByOne(layout, wanted);
        if (!how || urgent && noted) return;
        about = position;
        say(how);
      },
      onbegin() {
        stay.begun = true;
        hush();
      },
      onpress(did, key, ends) {
        soundKey(key, did === "wrong" || did === "held", ends);
        stay.leaving = false;
        if (did === "right") stuck = 0;
        if (about >= 0 && position > about) {
          about = -1;
          hush();
        }
        rules?.press?.(did, position);
        listen?.();
      },
      onslip: slip,
      onrealign(letters) {
        const count = Math.abs(letters);
        slipped = letters > 0 ? m.lesson_skipped({ count }) : m.lesson_added({ count });
        say(slipped);
        clearTimeout(fading);
        fading = setTimeout(() => about < 0 && hush(), 4000);
      },
      onword(now, behind, fast) {
        afterFrame(() => ([run, share, speed] = [now, behind, fast]));
      },
      onfinish({ strokes, at }) {
        stay.over = true;
        clearTimeout(quiet);
        onfinish({ ...chosen, lines, glue, manner, strokes, at });
      },
    });
    ending = () => session.finish();
    written = () => {
      const { strokes, at } = session.typed();
      const whole = cutShort(lines, manner, strokes);
      return whole && { ...chosen, ...whole, glue, manner, at };
    };
    const close = rules?.open?.(you);
    input.focus({ preventScroll: true });
    listen();
    return () => {
      listen = undefined;
      clearTimeout(quiet);
      clearTimeout(fading);
      close?.();
      session.stop();
    };
  }

  function onkeydown(event: KeyboardEvent): void {
    stay.onkeydown(event);
    // Without Num Lock its keys are arrows, and nothing would happen.
    if (/^Numpad\d$/u.test(event.code) && event.key.length > 1) say((spoken = m.lesson_num_lock()));
  }

  /** Who listens cannot see a number that goes away. */
  let waited = $state(false);
  const early = (event: Event) => {
    const leaves = event instanceof KeyboardEvent && (event.key === "Escape" || event.key === "Tab");
    if (leaves) return;
    event.stopPropagation();
    event.preventDefault();
  };
  // The text can be read before the start, not typed: a key pressed too early is not a letter.
  $effect(() => {
    if (wait <= 0) return;
    waited = true;
    frame.addEventListener("keydown", early, true);
    frame.addEventListener("beforeinput", early, true);
    return () => {
      frame.removeEventListener("keydown", early, true);
      frame.removeEventListener("beforeinput", early, true);
    };
  });

  /** The ball lands on every number, and on the first letter when the race starts. */
  $effect(() => {
    if (wait <= 0 || calm()) return;
    const bouncing = ball?.animate(BOUNCE, { duration: 1000 });
    return () => bouncing?.cancel();
  });

  $effect(() => {
    if (ghost && other) page?.follow(other, ghost.at);
  });

  let ending: (() => void) | undefined;
  $effect(() => {
    if (over) ending?.();
  });
  /** Milliseconds left. The time stands still while nobody can type, unless it is `strict`. */
  // svelte-ignore state_referenced_locally
  let left = 1000 * seconds;
  $effect(() => {
    if (!stay.going) return;
    rules?.run?.(true);
    const since = performance.now();
    const clock = seconds > 0 ? setTimeout(() => ending?.(), left) : undefined;
    return () => {
      clearTimeout(clock);
      left -= performance.now() - since;
      rules?.run?.(false);
    };
  });
</script>

<svelte:head><title>{name} - Battuta</title></svelte:head>
<svelte:window onkeydown={onkeydown} onkeyup={stay.onkeyup} onbeforeunload={stay.onbeforeunload} />

<main class="battuta lesson {ground}" class:code class:book={keeps} class:memory class:first class:unhelped={!helped} class:raced={above}>
  <header>
    <button type="button" onclick={stay.leave}>{stay.label}</button>
    {#if above}<span></span>{:else}<Way {share} {seconds} begun={stay.begun} paused={!stay.going} />{/if}
    <div class="count" class:shown={counter !== undefined || some}>
      {#if counter}
        {@render counter()}
      {:else if counted === "speed"}
        <Count value={figureOf(speed, app.settings.unit)} still />
        <span>{inWords ? m.lesson_speed_words() : m.lesson_speed_letters()}</span>
      {:else}
        <Count value={run} /><span>{m.lesson_in_a_row({ count: 2 })}</span>
      {/if}
    </div>
  </header>

  <h1 class="unseen">{name}</h1>
  {@render above?.()}
  <div
    class="reading"
    bind:this={frame}
    style:--size={app.settings.size}
    style:--face={code ? '"typeface.code", monospace' : `"${face}", "Atkinson Next", sans-serif`}
  >
    <div class="rows" class:flat={rules?.flat} class:veiled lang={language} aria-hidden="true">
      <div class="window next"><div class="sheet" bind:this={later}></div></div>
      <div class="window light"><div class="sheet" bind:this={lit}></div></div>
      <div class="window dark"><div class="sheet" bind:this={typed}></div></div>
      <i class="gap" bind:this={gap}><b>{m.hands_enter()}</b></i>
      <svg class="jumps" bind:this={jumps}></svg>
      {#if ghost}<i class="ghost" bind:this={other}><Disc look={ghost.look} /></i>{/if}
      <You bind:ball />
      {#if wait > 0}{#key wait}<b class="wait" {@attach (number) => pop(number, 1)}>{wait}</b>{/key}{/if}
    </div>
    {#if told === undefined}<p class="unseen" id="text" lang={language}>{#each lines as line, index (index)}{index > 0 ? glue : ""}{line}<br />{/each}</p>{/if}
    <textarea
      aria-label={m.lesson_field()}
      aria-describedby="intro"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      bind:this={stay.field}
      onblur={stay.onblur}
      onfocus={stay.onfocus}
    ></textarea>
    <Lost shown={stay.lost} />
  </div>

  <p class="unseen" id="intro">{intro}</p>
  <div class="notes" aria-hidden="true">
    {#if first}<p class="off">{intro}</p>{/if}
    <p class:off={!noted || stay.leaving || stay.caps} class:strong={urgent}>{note}</p>
    <p class:off={noted || stay.leaving || stay.caps}>{notes?.[row] ?? ""}</p>
    <p class="strong" class:off={!stay.leaving}>{leaving}</p>
    <p class="strong" class:off={!stay.caps || stay.leaving}>{m.lesson_caps()}</p>
  </div>
  <p class="unseen" role="status">{spoken}</p>
  <p class="unseen" aria-live="assertive">{waited && wait <= 0 ? m.lesson_go() : ""}</p>
  {#if helped}
    <!-- Both are always there: a key must not draw a whole keyboard. -->
    <div class="guide">
      <div class:off={pad}><Hands {layout} {known} wanted={pad ? undefined : wanted} {words} /></div>
      {#if onPad}<div class:off={!pad}><Keypad {layout} {known} wanted={pad ? wanted : undefined} enter={words.enter} /></div>{/if}
    </div>
  {/if}
</main>

<style>
  .lesson {
    display: grid;
    grid-template-rows: auto auto auto minmax(15rem, 1fr);
    grid-template-columns: minmax(0, 1fr);
    min-height: var(--height);
    padding: 0 var(--margin);
  }

  .raced {
    grid-template-rows: auto auto auto auto minmax(0, 1fr);
  }

  .raced .guide {
    container-type: size;
  }

  /* Half a pair of hands says nothing, and a page that scrolls would move the text. */
  @container (max-height: 13rem) {
    .raced .guide > :global(*) {
      display: none;
    }
  }

  header {
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, min(40rem, 44vw)) minmax(max-content, 1fr);
    gap: 2.5rem;
    align-items: center;
    min-height: 4.5rem;
  }

  header button {
    min-height: var(--finger);
    justify-self: start;
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  header button:hover {
    text-decoration-thickness: 2px;
  }

  .count {
    display: flex;
    gap: 0.625rem;
    justify-content: end;
    align-items: center;
    visibility: hidden;
    line-height: 1.15;
  }

  .count.shown {
    visibility: visible;
  }

  .count :global(span) {
    max-width: 8.5em;
    text-wrap: balance;
  }

  .reading {
    /* The longest line fits in the window, if its letters stay big enough to read. */
    --type: clamp(
      1.75rem,
      min(calc(54 * var(--d) * var(--size)), calc((100vw - 2 * var(--margin) - 1rem) / var(--ems, 26))),
      calc(4.5rem * var(--size))
    );
    --strip: calc(1.9 * var(--type));
    --row: calc(2.45 * var(--type));
    --ball: calc(1.1 * var(--type));
    /* Rows to come that are in sight. */
    --ahead: 1;
    --at: calc(2.3 * var(--type));
    --tall: var(--strip);
    /* Whoever types sits in front of the middle: in a very wide window the text comes nearer to it. */
    --from: max(
      var(--margin),
      min(calc(50vw - 62.5rem), calc((100vw - 1rem - var(--ems, 26) * var(--type)) / 2))
    );

    position: relative;
    margin: 0 calc(-1 * var(--margin));
    padding: var(--at) var(--margin) 0 var(--from);
    font-family: var(--face);
    font-size: var(--type);
    font-weight: 500;
    font-kerning: none;
    font-variant-ligatures: none;
  }

  /* Code is read by its shape, and a book for its story: more of it at once, and smaller. */
  .code .reading,
  .book .reading {
    --type: clamp(
      1.5rem,
      min(calc(40 * var(--d) * var(--size)), calc((100vw - 2 * var(--margin) - 1rem) / var(--ems, 26))),
      calc(3.25rem * var(--size))
    );
    --row: calc(2.2 * var(--type));
    --ahead: 2;
  }

  .unhelped .reading {
    --ahead: 3;
  }

  /* There is no room for the hands here. */
  @media (max-width: 39rem) {
    .reading {
      --ahead: 3;
    }
  }

  /* One word at a time, and nothing to come. */
  .memory .reading {
    --type: clamp(
      1.75rem,
      min(calc(84 * var(--d) * var(--size)), calc((100vw - 2 * var(--margin) - 1rem) / var(--ems, 26))),
      calc(6rem * var(--size))
    );
    --ahead: 0;
  }

  .rows {
    position: relative;
    height: calc(var(--strip) / 2 + (min(var(--ahead), var(--rows, 9) - 1) + 0.5) * var(--row));
  }

  /* The three windows look on the same text, and each one shows its part. */
  .window {
    position: absolute;
    inset: 0;
    line-height: var(--row);
  }

  .sheet {
    position: relative;
    margin-top: calc((var(--strip) - var(--row)) / 2);
    white-space: pre-wrap;
    transition: transform 160ms ease-out;
  }

  .sheet :global(.away) {
    visibility: hidden;
  }

  .next {
    clip-path: inset(var(--strip) -100vw 0);
  }

  .light,
  .dark {
    bottom: auto;
    height: var(--strip);
    clip-path: inset(0 -100vw);
  }

  .light::before,
  .dark::before {
    position: absolute;
    inset: 0 -100vw;
    background: var(--strike);
    content: "";
  }

  .light {
    color: var(--on-strike);
  }

  .dark {
    color: var(--on-done);
  }

  .dark::before {
    background: var(--done);
  }

  /* On a phone the lines break, and no word stays alone. */
  .sheet :global(p) {
    text-wrap: balance;
  }

  .code .sheet :global(p) {
    text-wrap: wrap;
  }

  /* The letter to type has the colour of the ball above it, and of its key. */
  .light :global(.now) {
    color: var(--you-on-strike);
  }

  .light :global(.wrong) {
    color: var(--wrong-on-strike);
  }

  .dark :global(.wrong) {
    color: var(--wrong);
  }

  /* A letter that slipped keeps its line, right or wrong as it is now. */
  .sheet :global(:is(.wrong, .slipped)) {
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
    text-decoration-skip-ink: none;
  }

  .dark :global(.slipped) {
    text-decoration-color: var(--wrong);
  }

  /* From memory there is only what was typed, and the letter that was wrong. */
  .memory .next .sheet,
  .veiled .light .sheet,
  .veiled .light :global(.now) {
    color: transparent;
  }

  .veiled .light :global(.wrong) {
    color: var(--wrong-on-strike);
  }

  /* Where the space goes, in the same colour. */
  .gap {
    position: absolute;
    top: calc(1.26 * var(--type));
    left: -0.2em;
    width: 0.4em;
    height: 0.12em;
    visibility: hidden;
    background: var(--you-on-strike);
  }

  .gap:global(.here) {
    visibility: visible;
  }

  /* Enter has its name, as on the key. */
  .gap b {
    position: absolute;
    bottom: 0.35em;
    left: 0.1em;
    visibility: hidden;
    color: var(--you-on-strike);
    font:
      700 0.45em "Atkinson Next",
      sans-serif;
  }

  .gap:global(.enter) b {
    visibility: visible;
  }

  /* Behind you, and smaller: the eyes stay on the letters. */
  .ghost {
    --you: var(--ink);

    position: absolute;
    top: calc(-0.7 * var(--ball));
    left: calc(-0.35 * var(--ball));
    width: calc(0.7 * var(--ball));
    transition: transform 260ms linear;
    will-change: transform;
  }

  /* Next to the ball: where the first letter is. */
  .wait {
    position: absolute;
    top: calc(-1.15 * var(--ball));
    left: calc(1.1 * var(--ball));
    font-size: calc(1.2 * var(--ball));
    font-weight: 800;
    line-height: 1;
  }

  .jumps {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(0.125 * var(--type));
  }

  .flat .jumps,
  .jumps :global(g:not(.on)),
  .jumps :global(.stumbled) {
    visibility: hidden;
  }

  textarea {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
  }

  /* All the lines lie in the same place, and change without moving anything. */
  .notes {
    display: grid;
    align-items: start;
    min-height: 1.75rem;
    margin: calc(10 * var(--d)) 0;
    font-size: max(1.125rem, calc(22 * var(--d)));
    line-height: 1.75rem;
    text-align: center;
  }

  .notes p {
    grid-area: 1 / 1;
  }

  .first .notes {
    font-size: max(1.25rem, calc(30 * var(--d)));
    font-weight: 700;
    line-height: 1.25;
  }

  .first .notes p {
    justify-self: center;
    max-width: 36em;
    text-wrap: balance;
  }

  .strong {
    font-weight: 700;
  }

  .off {
    visibility: hidden;
  }

  .guide {
    position: relative;
  }

  @media (prefers-reduced-motion: reduce) {
    .ghost {
      transition: none;
    }
  }

  @media (max-width: 860px) {
    header {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 1rem;
    }

    .count {
      font-size: 1.0625rem;
    }
  }

  /* The number alone: its words would leave no room for the bar. */
  @media (max-width: 480px) {
    .count > :global(span) {
      display: none;
    }
  }

  /* A window that a large zoom has made very low: what to do has to be in sight, under the line. */
  @media (max-height: 20rem) {
    header {
      min-height: 2.75rem;
    }

    .lesson .reading {
      --at: calc(1.7 * var(--type));
      --ahead: 0;
    }

    .notes {
      margin: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      transition: none;
    }

    .jumps {
      display: none;
    }
  }
</style>
