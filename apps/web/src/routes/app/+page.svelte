<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { onMount, untrack } from 'svelte';
  import { replaceState } from '$app/navigation';
  import City, { type Hover } from '../../lib/city/City.svelte';
  import Stats from '../../lib/city/Stats.svelte';
  import Palette from '../../lib/palette/Palette.svelte';
  import { buildItems, type PaletteItem } from '../../lib/palette/palette';
  import Breadcrumbs from '../../lib/explorer/Breadcrumbs.svelte';
  import Sheet from '../../lib/explorer/Sheet.svelte';
  import TableView from '../../lib/explorer/TableView.svelte';
  import { crumbs, detailOf, fromHash, optionInfo, parentOf, step, toHash, type Selection } from '../../lib/explorer/explorer';
  import { buildTimeline } from '@form-city/core';
  import { sampleProject } from '../../lib/sample';
  import Timeline from '../../lib/timeline/Timeline.svelte';
  import { createCityReplay, totalFloors } from '../../lib/timeline/replay';
  import { STORAGE_KEY, atmosphere, nextMode, readMode, resolve, stepPhase, type Mode } from '../../lib/theme/theme';
  import { clearCurrentShare, loadProject, loadShareKey, saveProject } from '../../lib/storage/idb';
  import type { ShareKey } from '../../lib/storage/share';
  import { bucketRows, telemetry } from '../../lib/telemetry';
  import Publish from '../../lib/share/Publish.svelte';
  import { savedOf, toFile } from '../../lib/storage/saved';
  import { createPipeline } from '../../lib/wizard/pipeline';
  import Wizard from '../../lib/wizard/Wizard.svelte';
  import type { Project } from '../../lib/wizard/wizard';

  let project = $state<Project>(sampleProject());
  // Timeline replay: null shows every response. A number shows the first responses in time order.
  const timeline = $derived(buildTimeline(project.dataset, project.table));
  let replayStep = $state<number | null>(null);
  // The replayer is built on the first step and kept while the project stays the same: it adds only new responses.
  let replayer: { for: Project; at: ReturnType<typeof createCityReplay>['at'] } | null = null;
  const replay = $derived.by(() => {
    if (!timeline || timeline.times.length === 0 || replayStep === null) return null;
    if (replayer?.for !== project) replayer = { for: project, at: createCityReplay(project, timeline).at };
    return replayer.at(replayStep);
  });
  const city = $derived(replay?.city ?? project.city);
  const dataset = $derived(project.dataset);
  const aggregates = $derived(replay?.aggregates ?? project.aggregates);
  const units = $derived(city.buildings.reduce((n, b) => n + b.units.length, 0));
  let importing = $state(false);
  let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  let tables = $state(false);
  let publishing = $state(false);
  let palette = $state(false);
  let share = $state<ShareKey | null>(null); // the edit key of the saved project, when it is published

  let selection = $state<Selection>({});
  let hover = $state<Hover | null>(null);
  let drawCalls = $state(0);

  // Day and night: one setting for the page theme and the sky (PLAN 7.3).
  let mode = $state<Mode>('system');
  let prefersDark = $state(false);
  let phase = $state(0); // 0 day, 1 night; moves between them as dusk
  const resolved = $derived(resolve(mode, prefersDark));
  const atmo = $derived(atmosphere(phase));
  const stars = 'radial-gradient(1.5px 1.5px at 12% 18%,#fff,transparent),radial-gradient(1px 1px at 27% 9%,#fff,transparent),radial-gradient(1.5px 1.5px at 41% 24%,#fff,transparent),radial-gradient(1px 1px at 58% 12%,#fff,transparent),radial-gradient(1.5px 1.5px at 73% 21%,#fff,transparent),radial-gradient(1px 1px at 86% 8%,#fff,transparent),radial-gradient(1px 1px at 93% 30%,#fff,transparent),radial-gradient(1px 1px at 6% 36%,#fff,transparent),radial-gradient(1.5px 1.5px at 66% 36%,#fff,transparent),radial-gradient(1px 1px at 34% 38%,#fff,transparent)';

  $effect(() => {
    document.documentElement.dataset.theme = resolved;
  });

  // Dusk: move the phase toward day or night. The loop runs only while moving, and jumps with reduced motion.
  $effect(() => {
    const target = resolved === 'night' ? 1 : 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      phase = stepPhase(untrack(() => phase), target, (now - last) / 1000, reduce);
      last = now;
      if (phase !== target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  function cycleMode() {
    mode = nextMode(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Storage can be blocked. The choice then lasts for this visit only.
    }
  }
  let frames = $state(0);
  let ready = false;
  let hydrated = $state(false); // tests wait for this: a click before it has no handler yet

  const detail = $derived(detailOf(selection, city, dataset, aggregates));
  const tip = $derived(hover && optionInfo(hover.box.questionId, hover.box.optionId, dataset, aggregates));

  onMount(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    prefersDark = dark.matches;
    const follow = (e: MediaQueryListEvent) => (prefersDark = e.matches);
    dark.addEventListener('change', follow);
    try {
      mode = readMode(localStorage.getItem(STORAGE_KEY));
    } catch {
      mode = 'system';
    }
    phase = resolve(mode, prefersDark) === 'night' ? 1 : 0; // start in the right light, no dusk on load
    selection = fromHash(location.hash, city);
    ready = true;
    hydrated = true;
    restore();
    return () => dark.removeEventListener('change', follow);
  });

  // The last project survives a reload. It is analyzed again from the stored table, in the worker.
  async function restore() {
    const saved = await loadProject();
    if (!saved) return;
    share = await loadShareKey();
    const pipeline = createPipeline();
    try {
      project = await pipeline.analyze(saved.table, { ...saved });
      replayStep = null;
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
    telemetry.track('city_built', { rows_bucket: bucketRows(p.dataset.responseCount), questions: p.dataset.questions.length });
    project = p;
    replayStep = null;
    selection = {};
    hover = null;
    importing = false;
    share = null; // a new project is a new city
    clearCurrentShare().catch(() => undefined);
    saveState = 'saving';
    saveProject(savedOf(p)) // kept on this device only
      .then(() => (saveState = 'saved'))
      .catch(() => (saveState = 'failed'));
  }

  const actions: PaletteItem[] = [
    { id: 'x:import', kind: 'action', label: 'Import data' },
    { id: 'x:save', kind: 'action', label: 'Save file' },
    { id: 'x:publish', kind: 'action', label: 'Publish' },
    { id: 'x:table', kind: 'action', label: 'Table view' },
    { id: 'x:theme', kind: 'action', label: 'Change theme' }
  ];
  const paletteItems = $derived([...actions, ...buildItems(city, dataset, aggregates)]);

  function runPalette(item: PaletteItem) {
    if (item.sel) {
      selection = item.sel; // the camera follows the selection, and the URL fragment is updated by the effect above
      tables = false;
    } else if (item.id === 'x:import') importing = true;
    else if (item.id === 'x:save') download();
    else if (item.id === 'x:publish') publishing = true;
    else if (item.id === 'x:table') tables = true;
    else if (item.id === 'x:theme') cycleMode();
  }

  function onkeydown(e: KeyboardEvent) {
    if (importing || publishing || palette) return; // a dialog owns the keys
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      palette = true;
      return;
    }
    // The timeline slider owns the arrow keys. Escape still climbs.
    if (e.target instanceof HTMLInputElement && e.target.type === 'range' && e.key.startsWith('Arrow')) return;
    if (tables) {
      if (e.key === 'Escape') tables = false;
      return;
    }
    if (e.key === 'Escape') selection = parentOf(selection);
    else if (e.key === 'ArrowRight') selection = step(selection, city, 1);
    else if (e.key === 'ArrowLeft') selection = step(selection, city, -1);
  }
</script>

<svelte:head>
  <title>Form City app</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<svelte:window {onkeydown} onhashchange={() => (selection = fromHash(location.hash, city))} />

<main tabindex="-1" class="relative outline-none h-screen w-screen overflow-hidden bg-gradient-to-b from-sky-100 to-slate-50 dark:from-slate-950 dark:to-slate-800" data-hydrated={hydrated}>
  <!-- The sky: a gradient and stars, from the same phase that lights the scene. -->
  <div class="pointer-events-none absolute inset-0" style:background={hydrated ? `linear-gradient(${atmo.skyTop}, ${atmo.skyBottom})` : undefined} data-testid="sky"></div>
  <div class="pointer-events-none absolute inset-0" style:background-image={stars} style:opacity={atmo.stars} aria-hidden="true"></div>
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
      <button type="button" class="pointer-events-auto rounded-xl bg-sky-800 px-3 py-2 text-sm font-medium text-white shadow hover:bg-sky-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="import" onclick={() => (importing = true)}>Import data</button>
      <button type="button" class="pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 shadow backdrop-blur hover:bg-white dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="save-file" onclick={download}>Save file</button>
      <button type="button" class="pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 shadow backdrop-blur hover:bg-white dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="publish" onclick={() => (publishing = true)}>Publish</button>
      <button type="button" aria-pressed={tables} class="pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 shadow backdrop-blur hover:bg-white dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="table-toggle" onclick={() => (tables = true)}>Table view</button>
      <button type="button" aria-label={`Theme: ${mode}. Change`} class="pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 shadow backdrop-blur hover:bg-white dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" data-testid="theme-toggle" data-mode={mode} data-resolved={resolved} onclick={cycleMode}>Theme: {mode}</button>
    </div>
    <div class="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-end">
      <p class="pointer-events-auto w-fit rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow backdrop-blur" data-testid="legend">{city.legend.text}</p>
      {#if timeline && (timeline.times.length > 0 || timeline.unparsed > 0)}
        {#key timeline}
          <Timeline {timeline} step={replayStep ?? timeline.times.length} onstep={(n) => (replayStep = n >= timeline.times.length && timeline.unparsed === 0 ? null : n)} />
        {/key}
      {/if}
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

  {#if publishing}<Publish {project} theme={mode} {share} onshare={(k) => (share = k)} onclose={() => (publishing = false)} />{/if}

  {#if palette}<Palette items={paletteItems} onrun={runPalette} onclose={() => (palette = false)} />{/if}

  {#if importing}<Wizard onclose={() => (importing = false)} onbuilt={built} />{/if}

  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary" dir="auto" data-draw-calls={drawCalls} data-frames={frames} data-floors={totalFloors(city)}>
    {dataset.title}: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
  </p>
</main>
