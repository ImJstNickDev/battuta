<script lang="ts">
  import { m } from "../paraglide/messages";
  import Choice from "./Choice.svelte";

  interface Props {
    /** Something that is true or false: "Hear a sound at every mistake". */
    label: string;
    value?: boolean;
    onchoose?: (value: boolean) => void;
    help?: string;
  }

  let { label, value = $bindable(false), onchoose, help = "" }: Props = $props();

  const options = [
    { value: true, label: m.app_yes() },
    { value: false, label: m.app_no() },
  ];
</script>

<Choice beside {label} {help} {options} bind:value {...onchoose && { onchoose }} />
