<script lang="ts">
  import { tick } from "svelte";
  import { getUsers } from "../../api/client";
  import type { Link } from "../../api/generated/Link";
  import type { UserRow } from "../../api/generated/UserRow";
  import { inFigures } from "../../app/numbers";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import { toTitle } from "../../look/focus";
  import Rows from "../../look/Rows.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Asking } from "./asking.svelte";
  import { fold } from "./book";
  import Frame from "./Frame.svelte";
  import Manage from "./Manage.svelte";
  import Once from "./Once.svelte";
  import { dayNamed } from "./say";

  /** More people than this are not read at a glance. */
  const FEW = 10;
  const WHICH = [
    { value: "all", label: m.admin_people_all() },
    { value: "admins", label: m.admin_people_admins() },
    { value: "suspended", label: m.admin_people_suspended() },
  ];

  const now = new Date();
  const me = $derived(app.info?.me);

  const reading = new Asking();
  let users = $state.raw<readonly UserRow[]>();
  let made = $state.raw<{ name: string; link: Link }>();
  let search = $state("");
  let which = $state("all");

  const shown = $derived.by(() => {
    const wanted = fold(search.trim());
    return (users ?? []).filter(
      ({ name, role, suspended }) =>
        fold(name).includes(wanted) &&
        (which === "all" || (which === "admins" ? role !== "user" : suspended)),
    );
  });

  const read = () => reading.ask(async () => (users = await getUsers()));
  void read();

  /** Nobody touches the owner, and only the owner touches administrators. */
  const mayTouch = ({ role }: UserRow) =>
    role === "user" || (role === "admin" && me?.role === "owner");

  const title = $derived.by(() => {
    if (!users) return m.admin_part_people();
    // The first evening of every installation.
    if (users.length === 1) return m.admin_people_alone();
    return m.admin_people_title({ people: inFigures(users.length) });
  });

  function change(id: number, next: UserRow | undefined): void {
    users = users?.flatMap((user) => (user.id !== id ? user : (next ?? [])));
  }

  function about({ role, suspended, unlisted, seen_day }: UserRow): string {
    return [
      role === "owner" && m.admin_person_owner(),
      role === "admin" && m.admin_person_admin(),
      suspended && m.admin_person_suspended(),
      unlisted && m.admin_person_unlisted(),
      seen_day ? m.admin_person_seen({ day: dayNamed(seen_day, now) }) : m.admin_person_never(),
    ]
      .filter(Boolean)
      .map((part) => `${part}.`)
      .join(" ");
  }
</script>

{#snippet row(user: UserRow)}
  <b>{user.name}</b>
  {about(user)}
{/snippet}

{#snippet action(user: UserRow)}
  {#if mayTouch(user)}
    <Manage
      {user}
      owner={me?.role === "owner"}
      onchange={(next) => change(user.id, next)}
      onlink={(link) => (made = { name: user.name, link })}
    />
  {/if}
{/snippet}

{#if made}
  <Frame
    part="people"
    title={m.admin_link_reset({ name: made.name })}
    lead={m.admin_link_reset_lead({ name: made.name })}
  >
    <Once
      url={made.link.url}
      back={m.admin_link_back_people()}
      onback={() => {
        made = undefined;
        void tick().then(toTitle);
      }}
    />
  </Frame>
{:else}
  <Frame
    part="people"
    {title}
    lead={m.admin_people_lead()}
    {reading}
    onagain={read}
  >
    {#if users}
      {#if users.length > FEW}
        <div class="find">
          <Field
            type="search"
            label={m.admin_people_search()}
            autocomplete="off"
            bind:value={search}
          />
          <Choice label={m.admin_people_which()} options={WHICH} bind:value={which} />
        </div>
      {/if}
      <div class="unseen" aria-live="polite" aria-atomic="true">
        {#if search || which !== "all"}
          {m.admin_people_found({ count: shown.length, people: inFigures(shown.length) })}
        {/if}
      </div>
      <Rows
        label={m.admin_part_people()}
        items={shown}
        key={({ id }) => id}
        mine={({ id }) => id === me?.id}
        {row}
        {action}
        none={m.admin_people_nobody()}
      />
      {#if users.length === 1}
        <p><TextButton href="/admin" label={m.admin_people_invite()} /></p>
      {/if}
    {/if}
  </Frame>
{/if}

<style>
  .find {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr));
    gap: 1.5rem 3rem;
  }
</style>
