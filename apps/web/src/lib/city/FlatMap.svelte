<script lang="ts">
  import { pct, t } from '../i18n/i18n.svelte';
  /**
   * The same city as a flat drawing (PLAN 7.4, "Lite mode"): for a browser with no 3D, for a weak battery, and for print.
   * It reads the same CitySpec. A tower has one row of windows for each floor, and all questions share one scale.
   */
  import type { CitySpec } from '@form-city/city';
  import { colorsOf } from '../explorer/colors';
  import { selectBuilding, type Selection } from '../explorer/explorer';
  import type { InfoOf } from './dress';

  let { city, selection, highlighted, infoOf, titleOf, onselect, onhighlight }: {
    city: CitySpec;
    selection: Selection;
    highlighted: string | null;
    infoOf: InfoOf;
    titleOf: (questionId: string) => string;
    onselect: (s: Selection) => void;
    onhighlight: (h: { questionId: string; optionId: string; x: number; y: number } | null) => void;
  } = $props();

  const top = $derived(Math.max(1, ...city.buildings.flatMap((b) => b.units.map((u) => u.floors)))); // the highest tower fills its street
  const faded = (b: CitySpec['buildings'][number]) => (selection.questionId ? b.questionId !== selection.questionId : !!selection.districtId && b.districtId !== selection.districtId);
</script>

<div class={['absolute inset-0 overflow-auto px-3 pt-20 pb-28 md:px-6', selection.questionId && 'md:pe-[23rem]']} data-testid="flat-map">
  <div class="mx-auto max-w-7xl">
    {#each city.districts as d (d.id)}
      <section aria-label={d.title} class="mb-8">
        <h2 class="mb-3 text-base font-semibold" dir="auto">{d.title}</h2>
        <div class="fc-flat-grid">
          {#each city.buildings.filter((b) => b.districtId === d.id) as b (b.questionId)}
            {@const colors = colorsOf(city, b.questionId, infoOf)}
            <button type="button" class={['fc-flat', b.units.length > 6 && 'fc-flat-wide', faded(b) && 'opacity-45']} aria-pressed={selection.questionId === b.questionId} onclick={() => onselect(selectBuilding(b.questionId, city))}>
              <span class="line-clamp-2 w-full text-start text-sm leading-5 font-semibold" dir="auto">{titleOf(b.questionId)}</span>
              {#if b.units.length === 0}<span class="fc-muted text-sm">{t('No answers')}</span>{/if}
              <span class="fc-flat-street">
                {#each b.units as u (u.optionId)}
                  {@const info = infoOf(b.questionId, u.optionId)}
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <span class="fc-flat-lot" onpointermove={(e) => onhighlight({ questionId: b.questionId, optionId: u.optionId, x: e.clientX, y: e.clientY })} onpointerleave={() => onhighlight(null)}>
                    <span class="fc-flat-share">{info ? pct(info.share, 0) : ''}</span>
                    <span class="fc-flat-tower" class:fc-flat-on={highlighted === u.optionId && selection.questionId === b.questionId} style:--floors={u.floors} style:block-size="{(u.floors / top) * 100}%" style:background-color={colors.get(u.optionId)}></span>
                  </span>
                {/each}
              </span>
              <span class="fc-flat-names">
                {#each b.units as u (u.optionId)}<span class="line-clamp-2 break-words" dir="auto">{infoOf(b.questionId, u.optionId)?.label ?? ''}</span>{/each}
              </span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>
