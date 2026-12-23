<script lang="ts">
  import { pct, t, together } from '../i18n/i18n.svelte';
  /**
   * The same city as a flat drawing (PLAN 7.4, "Lite mode"): for a browser with no 3D, for a weak battery, and for print.
   * It reads the same CitySpec. The height of a bar is the floors of the answer, on the one scale of the city.
   */
  import { MAX_FLOORS, type CitySpec } from '@form-city/city';
  import { selectBuilding, type Selection } from '../explorer/explorer';
  import { huesOf, slotsOf } from './boxes';
  import { OTHER_COLOR, type InfoOf } from './dress';

  let { city, selection, highlighted, infoOf, titleOf, onselect, onhighlight }: {
    city: CitySpec;
    selection: Selection;
    highlighted: string | null;
    infoOf: InfoOf;
    titleOf: (questionId: string) => string;
    onselect: (s: Selection) => void;
    onhighlight: (h: { questionId: string; optionId: string; x: number; y: number } | null) => void;
  } = $props();

  const hues = $derived(huesOf(city));
  const best = (b: CitySpec['buildings'][number]) => b.units.reduce<(typeof b.units)[number] | undefined>((a, u) => (u.floors > (a?.floors ?? 0) ? u : a), undefined);
  const faded = (b: CitySpec['buildings'][number]) => (selection.questionId ? b.questionId !== selection.questionId : !!selection.districtId && b.districtId !== selection.districtId);
</script>

<div class="absolute inset-0 overflow-auto px-3 pt-20 pb-28" data-testid="flat-map">
  <div class="mx-auto grid max-w-6xl gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
    {#each city.districts as d (d.id)}
      <section aria-label={d.title}>
        <h2 class="mb-2 text-sm font-semibold" dir="auto">{d.title}</h2>
        <div class="grid grid-cols-2 gap-2">
          {#each city.buildings.filter((b) => b.districtId === d.id) as b (b.questionId)}
            {@const slots = slotsOf(b, hues.get(b.districtId) ?? 0)}
            {@const top = best(b)}
            {@const lead = top && infoOf(b.questionId, top.optionId)}
            <button type="button" class={['fc-flat', faded(b) && 'opacity-40']} aria-pressed={selection.questionId === b.questionId} onclick={() => onselect(selectBuilding(b.questionId, city))}>
              <span class="line-clamp-2 min-h-8 text-start text-xs leading-4 font-medium" dir="auto">{titleOf(b.questionId)}</span>
              <svg viewBox={`0 0 ${Math.max(1, slots.length) * 10} 50`} preserveAspectRatio="none" class="mt-1 h-20 w-full" aria-hidden="true">
                <line x1="0" x2={Math.max(1, slots.length) * 10} y1="49.7" y2="49.7" stroke="currentColor" stroke-opacity="0.35" stroke-width="0.6" />
                {#each slots as s, i (s.optionId)}
                  {@const h = (s.floors / MAX_FLOORS) * 49}
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <rect x={i * 10 + 1} width="8" y={49.4 - h} height={Math.max(0.6, h)} fill={infoOf(b.questionId, s.optionId)?.isOther ? OTHER_COLOR : s.color} stroke={highlighted === s.optionId && selection.questionId === b.questionId ? 'currentColor' : 'none'} stroke-width="0.8" onpointermove={(e) => onhighlight({ questionId: b.questionId, optionId: s.optionId, x: e.clientX, y: e.clientY })} onpointerleave={() => onhighlight(null)} />
                {/each}
              </svg>
              <span class="fc-muted block truncate text-start text-xs" dir="auto">{lead ? together([lead.label, pct(lead.share, 0)], 'unit') : t('No answers')}</span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>
