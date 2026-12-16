<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { onMount } from 'svelte';
  import { afterNavigate, replaceState } from '$app/navigation';
  import { resolve as route } from '$app/paths';
  import { page } from '$app/state';
  import { generateCity, type CitySpec } from '@form-city/city';
  import type { Snapshot } from '@form-city/core';
  import City, { type Hover } from '../../../lib/city/City.svelte';
  import Stats from '../../../lib/city/Stats.svelte';
  import Palette from '../../../lib/palette/Palette.svelte';
  import { buildItems, type PaletteItem } from '../../../lib/palette/palette';
  import Breadcrumbs from '../../../lib/explorer/Breadcrumbs.svelte';
  import Sheet from '../../../lib/explorer/Sheet.svelte';
  import TableView from '../../../lib/explorer/TableView.svelte';
  import { crumbs, detailOf, fromHash, optionInfo, parentOf, step, toHash, type Selection } from '../../../lib/explorer/explorer';
  import { telemetry } from '../../../lib/telemetry';
  import { ApiError, createApi } from '../../../lib/share/api';
  import { API_URL } from '../../../lib/share/config';
  import { isShareId, keyFromHash } from '../../../lib/share/publish';
  import { deleteShareKey, loadShareKey, loadShareKeyFor, saveShareKey } from '../../../lib/storage/idb';
  import type { ShareKey } from '../../../lib/storage/share';
  import { atmosphere, resolve } from '../../../lib/theme/theme';

  const shareId = page.params.shareId ?? '';
  type View = { kind: 'loading' } | { kind: 'ready'; snapshot: Snapshot; city: CitySpec } | { kind: 'missing' } | { kind: 'error'; message: string };
  let view = $state.raw<View>({ kind: 'loading' });
  let keySaved = $state(false);
  let owner = $state<ShareKey | null>(null); // this device holds the edit key of this city
  let local = $state(false); // and the saved project here is the one this city was made from
  let confirming = $state(false);
  let busy = $state(false);
  let ownerError = $state('');
  let tables = $state(false);
  let palette = $state(false);
  let selection = $state<Selection>({});
  let hover = $state<Hover | null>(null);
  let drawCalls = $state(0);
  let frames = $state(0);
  let hydrated = $state(false);
  let ready = false;
  let prefersDark = $state(false);

  // The viewer sees the theme the owner chose. "system" follows this device.
  const resolved = $derived(view.kind === 'ready' ? resolve(view.snapshot.theme, prefersDark) : resolve('system', prefersDark));
  const atmo = $derived(atmosphere(resolved === 'night' ? 1 : 0));
  $effect(() => {
    document.documentElement.dataset.theme = resolved;
  });

  async function load() {
    view = { kind: 'loading' };
    if (!isShareId(shareId)) {
      view = { kind: 'missing' };
      return;
    }
    try {
      const snapshot = await createApi(API_URL).get(shareId);
      const city = generateCity(snapshot.aggregates, snapshot.dataset, snapshot.city);
      selection = fromHash(location.hash, city);
      view = { kind: 'ready', snapshot, city };
      telemetry.track('share_viewed');
    } catch (e) {
      view = e instanceof ApiError && e.code === 'not_found' ? { kind: 'missing' } : { kind: 'error', message: e instanceof ApiError ? e.message : 'Something went wrong. Try again in a moment.' };
    }
  }

  // A recovery link carries the edit key in the fragment. Take it out of the URL at once and synchronously,
  // so nothing that reads the hash afterwards (the selection, a reload, a copied URL) sees it.
  function takeKey(): string | null {
    const editToken = isShareId(shareId) ? keyFromHash(location.hash) : null;
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, fragment only
    if (editToken) replaceState(location.pathname + location.search, {});
    return editToken;
  }

  async function keepKey(editToken: string | null) {
    try {
      // Opening a recovery link again must not wipe the version and response count this device already knows.
      if (editToken && (await loadShareKeyFor(shareId))?.editToken !== editToken) await saveShareKey({ shareId, editToken, version: 0 }, false);
      if (editToken) keySaved = true;
    } catch {
      // The key could not be stored. The owner can open the link again.
    }
    owner = isShareId(shareId) ? await loadShareKeyFor(shareId) : null;
    local = owner ? (await loadShareKey().catch(() => null))?.shareId === shareId : false;
  }

  afterNavigate(() => {
    const editToken = takeKey();
    if (editToken) void keepKey(editToken);
  });

  async function takeDown() {
    if (!owner) return;
    busy = true;
    ownerError = '';
    try {
      await createApi(API_URL).remove(shareId, owner.editToken);
      await deleteShareKey(shareId).catch(() => undefined);
      owner = null;
      view = { kind: 'missing' };
    } catch (e) {
      ownerError = e instanceof ApiError ? e.message : 'Something went wrong. Try again in a moment.';
    } finally {
      busy = false;
      confirming = false;
    }
  }

  onMount(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    prefersDark = dark.matches;
    const follow = (e: MediaQueryListEvent) => (prefersDark = e.matches);
    dark.addEventListener('change', follow);
    ready = true;
    hydrated = true;
    void keepKey(takeKey()); // before load() reads the hash, so the fragment holds only the selection
    void load();
    return () => dark.removeEventListener('change', follow);
  });

  const city = $derived(view.kind === 'ready' ? view.city : null);
  const dataset = $derived(view.kind === 'ready' ? view.snapshot.dataset : null);
  const aggregates = $derived(view.kind === 'ready' ? view.snapshot.aggregates : null);
  const detail = $derived(city && dataset && aggregates ? detailOf(selection, city, dataset, aggregates) : null);
  const tip = $derived(city && dataset && aggregates && hover ? optionInfo(hover.box.questionId, hover.box.optionId, dataset, aggregates) : null);
  const units = $derived(city ? city.buildings.reduce((n, b) => n + b.units.length, 0) : 0);

  $effect(() => {
    if (!city) return;
    const hash = toHash(selection, city);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, fragment only
    if (ready && location.hash !== hash && !keyFromHash(location.hash)) replaceState(location.pathname + location.search + hash, {});
  });

  const actions: PaletteItem[] = [{ id: 'x:table', kind: 'action', label: 'Table view' }];
  const paletteItems = $derived(city && dataset && aggregates ? [...actions, ...buildItems(city, dataset, aggregates)] : actions);

  function runPalette(item: PaletteItem) {
    if (item.sel) {
      selection = item.sel;
      tables = false;
    } else if (item.id === 'x:table') tables = true;
  }

  function onkeydown(e: KeyboardEvent) {
    if (!city || palette) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      palette = true;
      return;
    }
    if (tables) {
      if (e.key === 'Escape') tables = false;
      return;
    }
    if (e.key === 'Escape') selection = parentOf(selection);
    else if (e.key === 'ArrowRight') selection = step(selection, city, 1);
    else if (e.key === 'ArrowLeft') selection = step(selection, city, -1);
  }

  const button = 'pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 shadow backdrop-blur hover:bg-white dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
