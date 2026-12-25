<script lang="ts">
  import { m } from "../../paraglide/messages";

  interface Props {
    label: string;
    heads: readonly string[];
    /** The first of each row is its name, the others are numbers. */
    rows: readonly (readonly string[])[];
  }

  const { label, heads, rows }: Props = $props();
</script>

<!-- The numbers of a drawing, for whoever wants them one by one. -->
<details>
  <summary>{m.me_table()}</summary>
  <table>
    <caption class="unseen">{label}</caption>
    <thead>
      <tr>{#each heads as head (head)}<th scope="col">{head}</th>{/each}</tr>
    </thead>
    <tbody>
      {#each rows as [name = "", ...numbers] (name)}
        <tr>
          <th scope="row">{name}</th>
          {#each numbers as number, index (index)}<td>{number}</td>{/each}
        </tr>
      {/each}
    </tbody>
  </table>
</details>

<style>
  summary {
    width: fit-content;
    padding: 0.25rem 0;
    text-decoration: underline 2px;
    text-underline-offset: 0.2em;
    list-style: none;
    cursor: pointer;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary:hover {
    text-decoration-thickness: 4px;
  }

  table {
    margin-top: 0.75rem;
    border-spacing: 0;
    font-variant-numeric: tabular-nums;
  }

  th {
    padding: 0.25rem 2.5rem 0.25rem 0;
    font-weight: 500;
    text-align: left;
  }

  thead th {
    font-weight: 700;
    vertical-align: bottom;
  }

  td {
    padding: 0.25rem 2.5rem 0.25rem 0;
    font-weight: 700;
  }
</style>
