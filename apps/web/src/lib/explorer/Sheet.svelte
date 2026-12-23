<script lang="ts">
  import type { QuestionKind } from '@form-city/core';
  import type { CitySpec } from '@form-city/city';
  import Icon from '../ui/Icon.svelte';
  import IconButton from '../ui/IconButton.svelte';
  import { NO_THEMES, THEMES_NOT_SHARED, leadOf, rowsOf, selectBuilding, type Detail, type Selection } from './explorer';

  let {
    detail, city, others, compare, colorOf, highlighted, canEnter, onselect, onhighlight, oncompare, onenter, onthemes, onsort, onclose
  }: {
    detail: Exclude<Detail, { level: 'city' }>;
    city: CitySpec;
    /** The other questions, for a comparison. */
    others: { id: string; title: string }[];
    compare: Extract<Detail, { level: 'question' }> | null;
    /** The colour of the answer in the city. */
    colorOf: (optionId: string) => string;
    highlighted: string | null;
    canEnter: boolean;
    onselect: (s: Selection) => void;
    onhighlight: (optionId: string | null) => void;
    oncompare: (questionId: string) => void;
    onenter: () => void;
    /** Group the written answers. Not there when the answers cannot be grouped, as in a shared city. */
    onthemes?: () => void;
    /** Read the answers and group them by hand. */
    onsort?: () => void;
    onclose: () => void;
  } = $props();

  const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
  const KIND: Record<QuestionKind, string> = { single: 'One answer each', multi: 'Several answers each', scale: 'Rating', number: 'Number', text: 'Written answers', date: 'Date' };

  // On a phone the sheet has three stops. A finger drags it, and the button moves it one stop.
  const STOPS = [0.16, 0.44, 0.86]; // share of the screen that it covers
  let stop = $state(1);
  let drag = $state<number | null>(null); // share while a finger holds it
  let from = { y: 0, at: 0, t: 0, v: 0 };
  const cover = $derived(drag ?? STOPS[stop]!);
  function down(e: PointerEvent) {
    from = { y: e.clientY, at: STOPS[stop]!, t: e.timeStamp, v: 0 };
    drag = STOPS[stop]!;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function moved(e: PointerEvent) {
    if (drag === null) return;
    const next = Math.max(0.1, Math.min(0.9, from.at + (from.y - e.clientY) / innerHeight));
    from.v = (next - drag) / Math.max(1, e.timeStamp - from.t);
    from.t = e.timeStamp;
    drag = next;
  }
  function up(e: PointerEvent) {
    if (drag === null) return;
    // A flick goes on in its direction. A slow release goes to the nearest stop. A tap moves one stop.
    if (Math.abs(e.clientY - from.y) < 5) stop = (stop + 1) % 3;
    else {
      const aim = drag + from.v * 180;
      stop = STOPS.reduce((best, s, i) => (Math.abs(s - aim) < Math.abs(STOPS[best]! - aim) ? i : best), 0);
    }
    drag = null;
  }
</script>

{#snippet bars(d: Extract<Detail, { level: 'question' }>, linked: boolean)}
  <ul class="mt-3 space-y-1" data-testid={d.kind === 'text' ? 'themes' : 'options'}>
    {#each rowsOf(d) as o (o.id)}
      <li>
        <button type="button" tabindex={linked ? 0 : -1} class={['fc-bar-row', linked && highlighted === o.id && 'fc-bar-on']} onpointerenter={() => linked && onhighlight(o.id)} onpointerleave={() => linked && onhighlight(null)} onfocus={() => linked && onhighlight(o.id)} onblur={() => linked && onhighlight(null)}>
          <span class="flex justify-between gap-2"><span dir="auto" class="min-w-0 break-words">{o.label}</span><span class="shrink-0 tabular-nums" dir="ltr">{o.count} · {pct(o.share)}</span></span>
          <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--fc-sunken)]"><span class="block h-full origin-left rounded-full rtl:origin-right" style:transform={`scaleX(${Math.min(1, o.share)})`} style:background={linked ? colorOf(o.id) : 'var(--fc-control)'}></span></span>
        </button>
      </li>
    {:else}
      <li class="fc-muted" data-testid="rows-empty">{d.kind === 'text' ? (d.themes ? NO_THEMES : THEMES_NOT_SHARED) : 'No answer could be counted.'}</li>
    {/each}
  </ul>
{/snippet}

<aside
  aria-label="Details"
  class={['fc-sheet pointer-events-auto', drag === null && 'fc-sheet-rest']}
  style:--cover={cover}
  data-testid="sheet"
  data-stop={stop}
>
  <button type="button" class="fc-grab md:hidden" aria-label={['Show more details', 'Show all details', 'Show fewer details'][stop]} onpointerdown={down} onpointermove={moved} onpointerup={up} onpointercancel={() => (drag = null)} onclick={(e) => e.detail === 0 && (stop = (stop + 1) % 3)}><span></span></button>
  <header class="flex items-start gap-1 ps-4 pe-2 md:pt-2">
    <h2 class="min-w-0 flex-1 py-1.5 text-base leading-6 font-semibold break-words" dir="auto" aria-live="polite">{detail.title}</h2>
    <IconButton icon="close" label="Close" data-testid="sheet-close" onclick={onclose} />
  </header>
  <div class="fc-sheet-body px-4 pb-4 text-sm">
    {#if detail.level === 'district'}
      <ul class="-mx-3">
        {#each detail.questions as q (q.id)}
          <li><button type="button" class="fc-row" dir="auto" onclick={() => onselect(selectBuilding(q.id, city))}>{q.title}</button></li>
        {/each}
      </ul>
    {:else}
      {@const lead = leadOf(detail)}
      {#if lead}<p class="text-pretty" dir="auto" data-testid="lead">{lead}</p>{/if}
      <p class="fc-muted">{KIND[detail.kind]}. {detail.answered} of {detail.responses} answered.</p>
      {#if detail.stats}
        <p class="fc-muted">Mean {detail.stats.mean}{#if detail.stats.median !== undefined}, median {detail.stats.median}{/if}{#if detail.stats.min !== undefined && detail.stats.max !== undefined}, range {detail.stats.min} to {detail.stats.max}{/if}.</p>
      {/if}
      {@render bars(detail, true)}
      {#if detail.kind === 'text' && onsort && onthemes}
        {#if !detail.grouped}<p class="fc-muted mt-3">These are common words. Group the answers to see what people mean.</p>{/if}
        <div class="mt-2 flex flex-wrap gap-2">
          {#if detail.grouped !== 'ai'}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="sort-open" onclick={onsort}>{detail.grouped ? 'Go on sorting' : 'Sort by hand'}</button>{/if}
          {#if detail.grouped !== 'hand'}<button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" data-testid="themes-open" onclick={onthemes}>{detail.grouped ? 'Edit the themes' : 'Group with Claude'}</button>{/if}
        </div>
      {/if}
      <div class="mt-3 flex items-center gap-2">
        {#if canEnter}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="enter-building" onclick={onenter}><Icon name="enter" size={16} />Go inside</button>{/if}
        {#if others.length}
          <select class="fc-field fc-btn-sm min-w-0 flex-1" aria-label="Compare with another question" value={compare ? (others.find((o) => o.title === compare.title)?.id ?? '') : ''} onchange={(e) => oncompare(e.currentTarget.value)} data-testid="compare">
            <option value="">Compare with…</option>
            {#each others as o (o.id)}<option value={o.id}>{o.title}</option>{/each}
          </select>
        {/if}
      </div>
      {#if compare}
        <section class="mt-4 border-t border-[var(--fc-border)] pt-3" aria-label="Comparison" data-testid="comparison">
          <h3 class="font-semibold break-words" dir="auto">{compare.title}</h3>
          <p class="fc-muted">{compare.answered} of {compare.responses} answered. Same scale: the full bar is 100%.</p>
          {@render bars(compare, false)}
          <details class="mt-2" data-testid="compare-table">
            <summary class="fc-link w-fit cursor-pointer py-1">See both as one table</summary>
            <table class="fc-table mt-1 w-full">
              <thead><tr><th scope="col">Answer</th><th scope="col" class="fc-num">Count</th><th scope="col" class="fc-num">Share</th></tr></thead>
              {#each [detail, compare] as d, n (n)}
                <tbody>
                  <tr><th scope="rowgroup" colspan="3" class="text-start" dir="auto">{d.title}</th></tr>
                  {#each rowsOf(d) as o (o.id)}<tr><th scope="row" class="font-normal" dir="auto">{o.label}</th><td class="fc-num" dir="ltr">{o.count}</td><td class="fc-num" dir="ltr">{pct(o.share)}</td></tr>{/each}
                </tbody>
              {/each}
            </table>
          </details>
        </section>
      {/if}
    {/if}
  </div>
</aside>
