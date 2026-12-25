<script lang="ts" module>
  import type { Manner, Settings } from "../../model";

  /** What the address may ask for. */
  const asked = new URLSearchParams(location.search);
  const text = (name: string, usual: string) => asked.get(name) ?? usual;
</script>

<script lang="ts">
  import { characters } from "../../engine/typing";
  import { loadLayout } from "../../learn/content";
  import { app } from "../../state/app.svelte";
  import Typing, { type TypingProps, type Written } from "../lesson/Typing.svelte";

  /**
   * Only in development, and for the browser tests: a page to type, with any text, on any keyboard.
   * `/look/lesson?lines=il+gatto|dorme&manner=flow&layout=it-mac&fresh=t&game=beat`
   */

  const CODE = "for (const word of words) {|  if (word.length > 3) {|    print(word);|  }|}";
  const game = text("game", "text");
  const lines = text("lines", asked.has("code") ? CODE : "il gatto dorme sul letto,|la luna guarda dal tetto").split("|");
  const GAMES: Partial<Record<string, () => Promise<{ default: typeof Typing }>>> = {
    rain: () => import("../lesson/Rain.svelte"),
    echo: () => import("../lesson/Echo.svelte"),
    beat: () => import("../lesson/Beat.svelte"),
  };
  const manner = text("manner", "stop");
  const isManner = (one: string): one is Manner => ["stop", "flow", "word"].includes(one);

  let written = $state.raw<Written>();
  let left = $state(false);

  for (const name of ["hands", "size"] as const) {
    const value = asked.get(name);
    if (value) app.settings = { ...app.settings, [name]: name === "size" ? Number(value) : value as Settings["hands"] };
  }

  const asking = (layout: TypingProps["layout"]): TypingProps => ({
    name: "Words",
    language: text("language", "it"),
    ground: text("ground", "pink"),
    lines,
    glue: asked.has("code") ? "\n" : " ",
    ...(isManner(manner) && { manner }),
    layout,
    known: new Set([...characters(lines.join("\n")), ...text("known", "")]),
    fresh: text("fresh", ""),
    usual: Number(text("usual", "120")),
    intro: text("intro", "Type the words"),
    ...(asked.has("seconds") && { seconds: Number(asked.get("seconds")) }),
    onfinish: (now) => (written = now),
    onleave: () => (left = true),
  });
</script>

{#if written}
  <output>{JSON.stringify(written)}</output>
{:else if left}
  <output>left</output>
{:else}
  {#await loadLayout(text("layout", "it-linux")) then layout}
    {#if game === "text"}<Typing {...asking(layout)} />
    {:else}{#await GAMES[game]?.() then part}{#if part}<part.default {...asking(layout)} />{/if}{/await}{/if}
  {/await}
{/if}
