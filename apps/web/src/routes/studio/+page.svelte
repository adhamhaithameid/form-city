<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { ASSETS, factsOf, findAssets, stepAsset } from '../../lib/studio/assets';
  import Studio from '../../lib/studio/Studio.svelte';
  import Thumb from '../../lib/studio/Thumb.svelte';
  import { createThumbs } from '../../lib/studio/thumbs';
  import IconButton from '../../lib/ui/IconButton.svelte';

  // A viewer for the developer: one asset at a time, and nothing else.
  const COLORS = ['#c8644a', '#4f86ad', '#d49a3f', '#5b9270', '#d8d5cd', '#3b3f46'];
  let id = $state(ASSETS[0]!.id);
  let query = $state('');
  let tint = $state(COLORS[0]!);
  let night = $state(false);
  let wire = $state(false);
  let turning = $state(false);
  let person = $state(false);
  let bare = $state(false); // only the picture
  let ready = $state(false);
  let triangles = $state(0);
  let view = $state<ReturnType<typeof Studio>>();
  const thumbs = createThumbs(COLORS[0]!);

  const asset = $derived(ASSETS.find((a) => a.id === id) ?? ASSETS[0]!);
  const list = $derived(findAssets(ASSETS, query));
  const groups = $derived([...new Set(list.map((a) => a.group))]);
  const size = $derived(asset.type === 'model' ? factsOf(asset.model).size.map((v) => (v < 10 ? v.toFixed(2) : v.toFixed(0))).join(' × ') + ' m' : '');

  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (ASSETS.some((a) => a.id === h)) id = h; };
  onMount(() => {
    fromHash();
    ready = true;
    return () => thumbs.dispose();
  });
  $effect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    const hash = `#${encodeURIComponent(id)}`;
    if (!ready || location.hash === hash) return;
    // Safari permits 100 changes of the address in 10 seconds. With a held arrow key, only the last asset goes into it.
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, fragment only
    const later = setTimeout(() => void goto(location.pathname + hash, { shallow: true, replace: true }), 120);
    return () => clearTimeout(later);
  });

  function onkeydown(e: KeyboardEvent) {
    const typing = e.target instanceof HTMLInputElement;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && !typing)) id = stepAsset(list, id, 1)?.id ?? id;
    else if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && !typing)) id = stepAsset(list, id, -1)?.id ?? id;
    else if (e.key === 'Escape') bare = false;
    else if (typing) return;
    else if (e.key === 'n') night = !night;
    else if (e.key === 'w') wire = !wire;
    else if (e.key === 't') turning = !turning;
    else if (e.key === 'p') person = !person;
    else if (e.key === 'f') bare = !bare;
    else if (e.key === '0') view?.reset();
    else return;
    e.preventDefault();
  }
</script>

<svelte:head>
  <title>{asset.name} · Form City studio</title>
  <meta name="robots" content="noindex" />
</svelte:head>
<svelte:window {onkeydown} onhashchange={fromHash} />

<main class="flex h-dvh w-full overflow-hidden text-[var(--fc-text)] max-md:flex-col-reverse" data-testid="studio" data-asset={id} data-hydrated={ready}>
  <h1 class="sr-only">Studio</h1>
  {#if !bare}
    <nav aria-label="Assets" class="flex w-60 shrink-0 flex-col border-e border-[var(--fc-border)] bg-[var(--fc-surface-solid)] max-md:h-2/5 max-md:w-full max-md:border-t">
      <input type="search" class="fc-field m-2" placeholder="Find an asset" aria-label="Find an asset" bind:value={query} />
      <div class="flex-1 overflow-y-auto px-2 pb-2">
        {#each groups as g (g)}
          <h2 class="sticky top-0 z-10 bg-[var(--fc-surface-solid)] py-1.5 text-xs font-semibold">{g}</h2>
          <div class="grid grid-cols-2 gap-1 max-md:grid-cols-4">
            {#each list.filter((a) => a.group === g) as a (a.id)}<Thumb asset={a} {thumbs} current={a.id === id} onpick={() => (id = a.id)} />{/each}
          </div>
        {:else}
          <p class="fc-muted p-2 text-sm">Nothing matches.</p>
        {/each}
      </div>
    </nav>
  {/if}
  <div class="relative min-h-0 min-w-0 flex-1">
    {#if ready}
      <svelte:boundary>
        <Canvas toneMapping={ACESFilmicToneMapping} shadows={PCFShadowMap}>
          <Studio bind:this={view} {asset} {tint} {night} {wire} {turning} {person} onfacts={(f) => (triangles = f.triangles)} />
        </Canvas>
        {#snippet failed()}
          <p class="p-4 pt-20 text-sm" data-testid="no-3d">This browser cannot draw 3D (no WebGL). The list still works.</p>
        {/snippet}
      </svelte:boundary>
    {/if}
    {#if !bare}
      <p class="pointer-events-none absolute start-4 top-3 text-sm"><strong class="block text-base">{asset.name}</strong><span class="fc-muted tabular-nums" data-testid="facts">{Math.round(triangles).toLocaleString('en-US')} triangles{size ? `, ${size}` : ''}</span></p>
      <div class="fc-bar absolute bottom-3 left-1/2 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap justify-center" role="toolbar" aria-label="View" data-dock>
        {#each COLORS as c (c)}<button type="button" class="fc-swatch max-md:nth-[6]:hidden" style:background={c} aria-label={`Colour ${c}`} aria-pressed={tint === c} onclick={() => (tint = c)}></button>{/each}
        <IconButton icon={night ? 'moon' : 'sun'} label="Day or night (N)" tip="top" aria-pressed={night} onclick={() => (night = !night)} />
        <IconButton icon="walk" label="A person beside it (P)" tip="top" aria-pressed={person} onclick={() => (person = !person)} />
        <IconButton icon="wire" label="Wireframe (W)" tip="top" aria-pressed={wire} onclick={() => (wire = !wire)} />
        <IconButton icon="turn" label="Turn around (T)" tip="top" aria-pressed={turning} onclick={() => (turning = !turning)} />
        <IconButton icon="view" label="Only the picture (F)" tip="top" onclick={() => (bare = true)} />
      </div>
    {/if}
  </div>
</main>
