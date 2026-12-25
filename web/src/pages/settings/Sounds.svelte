<script lang="ts">
  import Choice from "../../look/Choice.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { type Heard, soundTry } from "../../state/sounds";

  const KINDS: readonly [Heard, string][] = [
    ["keys", m.sounds_keys()],
    ["mistake", m.sounds_mistake()],
    ["end", m.sounds_end()],
  ];
  const VOLUMES = [
    { value: "low", label: m.sounds_low() },
    { value: "middle", label: m.sounds_middle() },
    { value: "high", label: m.sounds_high() },
  ] as const;

  const sounds = $derived(app.settings.sounds);
  /** The first that is on: without any, there is nothing to make louder. */
  const some = $derived(KINDS.find(([kind]) => sounds[kind])?.[0]);

  function turn(kind: Heard, on: boolean): void {
    app.set("sounds", { ...sounds, [kind]: on });
    if (on) void soundTry(kind);
  }

  function turnUp(volume: typeof app.settings.volume): void {
    app.set("volume", volume);
    if (some) void soundTry(some);
  }
</script>

<!-- What makes a sound, and how loud. Each choice is heard as soon as it is made. -->
<div>
  {#each KINDS as [kind, label] (kind)}
    <Toggle {label} value={sounds[kind]} onchoose={(on) => turn(kind, on)} />
  {/each}
  {#if some}
    <Choice
      label={m.sounds_volume()}
      options={VOLUMES}
      value={app.settings.volume}
      onchoose={turnUp}
    />
  {/if}
</div>

<style>
  div {
    display: grid;
    gap: 2rem;
  }
</style>
