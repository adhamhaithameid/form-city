<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { onMount } from 'svelte';
  import { replaceState } from '$app/navigation';
  import City, { type Hover } from '../lib/city/City.svelte';
  import Stats from '../lib/city/Stats.svelte';
  import Breadcrumbs from '../lib/explorer/Breadcrumbs.svelte';
  import Sheet from '../lib/explorer/Sheet.svelte';
  import TableView from '../lib/explorer/TableView.svelte';
  import { crumbs, detailOf, fromHash, optionInfo, parentOf, step, toHash, type Selection } from '../lib/explorer/explorer';
  import { sampleProject } from '../lib/sample';
  import { loadProject, saveProject } from '../lib/storage/idb';
  import { savedOf, toFile } from '../lib/storage/saved';
  import { createPipeline } from '../lib/wizard/pipeline';
  import Wizard from '../lib/wizard/Wizard.svelte';
  import type { Project } from '../lib/wizard/wizard';

  let project = $state<Project>(sampleProject());
  const city = $derived(project.city);
  const dataset = $derived(project.dataset);
  const aggregates = $derived(project.aggregates);
  const units = $derived(city.buildings.reduce((n, b) => n + b.units.length, 0));
  let importing = $state(false);
  let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  let tables = $state(false);

  let selection = $state<Selection>({});
  let hover = $state<Hover | null>(null);
  let drawCalls = $state(0);
  let frames = $state(0);
  let ready = false;
  let hydrated = $state(false); // tests wait for this: a click before it has no handler yet

  const detail = $derived(detailOf(selection, city, dataset, aggregates));
  const tip = $derived(hover && optionInfo(hover.box.questionId, hover.box.optionId, dataset, aggregates));

  onMount(() => {
    selection = fromHash(location.hash, city);
    ready = true;
    hydrated = true;
    restore();
  });

  // The last project survives a reload. It is analyzed again from the stored table, in the worker.
  async function restore() {
    const saved = await loadProject();
    if (!saved) return;
    const pipeline = createPipeline();
    try {
      project = await pipeline.analyze(saved.table, { ...saved });
      selection = fromHash(location.hash, project.city);
    } catch {
      // A damaged or unreadable project is ignored. The sample stays.
    } finally {
      pipeline.terminate();
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([toFile(savedOf(project))], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${project.name.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-')}.formcity` });
    a.click();
    URL.revokeObjectURL(url);
  }

  // Each level has its own URL fragment, so a link can point at one building.
  $effect(() => {
    const hash = toHash(selection, city);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, fragment only
    if (ready && location.hash !== hash) replaceState(location.pathname + location.search + hash, {});
  });

  function built(p: Project) {
    project = p;
    selection = {};
    hover = null;
    importing = false;
    saveState = 'saving';
    saveProject(savedOf(p)) // kept on this device only
      .then(() => (saveState = 'saved'))
      .catch(() => (saveState = 'failed'));
  }

  function onkeydown(e: KeyboardEvent) {
    if (importing) return; // the wizard dialog owns the keys
    if (tables) {
      if (e.key === 'Escape') tables = false;
      return;
    }
    if (e.key === 'Escape') selection = parentOf(selection);
    else if (e.key === 'ArrowRight') selection = step(selection, city, 1);
    else if (e.key === 'ArrowLeft') selection = step(selection, city, -1);
  }
</script>

<svelte:window {onkeydown} onhashchange={() => (selection = fromHash(location.hash, city))} />

<main class="relative h-screen w-screen overflow-hidden" data-hydrated={hydrated}>
  <Canvas>
    <City {city} {selection} onselect={(s) => (selection = s)} onhover={(h) => (hover = h)} />
    <Stats bind:calls={drawCalls} bind:frames />
  </Canvas>

  <div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-4">
    <div class="flex flex-wrap items-start gap-2">
      <Breadcrumbs crumbs={crumbs(selection, city, dataset)} onselect={(s) => (selection = s)} />
      <button type="button" class="pointer-events-auto rounded-xl bg-sky-800 px-3 py-2 text-sm font-medium text-white shadow hover:bg-sky-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="import" onclick={() => (importing = true)}>Import data</button>
      <button type="button" class="pointer-events-auto rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-slate-800 shadow backdrop-blur hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="save-file" onclick={download}>Save file</button>
      <button type="button" aria-pressed={tables} class="pointer-events-auto rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-slate-800 shadow backdrop-blur hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="table-toggle" onclick={() => (tables = true)}>Table view</button>
    </div>
    <div class="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-end">
      <p class="pointer-events-auto w-fit rounded-xl bg-white/90 px-3 py-2 text-xs text-slate-700 shadow backdrop-blur" data-testid="legend">{city.legend.text}</p>
      {#if saveState !== 'idle'}
        <p role="status" class="pointer-events-auto w-fit rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow backdrop-blur" data-testid="save-status" data-state={saveState}>
          {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved on this device' : 'Could not save on this device'}
        </p>
      {/if}
    </div>
  </div>
  <div class="pointer-events-none absolute inset-x-0 bottom-0 flex md:inset-y-4 md:left-auto md:right-4 md:items-start">
    <Sheet {detail} {city} onselect={(s) => (selection = s)} />
  </div>

  {#if hover && tip}
    <div class="pointer-events-none fixed z-10 max-w-64 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow" style:left="{hover.x + 14}px" style:top="{hover.y + 14}px" data-testid="tooltip" dir="auto">
      <div class="font-semibold">{tip.question}</div>
      <div>{tip.label}: {tip.count} ({Math.round(tip.share * 1000) / 10}%)</div>
    </div>
  {/if}

  {#if tables}
    <TableView {city} {dataset} {aggregates} onselect={(s) => { selection = s; tables = false; }} onclose={() => (tables = false)} />
  {/if}

  {#if importing}<Wizard onclose={() => (importing = false)} onbuilt={built} />{/if}

  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary" data-draw-calls={drawCalls} data-frames={frames}>
    {dataset.title}: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
  </p>
</main>
