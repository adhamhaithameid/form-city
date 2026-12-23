<script lang="ts">
  import { addGroup, groupOf, isByHand, newSort, removeGroup, renameTheme, sortInto, sortItems, type SavedThemes } from '@form-city/core';
  import { onMount } from 'svelte';
  import type { Project } from '../wizard/wizard';
  import Dialog from '../ui/Dialog.svelte';
  import IconButton from '../ui/IconButton.svelte';

  /** Read every answer and put it in a group. It needs no key and no network. */
  let { project, questionId, onchange, onclose }: { project: Project; questionId: string; onchange: (column: number, set: SavedThemes | null) => Promise<void>; onclose: () => void } = $props();

  // svelte-ignore state_referenced_locally
  const question = project.dataset.questions.find((q) => q.id === questionId)!;
  const column = question.columnIndex;
  // svelte-ignore state_referenced_locally
  const items = sortItems(project.table, column);
  const START = ['Approve', 'Neutral', 'Reject'];
  // svelte-ignore state_referenced_locally
  const saved = project.themes?.[column];
  // svelte-ignore state_referenced_locally
  let set = $state.raw<SavedThemes>(saved && isByHand(saved) ? saved : newSort(START, project.table.rows.length, new Date().toISOString().slice(0, 10)));
  // svelte-ignore state_referenced_locally
  const before = set;
  let past = $state.raw<{ set: SavedThemes; at: number }[]>([]);
  let show = $state('all'); // a group, "none" for the answers that wait, or "all"
  let name = $state('');
  let editing = $state(false);
  let at = $state(0);

  const groups = $derived(set.themes);
  const sorted = $derived(items.filter((i) => groupOf(set, i)).length);
  const current = $derived(items[at]);
  const listed = $derived(items.map((item, i) => ({ item, i, group: groupOf(set, item) })).filter((x) => show === 'all' || (show === 'none' ? !x.group : x.group === show)));
  const countOf = (id: string) => items.filter((i) => groupOf(set, i) === id).length;
  /** The next answer that waits, from this place on, and then from the start. */
  const nextFree = (from: number, s: SavedThemes) => {
    for (let k = 1; k <= items.length; k++) { const i = (from + k) % items.length; if (!groupOf(s, items[i]!)) return i; }
    return from;
  };
  onMount(() => { if (current && groupOf(set, current)) at = nextFree(at, set); });

  function put(group: string) {
    if (!current) return;
    past = [...past.slice(-199), { set, at }];
    set = sortInto(set, current, groupOf(set, current) === group ? null : group);
    at = nextFree(at, set);
  }
  function undo() {
    const last = past.at(-1);
    if (!last) return;
    past = past.slice(0, -1);
    ({ set, at } = last);
  }
  function clear() {
    past = [...past, { set, at }];
    set = { ...set, rows: set.rows.map(() => []) };
    at = 0;
  }
  function add(e: SubmitEvent) {
    e.preventDefault();
    set = addGroup(set, name);
    name = '';
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.closest('input, select')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const g = groups[Number(e.key) - 1];
    if (g) put(g.id);
    else if (e.key === 'ArrowRight') at = Math.min(items.length - 1, at + 1);
    else if (e.key === 'ArrowLeft') at = Math.max(0, at - 1);
    else if (e.key === 'Backspace') undo();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  /** Closing keeps the work, however the dialog closes. */
  async function close() {
    // With nothing sorted, the question shows its common words again.
    if (set !== before) await onchange(column, sorted ? set : null);
    onclose();
  }
</script>

<svelte:window {onkeydown} />

<Dialog title="Sort the answers" testid="sort-dialog" wide onclose={close}>
  <div class="flex flex-wrap items-baseline justify-between gap-x-4">
    <p class="min-w-0 font-medium break-words" dir="auto">{question.title}</p>
    <p class="fc-muted tabular-nums" role="status" data-testid="sort-progress">{sorted} of {items.length} sorted</p>
  </div>
  <progress class="mt-1 h-1.5 w-full" max={Math.max(1, items.length)} value={sorted} aria-label="Sorted answers"></progress>

  {#if current}
    <div class="fc-answer mt-3">
      <IconButton icon="left" label="Previous answer" disabled={at === 0} onclick={() => (at -= 1)} />
      <blockquote class="min-w-0 flex-1 text-center text-lg leading-7 text-balance break-words" dir="auto" data-testid="sort-answer">
        {current.text}
        {#if current.rows.length > 1}<span class="fc-muted block text-sm">{current.rows.length} people wrote this</span>{/if}
      </blockquote>
      <IconButton icon="right" label="Next answer" disabled={at >= items.length - 1} onclick={() => (at += 1)} />
    </div>
    <div class="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label="Groups">
      {#each groups as g, i (g.id)}
        <button type="button" class="fc-btn fc-btn-secondary fc-pick" aria-pressed={groupOf(set, current) === g.id} data-testid="sort-group" onclick={() => put(g.id)}>
          {#if i < 9}<kbd class="fc-kbd">{i + 1}</kbd>{/if}<span dir="auto">{g.label}</span><span class="fc-muted tabular-nums">{countOf(g.id)}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="fc-muted mt-3">This question has no answers.</p>
  {/if}

  <details class="mt-4" bind:open={editing}>
    <summary class="fc-link w-fit cursor-pointer py-1" data-testid="sort-edit">Change the groups</summary>
    <ul class="mt-1 space-y-1">
      {#each groups as g (g.id)}
        <li class="flex items-center gap-1">
          <input class="fc-field min-w-0 flex-1" value={g.label} maxlength="80" dir="auto" aria-label={`Name of the group ${g.label}`} onchange={(e) => (set = renameTheme(set, g.id, e.currentTarget.value))} />
          <IconButton icon="trash" label={`Remove ${g.label}`} disabled={groups.length < 2} onclick={() => (set = removeGroup(set, g.id))} />
        </li>
      {/each}
    </ul>
    <form class="mt-1 flex gap-1" onsubmit={add}>
      <input class="fc-field min-w-0 flex-1" bind:value={name} maxlength="80" dir="auto" placeholder="New group" aria-label="New group" data-testid="sort-new" />
      <button type="submit" class="fc-btn fc-btn-secondary fc-btn-sm">Add</button>
    </form>
  </details>

  <div class="mt-4 flex items-center justify-between gap-2">
    <h3 class="font-semibold">All answers</h3>
    <select class="fc-field" bind:value={show} aria-label="Show" data-testid="sort-show">
      <option value="all">All</option>
      <option value="none">Not sorted</option>
      {#each groups as g (g.id)}<option value={g.id}>{g.label}</option>{/each}
    </select>
  </div>
  <ul class="mt-1 max-h-56 overflow-y-auto" data-testid="sort-list">
    {#each listed.slice(0, 400) as { item, i, group } (i)}
      <li>
        <button type="button" class="fc-row w-full justify-between gap-3" aria-current={i === at ? 'true' : undefined} onclick={() => (at = i)}>
          <span class="min-w-0 truncate" dir="auto">{item.text}</span>
          <span class="fc-muted shrink-0" dir="auto">{groups.find((g) => g.id === group)?.label ?? '–'}</span>
        </button>
      </li>
    {:else}
      <li class="fc-muted py-2">Nothing here.</li>
    {/each}
    {#if listed.length > 400}<li class="fc-muted py-2">And {listed.length - 400} more. Choose a group to see fewer.</li>{/if}
  </ul>

  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" disabled={past.length === 0} data-testid="sort-undo" onclick={undo}>Undo</button>
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm me-auto" disabled={sorted === 0} data-testid="sort-clear" onclick={clear}>Clear all</button>
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="sort-done" onclick={(e) => e.currentTarget.closest('dialog')?.close()}>Done</button>
  {/snippet}
</Dialog>
