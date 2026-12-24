<script lang="ts">
  import { msg, num, pct, t, together } from '../i18n/i18n.svelte';
  import type { CitySpec } from '@form-city/city';
  import type { QuestionChange } from '@form-city/core';
  import { homeFocus } from '../ui/focus';
  import Icon from '../ui/Icon.svelte';
  import IconButton from '../ui/IconButton.svelte';
  import { KIND_NAMES } from '../wizard/wizard';
  import { NO_THEMES, THEMES_NOT_SHARED, leadOf, rowsOf, selectBuilding, type Detail, type Selection } from './explorer';

  let {
    detail, city, others, compare, changes, olderName, colorOf, highlighted, canEnter, onselect, onhighlight, oncompare, onenter, onthemes, onsort, onpicture, onclose
  }: {
    detail: Exclude<Detail, { level: 'city' }>;
    city: CitySpec;
    /** The other questions, for a comparison. */
    others: { id: string; title: string }[];
    compare: Extract<Detail, { level: 'question' }> | null;
    /** What changed since an older survey, and its name. A question that it does not have has no changes. */
    changes: QuestionChange | null;
    olderName: string | null;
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
    /** Make a picture of this question to post or send. */
    onpicture: () => void;
    onclose: () => void;
  } = $props();

  const facts = (s: { mean: number; median?: number; min?: number; max?: number }) =>
    together([t('mean {n}', { n: s.mean }), ...(s.median === undefined ? [] : [t('median {n}', { n: s.median })]), ...(s.min === undefined || s.max === undefined ? [] : [t('from {min} to {max}', { min: s.min, max: s.max })])], 'unit');

  const was = $derived(new Map(changes?.answers.filter((a) => !a.gone).map((a) => [a.id, a])));
  const gone = $derived(changes?.answers.filter((a) => a.gone) ?? []);
  const WORDS = { higher: msg('{share} before. Clearly higher now.'), lower: msg('{share} before. Clearly lower now.'), same: msg('{share} before. About the same.') };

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
      {@const old = linked ? was.get(o.id) : undefined}
      <li>
        <button type="button" tabindex={linked ? 0 : -1} class={['fc-bar-row', linked && highlighted === o.id && 'fc-bar-on']} onpointerenter={() => linked && onhighlight(o.id)} onpointerleave={() => linked && onhighlight(null)} onfocus={() => linked && onhighlight(o.id)} onblur={() => linked && onhighlight(null)}>
          <span class="flex justify-between gap-2"><span dir="auto" class="min-w-0 break-words">{o.label}</span><span class="shrink-0 tabular-nums" dir="ltr">{num(o.count)} · {pct(o.share)}</span></span>
          <span class="fc-share relative mt-1 block">
            <span class="block h-1.5 overflow-hidden rounded-full bg-[var(--fc-sunken)]"><span class="block h-full origin-left rounded-full rtl:origin-right" style:transform={`scaleX(${Math.min(1, o.share)})`} style:background={linked ? colorOf(o.id) : 'var(--fc-control)'}></span></span>
            {#if old}<span class="absolute -inset-y-1 w-0.5 rounded-full bg-[var(--fc-text)]" style:inset-inline-start={`calc(${Math.min(1, old.before) * 100}% - 1px)`} aria-hidden="true"></span>{/if}
          </span>
          {#if old}<span class={['mt-1 block', old.change === 'same' ? 'fc-muted' : 'font-medium']} data-testid="was" data-change={old.change}>{t(WORDS[old.change], { share: pct(old.before) })}</span>{/if}
        </button>
      </li>
    {:else}
      <li class="fc-muted" data-testid="rows-empty">{t(d.kind === 'text' ? (d.themes ? NO_THEMES : THEMES_NOT_SHARED) : msg('No answer could be counted.'))}</li>
    {/each}
  </ul>
{/snippet}

<aside
  aria-label={t('Details')}
  {@attach homeFocus}
  class={['fc-sheet pointer-events-auto', drag === null && 'fc-sheet-rest']}
  style:--cover={cover}
  data-testid="sheet"
  data-stop={stop}
>
  <button type="button" class="fc-grab md:hidden" aria-label={[t('Show more details'), t('Show all details'), t('Show fewer details')][stop]} onpointerdown={down} onpointermove={moved} onpointerup={up} onpointercancel={() => (drag = null)} onclick={(e) => e.detail === 0 && (stop = (stop + 1) % 3)}><span></span></button>
  <header class="flex items-start gap-1 ps-4 pe-2 md:pt-2">
    <h2 class="min-w-0 flex-1 py-1.5 text-base leading-6 font-semibold break-words" dir="auto" aria-live="polite">{detail.title}</h2>
    {#if detail.level === 'question'}<IconButton icon="photo" label={t('Save a picture of this question')} data-testid="question-picture" onclick={onpicture} />{/if}
    <IconButton icon="close" label={t('Close')} data-testid="sheet-close" onclick={onclose} />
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
      {#if lead}<p class="text-pretty" data-testid="lead">{lead}</p>{/if}
      <p class="fc-muted">{t(KIND_NAMES[detail.kind])}. {t('{n} of {all} answered.', { n: detail.answered, all: detail.responses })}</p>
      {#if detail.stats}
        <p class="fc-muted" data-testid="stats">{facts(detail.stats)}</p>
      {/if}
      {#if olderName && !changes}<p class="fc-muted mt-2" data-testid="not-compared">{t('{name} does not have this question.', { name: olderName })}</p>{/if}
      {#if changes?.mean}<p class="fc-muted">{t('The mean was {n} before.', { n: num(changes.mean.before) })}</p>{/if}
      {@render bars(detail, true)}
      {#if gone.length}
        <p class="mt-3 font-medium">{t('Nobody gives these answers now')}</p>
        <ul class="fc-muted" data-testid="gone">{#each gone as a (a.id)}<li dir="auto">{a.label}: {pct(a.before)}</li>{/each}</ul>
      {/if}
      {#if detail.kind === 'text' && onsort && onthemes}
        {#if !detail.grouped}<p class="fc-muted mt-3">{t('These are common words. Group the answers to see what people mean.')}</p>{/if}
        <div class="mt-2 flex flex-wrap gap-2">
          {#if detail.grouped !== 'ai'}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="sort-open" onclick={onsort}>{detail.grouped ? t('Go on sorting') : t('Sort by hand')}</button>{/if}
          {#if detail.grouped !== 'hand'}<button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" data-testid="themes-open" onclick={onthemes}>{detail.grouped ? t('Edit the themes') : t('Group with Claude')}</button>{/if}
        </div>
      {/if}
      <div class="mt-3 flex items-center gap-2">
        {#if canEnter}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="enter-building" onclick={onenter}><Icon name="enter" size={16} />{t('Go inside')}</button>{/if}
        {#if others.length}
          <select class="fc-field fc-btn-sm min-w-0 flex-1" aria-label={t('Compare with another question')} value={compare ? (others.find((o) => o.title === compare.title)?.id ?? '') : ''} onchange={(e) => oncompare(e.currentTarget.value)} data-testid="compare">
            <option value="">{t('Compare with…')}</option>
            {#each others as o (o.id)}<option value={o.id}>{o.title}</option>{/each}
          </select>
        {/if}
      </div>
      {#if compare}
        <section class="mt-4 border-t border-[var(--fc-border)] pt-3" aria-label={t('Comparison')} data-testid="comparison">
          <h3 class="font-semibold break-words" dir="auto">{compare.title}</h3>
          <p class="fc-muted">{t('{n} of {all} answered.', { n: compare.answered, all: compare.responses })} {t('Same scale: the full bar is 100%.')}</p>
          {@render bars(compare, false)}
          <details class="mt-2" data-testid="compare-table">
            <summary class="fc-link w-fit cursor-pointer py-1">{t('See both as one table')}</summary>
            <table class="fc-table mt-1 w-full">
              <thead><tr><th scope="col">{t('Answer')}</th><th scope="col" class="fc-num">{t('Count|number of answers')}</th><th scope="col" class="fc-num">{t('Share|part of all answers')}</th></tr></thead>
              {#each [detail, compare] as d, n (n)}
                <tbody>
                  <tr><th scope="rowgroup" colspan="3" class="text-start" dir="auto">{d.title}</th></tr>
                  {#each rowsOf(d) as o (o.id)}<tr><th scope="row" class="font-normal" dir="auto">{o.label}</th><td class="fc-num" dir="ltr">{num(o.count)}</td><td class="fc-num" dir="ltr">{pct(o.share)}</td></tr>{/each}
                </tbody>
              {/each}
            </table>
          </details>
        </section>
      {/if}
    {/if}
  </div>
</aside>
