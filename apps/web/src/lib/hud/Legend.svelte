<script lang="ts">
  import { msg, t, tn } from '../i18n/i18n.svelte';
  import type { Family, LegendSpec } from '@form-city/city';
  import { legendLines } from '../i18n/labels';
  import Icon from '../ui/Icon.svelte';

  let { legend, perPerson, families, night, lines: older = false, class: extra = '' }: { legend: LegendSpec; perPerson: number; families: Family[]; night: boolean; lines?: boolean; class?: string } = $props();
  const NAMES: Record<Family, [string, string]> = {
    residential: [msg('Homes'), msg('choose one')],
    commercial: [msg('Shops'), msg('choose many')],
    civic: [msg('Halls|public buildings'), msg('ratings')],
    industrial: [msg('Tanks|buildings for liquids'), msg('numbers')],
    public: [msg('Towers in a square'), msg('common words or themes')],
    transit: [msg('Stations|of trains'), msg('dates')]
  };
  const lines = $derived(legendLines(legend));
</script>

<details class={['fc-panel fc-legend pointer-events-auto w-fit max-w-72', extra]} data-testid="legend">
  <summary class="flex cursor-pointer items-center gap-2"><Icon name="info" size={16} />{lines[0]}</summary>
  <ul class="fc-muted mt-2 space-y-1">
    <li>{lines[1]}</li>
    <li>{t('One row of windows is one floor.')}</li>
    {#if night}<li>{t('Lit windows show the same share.')}</li>{/if}
    {#if older}<li>{t('Thin lines in the city show the height that an answer had before.')}</li>{/if}
    {#if perPerson > 0}<li>{tn('1 person = {n} answer', '1 person = {n} answers', perPerson)}</li>{/if}
    {#each families as f (f)}<li>{t(NAMES[f][0])}: {t(NAMES[f][1])}</li>{/each}
    <li>{t('Trees, cars, roads, and everything outside the city are decoration.')}</li>
  </ul>
</details>