</script>

<svelte:head>
  <title>{dataset ? `${dataset.title} - Form City` : 'Form City'}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<svelte:window {onkeydown} onhashchange={() => city && (selection = fromHash(location.hash, city))} />

<main tabindex="-1" class="relative outline-none h-screen w-screen overflow-hidden bg-gradient-to-b from-sky-100 to-slate-50 dark:from-slate-950 dark:to-slate-800 text-slate-800 dark:text-slate-100" data-hydrated={hydrated}>
  {#if view.kind === 'ready' && city && dataset && aggregates}
    <div class="pointer-events-none absolute inset-0" style:background={`linear-gradient(${atmo.skyTop}, ${atmo.skyBottom})`} data-testid="sky"></div>
    <svelte:boundary>
      <Canvas>
        <City {city} {atmo} {selection} onselect={(s) => (selection = s)} onhover={(h) => (hover = h)} />
        <Stats bind:calls={drawCalls} bind:frames />
      </Canvas>
      {#snippet failed()}
        <p class="absolute inset-x-0 top-1/3 mx-auto w-fit max-w-md rounded-xl bg-white/90 p-4 text-center text-sm text-slate-800" role="status" data-testid="no-3d">The 3D view does not work on this device. Use Table view to read all results.</p>
      {/snippet}
    </svelte:boundary>

    <div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-4">
      <div class="flex flex-wrap items-start gap-2">
        <Breadcrumbs crumbs={crumbs(selection, city, dataset)} onselect={(s) => (selection = s)} />
        <button type="button" aria-pressed={tables} class={button} data-testid="table-toggle" onclick={() => (tables = true)}>Table view</button>
        <a href={route('/')} class={button} data-testid="made-with">Made with Form City</a>
      </div>
      <div class="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-end">
        <p class="pointer-events-auto w-fit rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow backdrop-blur" data-testid="legend">{city.legend.text}</p>
        {#if owner}
          <section aria-label="Owner controls" class="pointer-events-auto w-fit max-w-sm space-y-2 rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow backdrop-blur" data-testid="owner-controls">
            <p class="font-semibold">You own this city.</p>
            {#if local}
              <p data-testid="owner-update"><a href={route('/app')} class="font-medium text-sky-800 dark:text-sky-300 underline">Open this city in Form City to publish an update</a></p>
            {:else}
              <p data-testid="owner-update">To publish an update, open the project you made this city from, on the device where you made it. This device does not hold that project.</p>
            {/if}
            {#if ownerError}<p role="alert" class="text-red-700 dark:text-red-300" data-testid="owner-error">{ownerError}</p>{/if}
            {#if confirming}
              <p>Take this city down? The link will stop working for everyone.</p>
              <div class="flex gap-2">
                <button type="button" class="rounded bg-red-700 px-3 py-1.5 text-white disabled:opacity-40" disabled={busy} data-testid="owner-confirm-takedown" onclick={takeDown}>{busy ? 'Taking down…' : 'Yes, take it down'}</button>
                <button type="button" class="rounded px-3 py-1.5 ring-1 ring-slate-300 dark:ring-slate-600" onclick={() => (confirming = false)}>Keep it</button>
              </div>
            {:else}
              <button type="button" class="rounded px-3 py-1.5 ring-1 ring-red-700 text-red-800 dark:text-red-300" data-testid="owner-takedown" onclick={() => (confirming = true)}>Take down</button>
            {/if}
          </section>
        {/if}
        {#if keySaved}
          <p role="status" class="pointer-events-auto w-fit rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow backdrop-blur" data-testid="key-saved">Edit key saved on this device</p>
        {/if}
      </div>
    </div>
    <div class="pointer-events-none absolute inset-x-0 bottom-0 flex md:inset-y-4 md:left-auto md:right-4 md:items-start">
      {#if detail}<Sheet {detail} {city} onselect={(s) => (selection = s)} />{/if}
    </div>

    {#if hover && tip}
      <div class="pointer-events-none fixed z-10 max-w-64 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow" style:left="{hover.x + 14}px" style:top="{hover.y + 14}px" data-testid="tooltip" dir="auto">
        <div class="font-semibold">{tip.question}</div>
        <div>{tip.label}: {tip.count} ({Math.round(tip.share * 1000) / 10}%)</div>
      </div>
    {/if}

    {#if palette}<Palette items={paletteItems} onrun={runPalette} onclose={() => (palette = false)} />{/if}

    {#if tables}
      <TableView {city} {dataset} {aggregates} onselect={(s) => { selection = s; tables = false; }} onclose={() => (tables = false)} />
    {/if}

    <p class="sr-only" data-testid="city-summary" dir="auto" data-draw-calls={drawCalls} data-frames={frames}>
      {dataset.title}: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
    </p>
  {:else if view.kind === 'loading'}
    <p class="p-8" role="status" data-testid="loading">Loading the city…</p>
  {:else if view.kind === 'missing'}
    <section class="mx-auto max-w-md p-8" data-testid="not-found">
      <h1 class="text-xl font-semibold">City not found</h1>
      <p class="mt-2">This link is wrong, or the owner took the city down.</p>
      <a href={route('/')} class="mt-4 inline-block rounded-xl bg-sky-800 px-3 py-2 text-sm font-medium text-white">Make your own city with Form City</a>
    </section>
  {:else if view.kind === 'error'}
    <section class="mx-auto max-w-md p-8" role="alert" data-testid="load-error">
      <h1 class="text-xl font-semibold">Could not open this city</h1>
      <p class="mt-2" data-testid="load-error-message">{view.message}</p>
      <button type="button" class="mt-4 rounded-xl bg-sky-800 px-3 py-2 text-sm font-medium text-white" data-testid="retry" onclick={load}>Try again</button>
    </section>
  {/if}
</main>
