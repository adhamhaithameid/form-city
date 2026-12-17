<script lang="ts">
  import { NO_THEMES, THEMES_NOT_SHARED, selectBuilding, type Detail, type Selection } from './explorer';
  import type { CitySpec } from '@form-city/city';

  let { detail, city, onselect }: { detail: Detail; city: CitySpec; onselect: (s: Selection) => void } = $props();
  const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
</script>

<!-- Detail sheet: right side on wide screens, bottom on narrow ones. Cell text is rendered as text only. -->
<aside
  aria-label="Details"
  class="fc-panel pointer-events-auto max-h-[40dvh] w-full overflow-y-auto rounded-b-none p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:max-h-[calc(100dvh-2rem)] md:w-80 md:rounded-b-xl md:pb-4"
  data-testid="sheet"
>
  <h2 class="text-lg font-semibold" dir="auto" aria-live="polite">{detail.title}</h2>

  {#if detail.level === 'city'}
    <p class="fc-muted mt-1">{detail.districts} districts, {detail.questions} questions, {detail.responses} responses.</p>
    <p class="fc-muted mt-3">Click a building to enter it. Press Esc to go back up.</p>
  {:else if detail.level === 'district'}
    <ul class="mt-2">
      {#each detail.questions as q (q.id)}
        <li>
          <button type="button" class="fc-row" dir="auto" onclick={() => onselect(selectBuilding(q.id, city))}>{q.title}</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="fc-muted mt-1">
      <span class="rounded bg-[var(--fc-hover)] px-1.5 py-0.5 text-[var(--fc-text)]">{detail.kind}</span>
      {detail.answered} of {detail.responses} answered
    </p>
    {#if detail.stats}
      <p class="fc-muted mt-1">Mean {detail.stats.mean}{#if detail.stats.median !== undefined}, median {detail.stats.median}{/if}{#if detail.stats.min !== undefined && detail.stats.max !== undefined}, range {detail.stats.min} to {detail.stats.max}{/if}.</p>
    {/if}
    {#if detail.kind !== 'text'}
      <ul class="mt-3 space-y-3" data-testid="options">
        {#each detail.options as o (o.id)}
          <li>
            <div class="flex justify-between gap-2"><span dir="auto">{o.label}</span><span class="tabular-nums" dir="ltr">{o.count} · {pct(o.share)}</span></div>
            <div class="mt-1 h-2 rounded-full bg-[var(--fc-sunken)] ring-1 ring-inset ring-[var(--fc-border)]"><div class="h-2 rounded-full bg-[var(--fc-accent)]" style:width={pct(o.share)}></div></div>
          </li>
        {:else}
          <li class="fc-muted">Dates have no chart yet.</li>
        {/each}
      </ul>
    {:else}
      <h3 class="mt-3 font-medium">Top words</h3>
      {#if detail.themes?.length}
        <ul class="mt-1 space-y-1" data-testid="themes">
          {#each detail.themes as t (t.id)}
            <li class="flex justify-between gap-2"><span dir="auto">{t.label}</span><span class="tabular-nums" dir="ltr">{t.count} · {pct(t.share)}</span></li>
          {/each}
        </ul>
      {:else}
        <p class="fc-muted mt-1" data-testid="themes-empty">{detail.themes ? NO_THEMES : THEMES_NOT_SHARED}</p>
      {/if}
    {/if}
  {/if}
</aside>
