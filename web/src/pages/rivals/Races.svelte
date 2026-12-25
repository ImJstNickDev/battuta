<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import Gate from "./Gate.svelte";
  import { room } from "./room.svelte";
  import { myself } from "./said";
  import Track from "./Track.svelte";

  let code = $state("");

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    go(`/race/${code.replaceAll(/\s/gu, "").toLowerCase()}`);
  }
</script>

<Gate>
  <Page ground="pink" here="rivals" title={m.rivals_race_title()} name={m.rivals_race()} lead={m.rivals_race_lead()}>
    <Track lanes={[{ id: 0, person: myself(), me: true, at: 0 }]} room={8} label={m.rivals_race()} />
    <div>
      <SpaceBar alone label={m.rivals_race_make()} onpress={room.make} busy={room.busy} />
      {#if room.problem}<p role="alert">{room.problem}</p>{/if}
    </div>
    <form {onsubmit}>
      <Field
        label={m.rivals_race_code()}
        help={m.rivals_race_code_help()}
        bind:value={code}
        required
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
      />
    </form>
  </Page>
</Gate>
