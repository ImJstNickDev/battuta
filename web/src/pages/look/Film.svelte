<script lang="ts">
  import Ball from "../../look/Ball.svelte";
  import type { Party } from "../../look/parties/party";
  import Pieces from "../../look/scene/Pieces.svelte";
  import { jumping } from "../../look/scene/jump";
  import type { Point } from "../../look/stairs";
  import type { Trail } from "../../look/trails/trail";

  const { look }: { look: string } = $props();

  const looks = import.meta.glob<Trail | Party>(["../../look/{trails,parties}/*.ts", "!**/{trail,party,index}.ts"], {
    import: "default",
    eager: true,
  });

  const asked = new URLSearchParams(location.search);
  const number = (name: string, usual: number) => Number(asked.get(name) ?? usual);
  /** Milliseconds between two pictures, one design pixel, how far the ball jumps. */
  const [step, d, far] = [number("step", 40), number("d", 0.5), number("far", 220)];
  const named = $derived((asked.get("only")?.split(",") ?? [look]).map((id) => {
    const [slot, name] = id.split(".");
    return { id, found: looks[`../../look/${slot === "party" ? "parties" : "trails"}/${name}.ts`] };
  }));

  const line = asked.get("line") ?? "il gatto dorme sul tetto";
  const from: Point = [70, -70];
  const to = $derived<Point>([70 + far, -135]);
</script>

<!-- A picture every 40 ms, side by side. -->
{#each named as { id, found } (id)}
  <p>{id}</p>
  <div class="film" style:--d="{d}px">
    {#if found && "time" in found}
      {#each { length: Math.ceil(found.time / step) + 1 } as _, frame (frame)}
        {@const now = Math.min(1, (frame * step) / found.time)}
        {@const pose = found.ball?.(now) ?? {}}
        <div class="frame" style:width="{500 * d}px" style:height="{500 * d}px">
          <div class="spot" style:left="{250 * d}px" style:bottom="{60 * d}px">
            <Pieces pieces={found.draw(now, line)} {d} />
            <Ball x={(pose.x ?? 0) * d} y={(pose.y ?? 0) * d} points={170} unit="punti" grown={now >= found.grown} />
          </div>
          <div class="goal" style:height="{60 * d}px"></div>
        </div>
      {/each}
    {:else if found}
      {#each { length: Math.ceil(1000 / step) + 1 } as _, frame (frame)}
        {@const now = (frame * step) / 620}
        {@const { during, trace } = jumping(found.jump)}
        {@const at = (share: number) => during(from, to, 96, share)}
        {@const [x, y] = at(Math.min(1, now))}
        <div class="frame" style:width="{(far + 140) * d}px" style:height="{420 * d}px">
          <svg viewBox="0 -420 {far + 140} 420" style:width="100%">
            <path class="step" d="M0 0V-70H{far / 2 + 60}V0zM{far / 2 + 66} 0V-135H{far + 140}V0z" />
            <path d={trace(from, to, 96, Math.min(1, now))} />
          </svg>
          <Pieces pieces={found.draw?.(now, at) ?? []} {d} />
          <Ball x={x * d} y={y * d} />
        </div>
      {/each}
    {/if}
  </div>
{/each}

<style>
  p {
    margin: 0.5rem;
  }

  .film {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
  }

  .frame {
    position: relative;
    overflow: clip;
    outline: 1px solid var(--later);
  }

  .spot {
    position: absolute;
    isolation: isolate;
  }

  .goal {
    position: absolute;
    inset: auto 0 0;
    background: var(--strike);
  }

  svg {
    position: absolute;
    bottom: 0;
    fill: none;
    stroke: var(--done);
    stroke-width: 8;
  }

  .step {
    fill: var(--done);
    stroke: none;
  }
</style>
