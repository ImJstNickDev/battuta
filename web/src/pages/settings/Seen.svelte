<script lang="ts">
  import { levelName } from "../../app/levels";
  import Choice from "../../look/Choice.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { figureOf, LETTERS_IN_A_WORD } from "../../model";
  import { m } from "../../paraglide/messages";
  import { getLocale, locales } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { keep } from "./keep";
  import { ownName } from "../account/languages";
  import View from "./View.svelte";

  const settings = $derived(app.settings);

  const PATHS = [
    { value: "steps", label: m.settings_path_steps() },
    { value: "road", label: m.settings_path_road() },
  ] as const;
  const THEMES = [
    { value: "auto", label: m.settings_theme_auto() },
    { value: "light", label: m.settings_theme_light() },
    { value: "dark", label: m.settings_theme_dark() },
  ] as const;
  const MOTIONS = [
    { value: "auto", label: m.settings_motion_auto() },
    { value: "less", label: m.settings_motion_less() },
  ] as const;
  const SPOKEN = locales.map((locale) => ({ value: locale as string, label: ownName(locale) }));
  /** The first name and the last: the ones between them are often the same in two forms. */
  const FORMS = (["feminine", "masculine", "neutral"] as const).map((form) => ({
    value: form,
    label: `${levelName("novice", form)}, ${levelName("master", form)}`,
  }));
  /** English has one name for everybody: there is nothing to choose. */
  const hasForms = new Set(FORMS.map(({ label }) => label)).size > 1;

  /** Their own speed, once there is one. */
  const units = $derived.by(() => {
    const letters = app.path?.usual ?? 0;
    const said = letters >= LETTERS_IN_A_WORD;
    const words = figureOf(letters, "words");
    return [
      {
        value: "words",
        label: said ? m.settings_unit_words({ speed: words }) : m.settings_unit_words_plain(),
      },
      {
        value: "letters",
        label: said
          ? m.settings_unit_letters({ speed: figureOf(letters, "letters") })
          : m.settings_unit_letters_plain(),
      },
    ] as const;
  });
</script>

<div class="paths">
  <Choice label={m.settings_path()} options={PATHS} value={settings.path} onchoose={keep("path")}>
    {#snippet shown(value)}<View road={value === "road"} />{/snippet}
  </Choice>
</div>
<div class="with">
  <Choice label={m.settings_theme()} options={THEMES} value={settings.theme} onchoose={keep("theme")} />
  <Choice label={m.settings_motion()} options={MOTIONS} value={settings.motion} onchoose={keep("motion")} />
  <Choice
    label={m.settings_interface()}
    options={SPOKEN}
    value={getLocale()}
    onchoose={keep("locale")}
  />
  <Choice
    label={m.settings_unit()}
    help={m.settings_unit_help()}
    options={units}
    value={settings.unit}
    onchoose={keep("unit")}
  />
  <Toggle label={m.settings_level()} value={settings.level} onchoose={keep("level")} />
  {#if hasForms && settings.level}
    <Choice label={m.settings_form()} options={FORMS} value={settings.form} onchoose={keep("form")} />
  {/if}
</div>
<p><TextButton label={m.settings_shop()} href="/shop" /></p>

<style>
  .paths {
    --answer: 7.5rem;
  }
</style>
