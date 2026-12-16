<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { rank, type PaletteItem } from './palette';

  let { items, onrun, onclose }: { items: PaletteItem[]; onrun: (item: PaletteItem) => void; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let query = $state('');
  let active = $state(0);
  const results = $derived(rank(items, query));
  const current = $derived(results[Math.min(active, results.length - 1)]);
  const kindLabel = { district: 'District', question: 'Question', answer: 'Answer', action: 'Action' };

  // showModal moves focus into the dialog. Closing it puts focus back where it was.
  onMount(() => dialog.showModal());

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      void tick().then(() => document.getElementById(`palette-opt-${active}`)?.scrollIntoView({ block: 'nearest' }));
    } else if (e.key === 'Enter' && current) {
      e.preventDefault();
      run(current);
    }
  }

  function run(item: PaletteItem) {
    onrun(item);
    onclose(); // at once: the close event comes later, and a fast Ctrl+K would be ignored in between
    dialog.close(); // focus goes back to the element that had it before the palette
    // If the action removed that element (for example the table view closed), focus would fall to the page body.
    void tick().then(() => {
      if (document.activeElement === document.body || !document.activeElement) document.querySelector<HTMLElement>('main')?.focus();
    });
  }
</script>

<dialog bind:this={dialog} {onclose} aria-label="Command palette" class="mx-auto mt-[10vh] w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100" data-testid="palette">
  <input
    type="text"
    role="combobox"
    aria-label="Search questions, answers, districts, and actions"
    aria-expanded="true"
    aria-controls="palette-list"
    aria-autocomplete="list"
    aria-activedescendant={current ? `palette-opt-${results.indexOf(current)}` : undefined}
    placeholder="Search questions, answers, districts, actions"
    autocomplete="off"
    spellcheck="false"
    dir="auto"
    class="w-full rounded-t-2xl border-b border-slate-200 bg-transparent px-4 py-3 text-base outline-none dark:border-slate-700"
    data-testid="palette-input"
    bind:value={query}
    oninput={() => (active = 0)}
    {onkeydown}
  />
  <ul id="palette-list" role="listbox" aria-label="Results" class="max-h-[50vh] overflow-y-auto p-2 text-sm" data-testid="palette-list">
    {#each results as item, i (item.id)}
      <!-- The combobox input handles the keys. Options are not in the tab order. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id={`palette-opt-${i}`}
        role="option"
        aria-selected={item === current}
        class="flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-3 py-2 aria-selected:bg-sky-100 dark:aria-selected:bg-sky-950"
        onmousemove={() => (active = i)}
        onclick={() => run(item)}
      >
        <span class="min-w-0">
          <span class="block truncate" dir="auto">{item.label}</span>
          {#if item.hint}<span class="block truncate text-xs text-slate-500 dark:text-slate-400" dir="auto">{item.hint}</span>{/if}
        </span>
        <span class="shrink-0 text-xs text-slate-500 dark:text-slate-400">{kindLabel[item.kind]}</span>
      </li>
    {/each}
  </ul>
  <p role="status" class={results.length ? 'sr-only' : 'p-4 text-sm text-slate-500 dark:text-slate-400'}>{results.length === 0 ? 'No results' : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}</p>
</dialog>
