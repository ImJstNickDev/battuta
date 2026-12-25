<!-- Every sound of the app, to listen to. Only `pnpm dev` has this page: its words are not for
     anybody who learns to type, so they are not translated. -->
<script lang="ts">
  import Page from "../../app/Page.svelte";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import {
    type End,
    playEnd,
    playKey,
    playMistake,
    playSample,
    prepare,
    setVolume,
  } from "../../look/sounds/player";
  import { VOICES } from "../../look/sounds/voices";
  import TextButton from "../../look/TextButton.svelte";
  import { app } from "../../state/app.svelte";
  import Sounds from "../settings/Sounds.svelte";

  const LINE = 40;
  const voices = Object.keys(VOICES).map((name) => {
    const short = name.replace("voice.", "");
    return { value: name, label: short[0]!.toUpperCase() + short.slice(1) };
  });
  const ENDS: Record<string, End> = {
    "One star": { stars: 1 },
    "Two stars": { stars: 2 },
    "Three stars": { stars: 3 },
    "Three stars and a level": { stars: 3, level: true },
    "A level": { stars: 0, level: true },
    "A rank": { stars: 0, rank: true },
  };

  let voice = $state("plain");
  let written = 0;

  $effect(() => setVolume(app.settings.volume));
  $effect(() => void prepare({ keys: voice, mistake: true, end: true }));

  function onkeydown({ target, key, repeat, ctrlKey, metaKey, altKey }: KeyboardEvent): void {
    if (repeat || ctrlKey || metaKey || altKey) return;
    if (key.length > 1 && key !== "Backspace") return;
    // There the space bar presses something.
    if (key === " " && target instanceof HTMLElement && target.closest("a, button")) return;
    written += 1;
    playKey(voice, key, written % LINE === 0);
  }
</script>

<svelte:window {onkeydown} />

<Page
  ground="lilac"
  title="Close your eyes and type"
  lead="Letters play wherever you are on this page. The arrows change the voice."
  name="Sounds"
>
  <div class="parts">
    <Choice
      label="Voice of the keys"
      options={voices}
      bind:value={voice}
      onchoose={(name) => void playSample(name)}
    />
    <Field label="Write here for ten minutes" help="Every {LINE} letters a line is over." lines={2} />
    <ul>
      <li><TextButton label="A mistake" onpress={() => playMistake(true)} /></li>
      {#each Object.entries(ENDS) as [name, end] (name)}
        <li><TextButton label={name} onpress={() => playEnd(end)} /></li>
      {/each}
    </ul>
    <!-- As people find them among the settings. -->
    <Sounds />
  </div>
</Page>

<style>
  .parts {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.5rem;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 2rem;
  }
</style>
