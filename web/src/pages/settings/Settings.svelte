<!-- A stand-in, to see the account until w/settings-ui is here. -->
<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { m } from "../../paraglide/messages";
  import Account from "../account/Account.svelte";
</script>

<Page ground="lilac" here="settings" title={m.settings_name()}>
  <section id="account"><Account /></section>
</Page>

<style>
  section {
    --label: max(1.75rem, calc(34 * var(--d)));

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 3rem;
  }
</style>
