<script lang="ts">
  import type { Family } from '@form-city/city';
  import Icon from '../ui/Icon.svelte';

  let { text, perPerson, families, night, class: extra = '' }: { text: string; perPerson: number; families: Family[]; night: boolean; class?: string } = $props();
  const NAMES: Record<Family, [string, string]> = {
    residential: ['Homes', 'choose one'],
    commercial: ['Shops', 'choose many'],
    civic: ['Halls', 'ratings'],
    industrial: ['Tanks', 'numbers'],
    public: ['Towers in a square', 'common words or themes'],
    transit: ['Stations', 'dates']
  };
  const [short, rest] = $derived.by(() => {
    const i = text.indexOf('. ');
    return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + 2)];
  });
</script>

<details class={['fc-panel fc-legend pointer-events-auto w-fit max-w-72', extra]} data-testid="legend">
  <summary class="flex cursor-pointer items-center gap-2"><Icon name="info" size={16} />{short}</summary>
  <ul class="fc-muted mt-2 space-y-1">
    {#if rest}<li>{rest}</li>{/if}
    <li>One row of windows is one floor.</li>
    {#if night}<li>Lit windows show the same share.</li>{/if}
    {#if perPerson > 0}<li>1 person = {perPerson} {perPerson === 1 ? 'answer' : 'answers'}</li>{/if}
    {#each families as f (f)}<li>{NAMES[f][0]}: {NAMES[f][1]}</li>{/each}
    <li>Trees, cars, and roads are decoration.</li>
  </ul>
</details>
