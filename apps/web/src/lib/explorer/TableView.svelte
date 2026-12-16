<script lang="ts">
  import type { Aggregates, Dataset } from '@form-city/core';
  import type { CitySpec } from '@form-city/city';
  import { NO_THEMES, THEMES_NOT_SHARED, detailOf, selectBuilding, type Selection } from './explorer';

  let {
    city,
    dataset,
    aggregates,
    onselect,
    onclose
  }: { city: CitySpec; dataset: Dataset; aggregates: Aggregates; onselect: (s: Selection) => void; onclose: () => void } = $props();
  const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
</script>

<!-- The same numbers as the city, as plain tables: for screen readers, keyboards, and print. -->
<section aria-label="Results as tables" class="absolute inset-0 z-20 overflow-y-auto bg-white dark:bg-slate-950 p-6 text-sm text-slate-800 dark:text-slate-100" data-testid="table-view">
  <div class="mx-auto max-w-3xl">
    <div class="flex items-center justify-between gap-4">
      <h1 class="text-lg font-semibold" dir="auto">{dataset.title}</h1>
      <button type="button" class="rounded bg-sky-800 px-3 py-1.5 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" onclick={onclose}>Back to the city</button>
    </div>
    <p class="mt-1 text-slate-600 dark:text-slate-300">{aggregates.responseCount} responses. {city.legend.text}</p>

    {#each city.districts as district (district.id)}
      <h2 class="mt-8 text-base font-semibold" dir="auto">{district.title}</h2>
      {#each city.buildings.filter((b) => b.districtId === district.id) as b (b.questionId)}
        {@const d = detailOf(selectBuilding(b.questionId, city), city, dataset, aggregates)}
        {#if d.level === 'question'}
          {#if d.kind !== 'text'}
            <table class="mt-4 w-full text-start">
              <caption class="pb-1 text-start font-medium" dir="auto">
                {d.title}
                <span class="font-normal text-slate-500 dark:text-slate-400">({d.kind}, {d.answered} of {d.responses} answered)</span>
              </caption>
              <thead class="text-xs text-slate-500 dark:text-slate-400">
                <tr><th scope="col" class="py-1">Answer</th><th scope="col" class="text-right">Count</th><th scope="col" class="text-right">Share</th></tr>
              </thead>
              <tbody>
                {#each d.options as o (o.id)}
                  <tr class="border-t border-slate-100 dark:border-slate-800">
                    <th scope="row" class="py-1 font-normal" dir="auto">{o.label}</th>
                    <td class="text-right tabular-nums" dir="ltr">{o.count}</td>
                    <td class="text-right tabular-nums" dir="ltr">{pct(o.share)}</td>
                  </tr>
                {:else}
                  <tr class="border-t border-slate-100 dark:border-slate-800"><td colspan="3" class="py-1 text-slate-500 dark:text-slate-400">Dates have no counts yet.</td></tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <table class="mt-1 w-full text-start" data-testid="themes-table">
              <caption class="pb-1 text-start font-medium" dir="auto">
                {d.title}: top words
                <span class="font-normal text-slate-500 dark:text-slate-400">({d.kind}, {d.answered} of {d.responses} answered)</span>
              </caption>
              <thead class="text-xs text-slate-500 dark:text-slate-400">
                <tr><th scope="col" class="py-1">Word</th><th scope="col" class="text-right">Answers</th><th scope="col" class="text-right">Share</th></tr>
              </thead>
              <tbody>
                {#each d.themes ?? [] as t (t.id)}
                  <tr class="border-t border-slate-100 dark:border-slate-800">
                    <th scope="row" class="py-1 font-normal" dir="auto">{t.label}</th>
                    <td class="text-right tabular-nums" dir="ltr">{t.count}</td>
                    <td class="text-right tabular-nums" dir="ltr">{pct(t.share)}</td>
                  </tr>
                {:else}
                  <tr class="border-t border-slate-100 dark:border-slate-800"><td colspan="3" class="py-1 text-slate-500 dark:text-slate-400">{d.themes ? NO_THEMES : THEMES_NOT_SHARED}</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
          <button type="button" class="mt-1 text-sky-800 dark:text-sky-300 underline focus-visible:outline focus-visible:outline-2" onclick={() => onselect(selectBuilding(b.questionId, city))}>Show “{d.title}” in the city</button>
        {/if}
      {/each}
    {/each}
  </div>
</section>
