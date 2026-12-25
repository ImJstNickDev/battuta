<script lang="ts">
  /**
   * Only in development: every set of colours on small copies of the path, of the lesson and of the
   * end of a stop. `/look/colours?only=frost,sea&theme=dark&columns=3` shows less, and larger.
   */
  import { inColours } from "../../look/colours/sets";
  import SmallEnd from "./SmallEnd.svelte";
  import SmallLesson from "./SmallLesson.svelte";
  import SmallPath from "./SmallPath.svelte";

  const NAMES = Object.keys(import.meta.glob("../../look/colours/*.css")).map((path) =>
    path.replace(/^.*\/|\.css$/gu, ""),
  );
  const asked = new URLSearchParams(location.search);
  const only = asked.get("only")?.split(",") ?? NAMES;
  const themes = asked.get("theme")?.split(",") ?? ["light", "dark"];
  const columns = asked.get("columns") ?? "6";
</script>

<svelte:head><title>Colours - Battuta</title></svelte:head>

<main class="battuta" inert style:--columns={columns}>
  {#each only as name (name)}
    <h2>{name}</h2>
    {#each themes as theme (theme)}
      <ul {@attach inColours(name === "plain" ? name : `colours.${name}`)} style:color-scheme={theme}>
        <li><div><SmallPath ground="sky" /></div></li>
        <li><div><SmallLesson ground="pink" /></div></li>
        <li><div><SmallPath ground="mint" /></div></li>
        <li><div><SmallLesson ground="lilac" /></div></li>
        <li><div><SmallPath ground="lime" /></div></li>
        <li><div><SmallEnd /></div></li>
      </ul>
    {/each}
  {/each}
</main>

<style>
  main {
    padding: 1rem;
    background: light-dark(#ffffff, #000000);
  }

  ul {
    /* Each copy believes that it has a window of its own. */
    --width: 1180px;
    --height: 720px;
    --d: 0.889px;
    --margin: 52px;
    --share: calc((100vw - 2rem) / var(--columns));

    display: flex;
    flex-wrap: wrap;
  }

  li {
    overflow: clip;
    width: var(--share);
    height: calc(var(--share) * 720 / 1180);
  }

  div {
    width: var(--width);
    transform: scale(calc(tan(atan2(var(--share), var(--width)))));
    transform-origin: 0 0;
  }
</style>
