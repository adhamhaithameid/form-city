<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { onMount, untrack } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { resolve as route } from '$app/paths';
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
  import { loadProject, saveProject } from '../../lib/storage/idb';
  import { bucketRows, telemetry } from '../../lib/telemetry';
  import ShareDialog from '../../lib/sharing/ShareDialog.svelte';
  import { savedOf, toFile } from '../../lib/storage/saved';
  import { createPipeline } from '../../lib/wizard/pipeline';
  import Wizard from '../../lib/wizard/Wizard.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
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
  let sharing = $state(false);
  let openMode = $state<'file' | 'saved'>('file'); // the first choice in the wizard
  let dropped = $state<File | null>(null); // a file dropped on the page, read by the wizard
  let dragging = $state(false);
  let palette = $state(false);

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
    dropped = null;
    saveState = 'saving';
    saveProject(savedOf(p)) // kept on this device only
      .then(() => (saveState = 'saved'))
      .catch(() => (saveState = 'failed'));
  }

  const actions: PaletteItem[] = [
    { id: 'x:import', kind: 'action', label: 'Import data' },
    { id: 'x:save', kind: 'action', label: 'Save file' },
    { id: 'x:open', kind: 'action', label: 'Open file' },
    { id: 'x:share', kind: 'action', label: 'Share' },
    { id: 'x:table', kind: 'action', label: 'Table view' },
    { id: 'x:theme', kind: 'action', label: 'Change theme' }
  ];
  const paletteItems = $derived([...actions, ...buildItems(city, dataset, aggregates)]);

  function runPalette(item: PaletteItem) {
    if (item.sel) {
      selection = item.sel; // the camera follows the selection, and the URL fragment is updated by the effect above
      tables = false;
    } else if (item.id === 'x:import') openWizard('file');
    else if (item.id === 'x:save') download();
    else if (item.id === 'x:open') openFile();
    else if (item.id === 'x:share') sharing = true;
    else if (item.id === 'x:table') tables = true;
    else if (item.id === 'x:theme') cycleMode();
  }

  function openWizard(mode: 'file' | 'saved') {
    openMode = mode;
    dropped = null;
    importing = true;
  }
  const openFile = () => openWizard('saved');

  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
  function ondragover(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault(); // allow the drop
    dragging = !importing && !sharing && !palette;
  }
  function ondrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault(); // never let the browser navigate to the file
    dragging = false;
    const file = e.dataTransfer?.files[0];
    if (!file || importing || sharing || palette) return;
    dropped = file;
    openMode = 'file';
    importing = true;
  }

  function onkeydown(e: KeyboardEvent) {
    if (importing || sharing || palette) return; // a dialog owns the keys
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

<svelte:window {onkeydown} {ondragover} {ondrop} ondragleave={(e) => (e.relatedTarget === null ? (dragging = false) : undefined)} onhashchange={() => (selection = fromHash(location.hash, city))} />

<main tabindex="-1" class="relative outline-none h-dvh w-screen overflow-hidden bg-gradient-to-b from-sky-100 to-stone-50 text-[var(--fc-text)] dark:from-stone-950 dark:to-stone-800" data-hydrated={hydrated}>
  <!-- The sky: a gradient and stars, from the same phase that lights the scene. -->
  <div class="pointer-events-none absolute inset-0" style:background={hydrated ? `linear-gradient(${atmo.skyTop}, ${atmo.skyBottom})` : undefined} data-testid="sky"></div>
  <div class="pointer-events-none absolute inset-0" style:background-image={stars} style:opacity={atmo.stars} aria-hidden="true"></div>
  <svelte:boundary>
    <Canvas>
      <City {city} {atmo} {selection} onselect={(s) => (selection = s)} onhover={(h) => (hover = h)} />
      <Stats bind:calls={drawCalls} bind:frames />
    </Canvas>
    {#snippet failed()}
      <p class="fc-panel absolute inset-x-4 top-1/3 mx-auto flex w-fit max-w-md items-start gap-2 p-4" role="status" data-testid="no-3d"><span class="mt-0.5 shrink-0"><Icon name="info" /></span>The 3D view does not work on this device. Use Table view to read all results.</p>
    {/snippet}
  </svelte:boundary>

  <!-- Chrome over the scene. On narrow screens the status row and the sheet stack at the bottom, so nothing hides behind the sheet. -->
  <div class="pointer-events-none absolute inset-0 flex flex-col justify-between">
    <div class="flex flex-wrap items-start gap-2 p-4">
      <Breadcrumbs crumbs={crumbs(selection, city, dataset)} onselect={(s) => (selection = s)} />
      <button type="button" class="fc-btn fc-btn-primary pointer-events-auto shadow-md" data-testid="import" onclick={() => openWizard('file')}>Import data</button>
      <button type="button" class="fc-btn fc-btn-hud" data-testid="save-file" onclick={download}>Save file</button>
      <button type="button" class="fc-btn fc-btn-hud" data-testid="open-file" onclick={openFile}>Open file</button>
      <button type="button" class="fc-btn fc-btn-hud" data-testid="share-button" onclick={() => (sharing = true)}>Share</button>
      <button type="button" aria-pressed={tables} class="fc-btn fc-btn-hud" data-testid="table-toggle" onclick={() => (tables = true)}>Table view</button>
      <button type="button" aria-label={`Theme: ${mode}. Change`} class="fc-btn fc-btn-hud" data-testid="theme-toggle" data-mode={mode} data-resolved={resolved} onclick={cycleMode}>Theme: {mode}</button>
    </div>
    <div class="flex flex-col">
      <div class="flex flex-col items-stretch justify-between gap-2 px-4 pb-3 md:flex-row md:items-end md:gap-3 md:pb-4 md:pe-[22rem]">
        <p class="fc-panel pointer-events-auto w-fit text-pretty" data-testid="legend">{city.legend.text}</p>
        <a href={route('/changelog')} class="fc-panel pointer-events-auto w-fit whitespace-nowrap underline underline-offset-2" data-testid="whats-new">What’s new</a>
        {#if timeline && (timeline.times.length > 0 || timeline.unparsed > 0)}
          {#key timeline}
            <Timeline {timeline} step={replayStep ?? timeline.times.length} onstep={(n) => (replayStep = n >= timeline.times.length && timeline.unparsed === 0 ? null : n)} />
          {/key}
        {/if}
        {#if saveState !== 'idle'}
          <p role="status" class="fc-panel pointer-events-auto flex w-fit items-center gap-2" data-testid="save-status" data-state={saveState}>
            {#if saveState === 'saved'}<Icon name="check" />{:else if saveState === 'failed'}<Icon name="alert" />{/if}
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved on this device' : 'Could not save on this device'}
          </p>
        {/if}
      </div>
      <div class="pointer-events-none flex md:absolute md:inset-y-4 md:end-4 md:items-start">
        <Sheet {detail} {city} onselect={(s) => (selection = s)} />
      </div>
    </div>
  </div>

  {#if hover && tip}
    <div class="fc-tip pointer-events-none fixed z-10 max-w-64" style:left="{hover.x + 14}px" style:top="{hover.y + 14}px" data-testid="tooltip" dir="auto">
      <div class="font-semibold">{tip.question}</div>
      <div>{tip.label}: {tip.count} ({Math.round(tip.share * 1000) / 10}%)</div>
    </div>
  {/if}

  {#if tables}
    <TableView {city} {dataset} {aggregates} onselect={(s) => { selection = s; tables = false; }} onclose={() => (tables = false)} />
  {/if}

  {#if sharing}<ShareDialog ondownload={download} onclose={() => (sharing = false)} />{/if}

  {#if palette}<Palette items={paletteItems} onrun={runPalette} onclose={() => (palette = false)} />{/if}

  {#if importing}<Wizard initialFile={dropped} initialMode={openMode} onclose={() => (importing = false)} onbuilt={built} />{/if}

  {#if dragging}
    <div class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6" role="status" data-testid="drop-hint">
      <p class="fc-panel text-base font-semibold">Drop a .formcity, CSV, or XLSX file to open it</p>
    </div>
  {/if}

  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary" dir="auto" data-draw-calls={drawCalls} data-frames={frames} data-floors={totalFloors(city)}>
    {dataset.title}: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
  </p>
</main>
