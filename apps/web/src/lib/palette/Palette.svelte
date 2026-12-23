<script lang="ts">
  import { msg, t, tn } from '../i18n/i18n.svelte';
  import { onMount, tick } from 'svelte';
  import { rank, type PaletteItem } from './palette';

  let { items, onrun, onclose }: { items: PaletteItem[]; onrun: (item: PaletteItem) => void; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let done = false; // run() already told the parent. The late close event must not close a palette that Ctrl+K opened since.
  let query = $state('');
  let active = $state(0);
  const results = $derived(rank(items, query));
  const current = $derived(results[Math.min(active, results.length - 1)]);
  const kindLabel = { district: msg('District'), question: msg('Question'), answer: msg('Answer'), action: msg('Action') };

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
    done = true;
    onrun(item);
    onclose(); // at once: the close event comes later, and a fast Ctrl+K would be ignored in between
    dialog.close(); // focus goes back to the element that had it before the palette
    // If the action removed that element (for example the table view closed), focus would fall to the page body.
    void tick().then(() => {
      if (document.activeElement === document.body || !document.activeElement) document.querySelector<HTMLElement>('main')?.focus();
    });
  }
</script>

<dialog bind:this={dialog} onclose={() => !done && onclose()} aria-label={t('Command palette')} class="fc-dialog fc-instant mx-auto mt-[10dvh] w-[min(36rem,calc(100vw-2rem))]" data-testid="palette">
  <input
    type="text"
    role="combobox"
    aria-label={t('Search questions, answers, districts, and actions')}
    aria-expanded="true"
    aria-controls="palette-list"
    aria-autocomplete="list"
    aria-activedescendant={current ? `palette-opt-${results.indexOf(current)}` : undefined}
    placeholder={t('Search questions, answers, districts, actions')}
    autocomplete="off"
    spellcheck="false"
    dir="auto"
    class="min-h-14 w-full border-b border-[var(--fc-border)] bg-transparent px-4 py-3 text-base outline-none placeholder:text-[var(--fc-muted)] focus-visible:bg-[var(--fc-hover)]"
    data-testid="palette-input"
    bind:value={query}
    oninput={() => (active = 0)}
    {onkeydown}
  />
  <ul id="palette-list" role="listbox" aria-label={t('Results')} class="max-h-[50dvh] overflow-y-auto p-2 text-sm" data-testid="palette-list">
    {#each results as item, i (item.id)}
      <!-- The combobox input handles the keys. Options are not in the tab order. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id={`palette-opt-${i}`}
        role="option"
        aria-selected={item === current}
        class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 aria-selected:bg-[var(--fc-selected)] aria-selected:shadow-[inset_3px_0_0_var(--fc-accent)] rtl:aria-selected:shadow-[inset_-3px_0_0_var(--fc-accent)]"
        onmousemove={() => (active = i)}
        onclick={() => run(item)}
      >
        <span class="min-w-0">
          <span class="block truncate" dir="auto">{item.label}</span>
          {#if item.hint}<span class="fc-muted block truncate" dir="auto">{item.hint}</span>{/if}
        </span>
        <span class="fc-muted shrink-0">{t(kindLabel[item.kind])}</span>
      </li>
    {/each}
  </ul>
  <p role="status" class={results.length ? 'sr-only' : 'fc-muted p-4 text-sm'}>{results.length === 0 ? t('No results. Check the spelling or try another word.') : tn('{n} result', '{n} results', results.length)}</p>
</dialog>
