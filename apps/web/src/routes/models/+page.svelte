<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { LinearSRGBColorSpace, NoToneMapping } from 'three';
  import { CATALOG, model, type ModelName } from '../../lib/world/catalog';
  import Gallery from '../../lib/world/Gallery.svelte';

  const groups = Object.keys(CATALOG) as (keyof typeof CATALOG)[];
  let group = $state<keyof typeof CATALOG | 'people'>('nature');
  let night = $state(false);
  const names = $derived(group === 'people' ? [] : (Object.keys(CATALOG[group]) as ModelName[]));
  const triangles = (n: ModelName) => Math.round(model(n).attributes.position.count / 3);
</script>

<svelte:head>
  <title>Form City models</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<!-- A page for the people who build the city: every model of lib/world on one floor. -->
<main class="relative h-dvh w-full overflow-hidden text-[var(--fc-text)]" data-testid="models" data-theme={night ? 'night' : 'day'}>
  <Canvas colorSpace={LinearSRGBColorSpace} toneMapping={NoToneMapping}>
    <Gallery {names} people={group === 'people'} {night} />
  </Canvas>
  <div class="absolute start-3 top-3 flex flex-wrap gap-1" role="group" aria-label="Model groups">
    {#each [...groups, 'people' as const] as g (g)}
      <button type="button" class={['fc-btn fc-btn-sm', g === group ? 'fc-btn-primary' : 'fc-btn-hud']} aria-pressed={g === group} onclick={() => (group = g)}>{g}</button>
    {/each}
    <button type="button" class="fc-btn fc-btn-sm fc-btn-hud" aria-pressed={night} onclick={() => (night = !night)}>{night ? 'Night' : 'Day'}</button>
  </div>
  <p class="fc-panel absolute start-3 bottom-3 max-h-40 max-w-xl overflow-y-auto">{names.map((n) => `${n} (${triangles(n)})`).join(', ') || '96 random people'}</p>
</main>
