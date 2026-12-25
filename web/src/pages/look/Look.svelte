<!-- Every part of the look in every state. Only `pnpm dev` has this page: its words are not for
     anybody who learns to type, so they are not translated. -->
<script lang="ts">
  import Page, { type Ground } from "../../app/Page.svelte";
  import Ask from "../../look/Ask.svelte";
  import Ball from "../../look/Ball.svelte";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import HighFive from "../../look/HighFive.svelte";
  import Rows from "../../look/Rows.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stars from "../../look/Stars.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import Way from "../../look/Way.svelte";

  const named = <Value extends string>(...names: Value[]) =>
    names.map((name) => ({ value: name, label: name }));

  const GROUNDS = named<Ground>("sky", "pink", "mint", "lilac", "lime", "sun");
  const MANNERS = [
    { value: "stop", label: "The ball stops" },
    { value: "flow", label: "The text goes on" },
    { value: "word", label: "The word starts again" },
  ];
  const KEYBOARDS = named(
    "Italian",
    "Italian, Linux",
    "Italian, macOS",
    "US",
    "US, macOS",
    "UK",
    "UK, macOS",
    "US International",
  );

  let ground = $state<Ground>("lilac");
  let manner = $state("stop");
  let keyboard = $state("Italian");
  let sound = $state(false);
  let password = $state("");
  let refused = $state("");
  let busy = $state(false);
  let sent = $state(0);
  let people = $state([
    { id: 1, name: "Marta", points: "12,480 points this week" },
    { id: 2, name: "Andrea", points: "9,120 points this week" },
    { id: 3, name: "Massimiliano Bartolomeo Quattrocchi-Vanderbilt", points: "1 point this week" },
    ...Array.from({ length: 200 }, (_, index) => ({
      id: 10 + index,
      name: `Person ${index + 1}`,
      points: "No points this week",
    })),
  ]);

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    refused = "";
    busy = true;
    setTimeout(() => {
      busy = false;
      sent += 1;
      refused = password === "battuta" ? "" : "Name or password are wrong. Try again.";
    }, 600);
  }
</script>

<Page {ground} here="settings" title="Every part, in every state" name="Look" lead="Two sentences at most stand below a title. This is the second.">
  <Choice label="The ground of this page" options={GROUNDS} bind:value={ground} />
  <Choice
    label="When you make a mistake"
    help="In speed tests the text always goes on."
    options={MANNERS}
    bind:value={manner}
  />
  <Choice label="Your keyboard" options={KEYBOARDS} bind:value={keyboard} />
  <Choice
    label="Nothing chosen yet, and one that cannot be"
    options={[...named("Steps", "Road"), { value: "Stairs", label: "Stairs", disabled: true }]}
  />
  <Toggle label="Hear a sound at every mistake" bind:value={sound} />
  <Toggle label="Take part in the leaderboards" help="The others see your name and your points." value />

  <form {onsubmit}>
    <Field label="Name" name="username" autocomplete="username" required />
    <Field
      label="Password"
      type="password"
      name="password"
      autocomplete="current-password"
      help="Here it is battuta."
      required
      minlength={6}
      bind:value={password}
      error={refused}
    />
    <SpaceBar submit alone label={sent ? `Sign in again: ${sent}` : "Sign in"} {busy} />
  </form>

  <Field label="Minutes a day" type="number" min={1} max={60} value={10} error="It has to be between 1 and 60." />
  <Field label="Remind me at" type="time" value="18:30" />
  <Field label="A text of your own" lines={5} value="Nel mezzo del cammin di nostra vita mi ritrovai per una selva oscura, ché la diritta via era smarrita." />
  <label>A file, as the browser draws it<br /><input type="file" /></label>

  <Ask
    label="Delete everything"
    question="Delete everything?"
    more="Every exercise, every point and every day in a row. This can’t be undone."
    yes="Delete everything"
    onyes={() => new Promise((done) => setTimeout(done, 500))}
  />
  <p>
    <TextButton label="A word to press" onpress={() => {}} />, <TextButton label="a link" href="/sources" />
    and <TextButton label="one that is off" disabled />. <a href="/nowhere">A page that is not there</a>.
  </p>

  <div class="drawings">
    <span style="--lean: 0deg"><Stars won={2} label="2 stars out of 3" /></span>
    <div class="hand"><HighFive /></div>
    <div class="ball"><Ball x={60} y={0} tempo={60} /></div>
    <div class="ball"><Ball x={90} y={0} points={62} grown unit="points" /></div>
  </div>
  <Way share={0.6} />
  <p>
    <a href="/look/hands">The hands, on every keyboard</a>, and all that the shop has:
    <a href="/look/colours">colours</a>, <a href="/look/balls">balls and metronomes</a>,
    <a href="/look/trails">trails and celebrations</a>, <a href="/look/sounds">sounds</a>,
    <a href="/look/names">typefaces, titles and plates</a>. <a href="/look/emblems">The ranks</a>.
  </p>

  <Rows label="Nobody" items={[]} key={() => 0} none="Nobody has joined yet." row={nobody} />
  <Rows label="People" items={people} key={({ id }) => id} mine={({ id }) => id === 3}>
    {#snippet row({ name, points })}<b>{name}</b> {points}{/snippet}
    {#snippet action({ id, name })}
      {#if id !== 3}
        <Ask
          label="Remove"
          about={name}
          question="Remove {name}?"
          more="Their points go with them."
          yes="Remove"
          onyes={() => (people = people.filter((one) => one.id !== id))}
        />
      {/if}
    {/snippet}
  </Rows>
</Page>

{#snippet nobody()}{/snippet}

<style>
  form {
    display: grid;
    gap: 1.25rem;
  }

  .drawings {
    display: flex;
    flex-wrap: wrap;
    gap: 2rem;
    align-items: end;
    font-size: 3rem;
  }

  .hand {
    --tall: 10rem;
  }

  .ball {
    position: relative;
    width: 10rem;
    height: 10rem;
  }
</style>
