<script lang="ts">
  import { NO_THEMES, THEMES_NOT_SHARED, selectBuilding, type Detail, type Selection } from './explorer';
  import type { CitySpec } from '@form-city/city';

  let { detail, city, onselect }: { detail: Detail; city: CitySpec; onselect: (s: Selection) => void } = $props();
  const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
</script>

<!-- Detail sheet: right side on wide screens, bottom on narrow ones. Cell text is rendered as text only. -->
<aside
  aria-label="Details"
  class="pointer-events-auto max-h-[45vh] w-full overflow-y-auto rounded-t-2xl bg-white/95 dark:bg-slate-900/95 p-4 text-sm shadow-lg backdrop-blur md:max-h-[calc(100vh-2rem)] md:w-80 md:rounded-2xl"
  data-testid="sheet"
>
  <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100" dir="auto" aria-live="polite">{detail.title}</h2>

  {#if detail.level === 'city'}
    <p class="mt-1 text-slate-600 dark:text-slate-300">{detail.districts} districts, {detail.questions} questions, {detail.responses} responses.</p>
    <p class="mt-3 text-slate-600 dark:text-slate-300">Click a building to enter it. Press Esc to go back up.</p>
  {:else if detail.level === 'district'}
    <ul class="mt-2 space-y-1">
      {#each detail.questions as q (q.id)}
        <li>
          <button type="button" class="w-full rounded px-2 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2" dir="auto" onclick={() => onselect(selectBuilding(q.id, city))}>{q.title}</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="mt-1 text-slate-600 dark:text-slate-300">
      <span class="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">{detail.kind}</span>
      {detail.answered} of {detail.responses} answered
    </p>
    {#if detail.stats}
      <p class="mt-1 text-slate-600 dark:text-slate-300">Mean {detail.stats.mean}, median {detail.stats.median}{#if detail.stats.min !== undefined && detail.stats.max !== undefined}, range {detail.stats.min} to {detail.stats.max}{/if}.</p>
    {/if}
    {#if detail.kind !== 'text'}
      <ul class="mt-3 space-y-2" data-testid="options">
        {#each detail.options as o (o.id)}
          <li>
            <div class="flex justify-between gap-2"><span dir="auto">{o.label}</span><span class="tabular-nums" dir="ltr">{o.count} · {pct(o.share)}</span></div>
            <div class="mt-0.5 h-1.5 rounded bg-slate-200 dark:bg-slate-700"><div class="h-1.5 rounded bg-sky-700" style:width={pct(o.share)}></div></div>
          </li>
        {:else}
          <li class="text-slate-500 dark:text-slate-400">Dates have no chart yet.</li>
        {/each}
      </ul>
    {:else}
      <h3 class="mt-3 font-medium text-slate-900 dark:text-slate-100">Top words</h3>
      {#if detail.themes?.length}
        <ul class="mt-1 space-y-1" data-testid="themes">
          {#each detail.themes as t (t.id)}
            <li class="flex justify-between gap-2"><span dir="auto">{t.label}</span><span class="tabular-nums" dir="ltr">{t.count} · {pct(t.share)}</span></li>
          {/each}
        </ul>
      {:else}
        <p class="mt-1 text-slate-500 dark:text-slate-400" data-testid="themes-empty">{detail.themes ? NO_THEMES : THEMES_NOT_SHARED}</p>
      {/if}
    {/if}
  {/if}
</aside>
