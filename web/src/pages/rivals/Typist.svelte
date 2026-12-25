<script lang="ts">
  import type { Snippet } from "svelte";
  import { characters } from "../../engine/typing";
  import { usualOf } from "../../learn/path";
  import { insteadOf } from "../../learn/typable";
  import { app } from "../../state/app.svelte";
  import Typing, { type TypingProps, type Written } from "../lesson/Typing.svelte";

  interface Props {
    name: string;
    intro: string;
    lines: readonly string[];
    /** The one that the person learns, unless somebody has chosen another. */
    language?: string;
    wait?: number;
    leaving?: string;
    /** The others have finished, and there is no more time. */
    over?: boolean;
    ghost?: NonNullable<TypingProps["ghost"]>;
    above: Snippet;
    /** The letter to type now. */
    onmove: (index: number) => void;
    onfinish: (written: Written) => void;
    onleave: () => void;
  }

  const { lines, language = app.settings.language, onmove, ...rest }: Props = $props();

  const rules = { press: (_: unknown, position: number) => onmove(position) };
</script>

<!-- The page of the lesson, on a text that others type too: nobody waits for the right key. -->
{#if app.layout}
  <Typing
    {...rest}
    {lines}
    {language}
    {rules}
    ground="pink"
    manner="flow"
    layout={app.layout}
    instead={insteadOf(lines, app.layout)}
    known={new Set(characters(lines.join(" ")))}
    usual={usualOf(app.runs, language)}
  />
{/if}
