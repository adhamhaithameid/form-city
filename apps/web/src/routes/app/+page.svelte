<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
  import { createRenderer, isWeak } from '../../lib/city/renderer';
  import { onMount, tick, untrack } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { resolve as route } from '$app/paths';
  import { SMALL_GROUP_K, buildTimeline, compareSurveys, type SavedThemes } from '@form-city/core';
  import { FAMILY_OF, generateCity, type ScaleMode } from '@form-city/city';
  import City, { type Hover, type Where } from '../../lib/city/City.svelte';
  import FlatMap from '../../lib/city/FlatMap.svelte';
  import Stats from '../../lib/city/Stats.svelte';
  import { hslToHex } from '../../lib/city/boxes';
  import type { Stick } from '../../lib/city/camera/input';
  import type { ModeId } from '../../lib/city/camera/types';
  import type { AnswerInfo } from '../../lib/city/dress';
  import Breadcrumbs from '../../lib/explorer/Breadcrumbs.svelte';
  import Sheet from '../../lib/explorer/Sheet.svelte';
  import TableView from '../../lib/explorer/TableView.svelte';
  import { colorsOf } from '../../lib/explorer/colors';
  import { crumbs, detailOf, fromHash, optionInfo, parentOf, selectBuilding, step, toHash, type Selection } from '../../lib/explorer/explorer';
  import ExploreHud from '../../lib/hud/ExploreHud.svelte';
  import Dock from '../../lib/hud/Dock.svelte';
  import Hints from '../../lib/hud/Hints.svelte';
  import Loader from '../../lib/hud/Loader.svelte';
  import { FILES, progress } from '../../lib/hud/progress';
  import Legend from '../../lib/hud/Legend.svelte';
  import Library from '../../lib/hud/Library.svelte';
  import Photo from '../../lib/hud/Photo.svelte';
  import Present from '../../lib/hud/Present.svelte';
  import SettingsDialog from '../../lib/hud/SettingsDialog.svelte';
  import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from '../../lib/hud/prefs';
  import { DONATE } from '../../lib/donate';
  import Report from '../../lib/report/Report.svelte';
  import { createPlayer } from '../../lib/sound/player';
  import Palette from '../../lib/palette/Palette.svelte';
  import { buildItems, type PaletteItem } from '../../lib/palette/palette';
  import { sampleProject } from '../../lib/sample';
  import { currentLanguage, direction, num, pct, readLanguage, setLanguage, t, tn, together } from '../../lib/i18n/i18n.svelte';
  import { legendLines, localAggregates, localCity } from '../../lib/i18n/labels';
  import ShareDialog from '../../lib/sharing/ShareDialog.svelte';
  import { deleteProject, loadProject, putCity, saveProject, type StoredCity } from '../../lib/storage/idb';
  import { savedOf, toShare, type SavedProject } from '../../lib/storage/saved';
  import { selectionOf, type SharedView } from '../../lib/storage/view';
  import { bucketRows, telemetry } from '../../lib/telemetry';
  import { STORAGE_KEY, atmosphere, readMode, resolve, stepPhase, type Mode } from '../../lib/theme/theme';
  import SortDialog from '../../lib/themes/SortDialog.svelte';
  import ThemesDialog from '../../lib/themes/ThemesDialog.svelte';
  import Timeline from '../../lib/timeline/Timeline.svelte';
  import { createCityReplay, totalFloors } from '../../lib/timeline/replay';
  import Icon from '../../lib/ui/Icon.svelte';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import Menu, { type MenuItem } from '../../lib/ui/Menu.svelte';
  import { createPipeline } from '../../lib/wizard/pipeline';
  import Compare from '../../lib/compare/Compare.svelte';
  import { olderOf, resultsFor, type Older } from '../../lib/compare/older';
  import { MOST, composeCard, topRows } from '../../lib/hud/card';
  import ProblemDialog from '../../lib/hud/ProblemDialog.svelte';
  import KeysDialog from '../../lib/hud/KeysDialog.svelte';
  import { remember as rememberFocus } from '../../lib/ui/focus';
  import { safeAnswers, safeCity } from '../../lib/hud/safe';
  import { canSend, fileName, give } from '../../lib/hud/give';
  import Wizard from '../../lib/wizard/Wizard.svelte';
  import type { Project } from '../../lib/wizard/wizard';

  // ── The data ──
  let project = $state.raw<Project>(sampleProject());
  let cityId = $state<string | null>(null); // the entry in "My cities". The sample has none.
  // Timeline replay: null shows every response. A number shows the first responses in time order.
  const timeline = $derived(buildTimeline(project.dataset, project.table));
  const hasTimeline = $derived(!!timeline && (timeline.times.length > 0 || timeline.unparsed > 0));
  let replayStep = $state<number | null>(null);
  let replaying = $state(false); // the bar is open
  let top = $state(48); // the height of the tools at the top. The panel of a question starts under them
  // The replayer is built on the first step and kept while the project stays the same: it adds only new responses.
  let replayer: { for: Project; at: ReturnType<typeof createCityReplay>['at'] } | null = null;
  const replay = $derived.by(() => {
    if (!timeline || timeline.times.length === 0 || replayStep === null) return null;
    if (replayer?.for !== project) replayer = { for: project, at: createCityReplay(project, timeline).at };
    return replayer.at(replayStep);
  });
  const city = $derived(localCity(replay?.city ?? project.city));
  const dataset = $derived(project.dataset);
  const aggregates = $derived(localAggregates(replay?.aggregates ?? project.aggregates, project.dataset));
  const units = $derived(city.buildings.reduce((n, b) => n + b.units.length, 0));
  const info = $derived(new Map<string, AnswerInfo>(aggregates.questions.flatMap((q) => [...q.options, ...(q.themes ?? [])].map((o) => [`${q.questionId}|${o.id}`, o] as const))));
  const infoOf = $derived.by(() => {
    const m = info;
    return (questionId: string, optionId: string) => m.get(`${questionId}|${optionId}`);
  });
  const titles = $derived(new Map(dataset.questions.map((q) => [q.id, q.title])));
  const titleOf = $derived.by(() => {
    const m = titles;
    return (id: string) => m.get(id) ?? id;
  });
  const allAnswers = $derived(project.aggregates.questions.reduce((n, q) => n + [...(q.options.length ? q.options : (q.themes ?? []))].reduce((m, o) => m + o.count, 0), 0));
  const answeredOf = (id: string) => ({ answered: aggregates.questions.find((q) => q.questionId === id)?.answered ?? 0, responses: aggregates.responseCount });

  // ── What is open. One thing at a time. ──
  type Panel = 'import' | 'share' | 'palette' | 'settings' | 'library' | 'present' | 'photo' | 'table' | 'themes' | 'sort' | 'report' | 'compare' | 'keys' | 'problem';
  let panel = $state<Panel | null>(null);
  const close = () => (panel = null);
  let dropped = $state<File | null>(null); // a file dropped on the page, read by the wizard
  let dragging = $state(false);
  let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle'); // the message, which leaves after some seconds
  let kept = $state(false); // the last change is on this device

  let selection = $state<Selection>({});
  let compareId = $state('');
  let hover = $state<Hover | null>(null);
  let pointed = $state<string | null>(null); // the answer that the pointer is on in the sheet
  const highlight = $derived(pointed && selection.questionId ? { questionId: selection.questionId, optionId: pointed } : hover ? { questionId: hover.questionId, optionId: hover.optionId } : null);

  // ── The camera ──
  let mode = $state<ModeId>('orbit');
  let view = $state<'city' | 'top'>('city');
  let inside = $state<string | null>(null);
  let level = $state(0); // the floor in the building: 0 is the lobby
  const floors = $derived.by(() => {
    const id = inside;
    if (!id) return [];
    const own = colorsOf(project.city, id, infoOf);
    return (project.city.buildings.find((b) => b.questionId === id)?.units ?? []).flatMap((u) => { const i = infoOf(id, u.optionId); return i ? [{ id: u.optionId, label: i.label, share: pct(i.share), color: own.get(u.optionId) ?? '#999999' }] : []; });
  });
  const toFloor = (n: number) => { level = Math.max(0, Math.min(floors.length, n)); sound.click(); };
  let place = $state<Where | null>(null);
  let stick = $state<Stick | null>(null); // the thumb on a touch screen, in the explore modes
  let scene = $state<ReturnType<typeof City>>();
  let broken = $state(false); // this browser has no 3D

  let lost = $state(false);
  let opening = $state(0);
  let perPerson = $state(0);
  let drawCalls = $state(0);
  let frames = $state(0);

  let prefs = $state.raw<Prefs>(DEFAULT_PREFS);
  const no3d = $derived(broken || prefs.flat); // the flat map takes its place
  let hints = $state({ turned: false, entered: false, searched: false });
  const sound = createPlayer();
  const toggleSound = () => setPrefs({ ...prefs, sound: !prefs.sound });

  // Day and night: one setting for the page theme and the sky (PLAN 7.3).
  let theme = $state<Mode>('system');
  let prefersDark = $state(false);
  let phase = $state(0); // 0 day, 1 night; moves between them as dusk
  const resolved = $derived(resolve(theme, prefersDark));
  const atmo = $derived(atmosphere(phase));
  $effect(() => {
    document.documentElement.dataset.theme = resolved;
  });
  // The page follows the language of the app. The other pages are in English, so leaving puts it back.
  $effect(() => {
    Object.assign(document.documentElement, { lang: currentLanguage(), dir: direction() });
    return () => Object.assign(document.documentElement, { lang: 'en', dir: 'ltr' });
  });
  // Dusk: move the phase toward day or night. The loop runs only while moving, and jumps with reduced motion or on a very slow computer.
  $effect(() => {
    const target = resolved === 'night' ? 1 : 0;
    // With no graphics card, each step of the dusk takes seconds. The sky jumps there too.
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || isWeak();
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
  function setTheme(m: Mode) {
    theme = m;
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      // Storage can be blocked. The choice then lasts for this visit only.
    }
  }
  const switchTheme = () => setTheme(resolved === 'day' ? 'night' : 'day');

  let ready = false;
  let restored = $state(false); // the last city of this device is read, so the 3D view is built once
  let shown = $state(false); // the first whole picture is there
  let hydrated = $state(false); // tests wait for this: a click before it has no handler yet

  // ── An older survey to compare with. The replay shows a part of the answers, so nothing is compared then. ──
  let older = $state.raw<Older | null>(null);
  const changes = $derived(older ? compareSurveys(resultsFor(project), older) : null);
  const changeOf = $derived(new Map((replayStep === null ? (changes?.questions ?? []) : []).map((q) => [q.questionId, q])));
  const lines = $derived(!!changes && !no3d && replayStep === null && city.legend.mode === 'share'); // with counts, two surveys of another size have no common height
  const before = $derived.by(() => {
    if (!lines) return null;
    const shares = new Map([...changeOf.values()].flatMap((q) => q.answers.map((a) => [`${q.questionId}|${a.id}`, a.before] as const)));
    return (questionId: string, optionId: string) => shares.get(`${questionId}|${optionId}`);
  });
  async function compareWith(c: StoredCity) {
    const pipeline = createPipeline();
    try {
      older = olderOf(await pipeline.analyze(c.saved.table, { ...c.saved }));
    } catch {
      older = null; // a damaged city is not compared
    } finally {
      pipeline.terminate();
    }
  }

  const detail = $derived(detailOf(selection, city, dataset, aggregates, project.themes));
  const compared = $derived.by(() => {
    if (!compareId || compareId === selection.questionId) return null;
    const d = detailOf(selectBuilding(compareId, city), city, dataset, aggregates, project.themes);
    return d.level === 'question' ? d : null;
  });
  const colors = $derived(selection.questionId ? colorsOf(project.city, selection.questionId, infoOf) : new Map<string, string>());
  const tip = $derived(hover && optionInfo(hover.questionId, hover.optionId, dataset, aggregates));
  const legend = $derived([...legendLines(city.legend), ...(resolved === 'night' ? [t('Lit windows show the same share.')] : [])].join('. '));

  onMount(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    prefersDark = dark.matches;
    const follow = (e: MediaQueryListEvent) => (prefersDark = e.matches);
    dark.addEventListener('change', follow);
    try {
      theme = readMode(localStorage.getItem(STORAGE_KEY));
    } catch {
      theme = 'system';
    }
    prefs = loadPrefs(innerWidth < 768);
    phase = resolve(theme, prefersDark) === 'night' ? 1 : 0; // start in the right light, no dusk on load
    selection = fromHash(location.hash, city);
    ready = true;
    void setLanguage(readLanguage()).then(() => (hydrated = true));
    progress(FILES + 5);
    void restore().finally(() => { restored = true; progress(FILES + 15); });
    return () => {
      dark.removeEventListener('change', follow);
      sound.close();
    };
  });
  $effect(() => {
    try {
      sound.set(prefs.sound, prefs.volume, prefs.quiet);
    } catch {
      // This browser cannot play it. A city with no sound is better than no city.
    }
  });
  function setPrefs(p: Prefs) {
    prefs = p;
    savePrefs(p);
  }

  // ── Saved cities ──
  const ID_KEY = 'formcity.cityId';
  const remember = (id: string | null) => {
    cityId = id;
    try {
      if (id) localStorage.setItem(ID_KEY, id);
    } catch { /* the list still has it */ }
  };
  async function analyzeSaved(saved: SavedProject): Promise<boolean> {
    const pipeline = createPipeline();
    try {
      project = await pipeline.analyze(saved.table, { ...saved });
      replayStep = null;
      replaying = false;
      return true;
    } catch {
      return false; // a damaged project is ignored
    } finally {
      pipeline.terminate();
    }
  }
  // The last project survives a reload. It is analyzed again from the stored table, in the worker.
  async function restore() {
    const saved = await loadProject();
    if (!saved || !(await analyzeSaved(saved))) return;
    selection = fromHash(location.hash, project.city);
    let id: string | null = null;
    try {
      id = localStorage.getItem(ID_KEY);
    } catch { /* no id: make one */ }
    remember(id ?? crypto.randomUUID());
    if (!id) void putCity({ id: cityId!, savedAt: Date.now(), saved }).catch(() => {}); // saved before the list existed
  }
  function save(p: Project) {
    saveState = 'saving';
    kept = false;
    const saved = savedOf(p);
    const id = cityId ?? crypto.randomUUID();
    remember(id);
    Promise.all([saveProject(saved), putCity({ id, savedAt: Date.now(), saved })]) // kept on this device only
      .then(() => {
        saveState = 'saved';
        kept = true;
        setTimeout(() => saveState === 'saved' && (saveState = 'idle'), 4000);
      })
      .catch(() => (saveState = 'failed'));
  }
  /** Deleting the open city also deletes the copy that opens on the next visit. It stays on the screen until the page closes. */
  function forget(id: string) {
    if (id !== cityId) return;
    cityId = null;
    void deleteProject().catch(() => {});
    try {
      localStorage.removeItem(ID_KEY);
    } catch { /* nothing was kept */ }
  }
  function keepAgain(c: StoredCity) {
    if (cityId === null && project.name === c.saved.name) {
      remember(c.id);
      void saveProject(c.saved).catch(() => {});
    }
  }
  async function openCity(c: StoredCity) {
    close();
    if (!(await analyzeSaved(c.saved))) return;
    older = null;
    show({});
    leave();
    remember(c.id);
    void saveProject(c.saved).catch(() => {});
    opening++;
  }
  function built(p: Project, seen?: SharedView) {
    telemetry.track('city_built', { rows_bucket: bucketRows(p.dataset.responseCount), questions: p.dataset.questions.length });
    project = p;
    older = null;
    replayStep = null;
    replaying = false;
    leave();
    show(selectionOf(seen, p.city));
    if (seen?.top) view = 'top';
    if (seen?.night !== undefined) theme = seen.night ? 'night' : 'day'; // for this visit: the choice of the person stays in the storage
    close();
    dropped = null;
    cityId = null; // a new import is a new city: it never replaces a saved one
    save(p);
    opening++;
    if (seen?.look) void tick().then(() => scene?.lookAgain(seen.look!)); // after the flight to the normal place has a goal
  }
  /** Change how the same data becomes a city. */
  function rebuild(change: { seed?: number; scaleMode?: ScaleMode }) {
    const next = { ...project, ...change };
    replayStep = null;
    project = { ...next, city: generateCity(next.aggregates, next.dataset, { seed: next.seed, scaleMode: next.scaleMode, tiers: next.tiers }) };
    if (cityId) save(project);
  }
  /** New themes for one column, or none: count everything again from the same table. */
  async function setThemes(column: number, set: SavedThemes | null) {
    const rest = Object.fromEntries(Object.entries(project.themes ?? {}).filter(([c]) => Number(c) !== column));
    const pipeline = createPipeline();
    try {
      project = await pipeline.analyze(project.table, { ...savedOf(project), tiers: project.tiers, themes: set ? { ...rest, [column]: set } : rest });
      replayStep = null;
      if (cityId) save(project);
    } finally {
      pipeline.terminate();
    }
  }
  function download(saved: SavedProject) {
    const look = scene?.lookNow();
    const seen: SharedView = { ...selection, ...(view === 'top' ? { top: true } : {}), night: resolved === 'night', ...(look ? { look } : {}) };
    // Chrome on Android shares no unknown kind of file, so a phone sends the same file as a text file.
    const [end, type] = canSend() ? ['formcity.txt', 'text/plain'] : ['formcity', 'application/json'];
    void give(new Blob([toShare(saved, seen)], { type }), fileName(project.name.replace(/\.[^.]*$/, ''), end), true);
  }

  // The browser can take the graphics card away. The events do not bubble, so listen on the way down.
  const watchCanvas = (el: HTMLElement) => {
    const off = new AbortController();
    el.addEventListener('webglcontextlost', () => (lost = true), { capture: true, signal: off.signal });
    el.addEventListener('webglcontextrestored', () => (lost = false), { capture: true, signal: off.signal });
    return () => off.abort();
  };

  // ── Moving about ──
  function show(s: Selection) {
    selection = s;
    view = 'city';
    hover = null;
    pointed = null;
    if (s.questionId) {
      hints.entered = true;
      sound.click();
      if (mode !== 'orbit') scene?.travel(s.questionId);
    }
  }
  function endReplay() {
    replaying = false;
    replayStep = null;
  }
  function leave() {
    inside = null;
    mode = 'orbit';
    place = null;
  }
  function go(m: ModeId) {
    inside = null;
    hover = null;
    panel = null;
    mode = m;
    if (m === 'orbit') {
      view = 'city';
      place = null;
    }
  }
  function enter(id: string) {
    selection = selectBuilding(id, city);
    if (mode === 'orbit') mode = 'walk';
    level = 0;
    inside = id;
  }

  // Each level has its own URL fragment, so a link can point at one building.
  $effect(() => {
    const hash = toHash(selection, city);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, fragment only
    const write = () => location.hash !== hash && replaceState(location.pathname + location.search + hash, {});
    if (!ready) return;
    // Safari stops the page after 100 changes in 10 seconds, and a held arrow key makes more.
    const later = setTimeout(write, 120);
    return () => clearTimeout(later);
  });

  // ── Actions: the menu, the search, and the keys use the same list ──
  function openWizard() {
    dropped = null;
    panel = 'import';
  }
  let picture = $state<string | null>(null); // the city for the report
  /** The report shows the whole city, so the picture comes after the camera is back. */
  function openReport() {
    leave();
    show({});
    picture = null;
    panel = 'report';
    if (no3d || !scene) return;
    scene.settle();
    picture = scene.snapshot(1.5).toDataURL('image/jpeg', 0.86);
  }
  const menu = $derived<MenuItem[]>([
    { id: 'import', label: t('Import data'), icon: 'add', run: openWizard },
    { id: 'library-open', label: t('My cities'), icon: 'library', run: () => (panel = 'library') },
    { id: 'compare-open', label: t('Compare with another survey'), icon: 'compare', run: () => (panel = 'compare') },
    { id: 'share-button', label: t('Share|send to people'), icon: 'share', run: () => (panel = 'share') },
    ...(no3d ? [] : [{ id: 'photo-open', label: t('Save image'), icon: 'photo' as const, apart: true, run: () => { leave(); panel = 'photo'; } }, { id: 'present-open', label: t('Present|show to an audience'), icon: 'present' as const, run: () => { leave(); panel = 'present'; } }]),
    { id: 'report-open', label: t('Report|to print'), icon: 'report', apart: no3d, run: openReport },
    ...(DONATE ? [{ id: 'donate', label: t('Support Form City|give money'), icon: 'heart' as const, apart: true, href: DONATE }] : []),
    { id: 'settings-open', label: t('Settings'), icon: 'settings', apart: true, run: () => (panel = 'settings') },
    { id: 'keys-open', label: t('Keys|of the keyboard'), icon: 'help', run: () => (panel = 'keys') },
    { id: 'whats-new', label: t('What’s new'), icon: 'news', href: route('/changelog') }
  ]);
  /** A picture is for everybody, so an answer of 1 or 2 people is not in it (the same rule as a shared city). */
  async function questionPicture() {
    if (detail.level !== 'question' || !selection.questionId) return;
    const id = selection.questionId;
    const safe = safeAnswers(dataset, aggregates);
    const { rows, hidden } = safe.get(id)!;
    const facts = [t('{n} of {all} answered.', { n: detail.answered, all: detail.responses }), ...(rows.length > MOST ? [t('The {n} biggest answers.', { n: MOST })] : []), ...(hidden.size ? [t('Answers of fewer than {n} people are not shown.', { n: SMALL_GROUP_K })] : [])].join(' ');
    const picture = composeCard({ title: detail.title, rows: topRows(rows).map((r) => ({ ...r, color: colors.get(r.id) ?? '#57534d' })), facts, survey: dataset.title, night: resolved === 'night', pct: (x) => pct(x, 0) }, (w, h) => (no3d ? null : (scene?.portrait(w, h, safeCity(city, safe), !hidden.size && detail.kind !== 'number') ?? null)));
    const blob = await new Promise<Blob | null>((done) => (picture ? picture.toBlob(done, 'image/png') : done(null)));
    if (blob) await give(blob, fileName(detail.title, 'png'), true);
  }
  const actions = $derived<(PaletteItem & { run: () => void })[]>([
    ...menu.flatMap((m) => (m.run ? [{ id: `x:${m.id}`, kind: 'action' as const, label: m.label, run: m.run }] : [])),
    { id: 'x:top', kind: 'action', label: t('View from above (M)'), run: fromAbove },
    { id: 'x:table', kind: 'action', label: t('Table view'), run: () => (panel = 'table') },
    { id: 'x:sound', kind: 'action', label: t('Sound'), run: toggleSound },
    { id: 'x:theme', kind: 'action', label: t('Change theme'), run: switchTheme },
    ...(no3d ? [] : [...([['walk', t('Walk')], ['bird', t('Bird')], ['car', t('Car')]] as const).map(([m, label]) => ({ id: `x:mode-${m}`, kind: 'action' as const, label, run: () => go(m) }))]),
    ...(hasTimeline ? [{ id: 'x:replay', kind: 'action' as const, label: t('Replay'), run: () => (replaying = true) }] : [])
  ]);
  const paletteItems = $derived([...actions, ...buildItems(city, dataset, aggregates)]);
  function runPalette(item: PaletteItem) {
    if (item.sel) {
      if (inside) inside = null;
      show(item.sel); // the camera follows the selection, and the URL fragment is updated by the effect above
    } else actions.find((a) => a.id === item.id)?.run();
  }
  /** The city from straight above, like a map. */
  function fromAbove() {
    if (mode !== 'orbit') leave();
    selection = {};
    view = view === 'top' ? 'city' : 'top';
  }
  const search = () => {
    panel = 'palette';
    hints.searched = true;
  };

  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
  function ondragover(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault(); // allow the drop
    dragging = !panel;
  }
  function ondrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault(); // never let the browser navigate to the file
    dragging = false;
    const file = e.dataTransfer?.files[0];
    if (!file || panel) return;
    dropped = file;
    panel = 'import';
  }

  /** The letter on the key. On a keyboard with other letters (Arabic, Russian), the letter that the same key has on a Latin one. */
  const letterOf = (e: KeyboardEvent) => (/^[^\p{ASCII}]$/u.test(e.key) && e.code.startsWith('Key') ? e.code.slice(3) : e.key).toLowerCase();
  function onkeydown(e: KeyboardEvent) {
    const letter = letterOf(e);
    if (panel && panel !== 'table' && panel !== 'photo' && panel !== 'report') return; // a dialog owns the keys
    if ((e.metaKey || e.ctrlKey) && letter === 'k') {
      e.preventDefault();
      search();
      return;
    }
    if (panel) {
      if (e.key === 'Escape') close();
      return;
    }
    if (e.key === '?' && !(e.target instanceof HTMLElement && e.target.closest('input, textarea'))) {
      e.preventDefault();
      panel = 'keys';
      return;
    }
    const field = e.target instanceof HTMLElement && e.target.closest('input, select, textarea');
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const onButton = e.target instanceof HTMLElement && e.target.closest('button, a, [role=button]'); // Enter presses it
    if (mode !== 'orbit') {
      if (e.key === 'Escape') {
        // The browser uses the first Escape to free the pointer. Inside a building, it then goes outside, and then up.
        if (inside) inside = null;
        else leave();
      } else if (letter === 'v') scene?.toggleThird();
      else if (inside && (e.key === 'PageUp' || e.key === 'PageDown')) { e.preventDefault(); toFloor(level + (e.key === 'PageUp' ? 1 : -1)); }
      else if (letter === 'h') scene?.speak();
      else if (!inside && (letter === 'g' || (e.key === 'Enter' && !onButton && (place?.ride === 'driving' || !place?.near)))) scene?.rideOn();
      else if ((letter === 'f' || (e.key === 'Enter' && !onButton)) && !inside && place?.near) enter(place.near);
      return;
    }
    // A slider or a list owns the arrow keys. Escape still climbs.
    if (field && e.key !== 'Escape') return;
    if (e.key === 'Escape') show(parentOf(selection));
    else if (e.key === 'ArrowRight') show(step(selection, city, 1));
    else if (e.key === 'ArrowLeft') show(step(selection, city, -1));
    else if (e.key === '+' || e.key === '=') scene?.zoom(0.75);
    else if (e.key === '-') scene?.zoom(1.33);
    else if (e.key === ',') scene?.turn(-0.4);
    else if (e.key === '.') scene?.turn(0.4);
    else if (letter === 'm') fromAbove();
    else if (e.key === '0') { view = 'city'; scene?.resetView(); }
  }
  const bare = $derived(panel === 'photo' || panel === 'present' || panel === 'report'); // only the picture
  const loose = $derived(mode === 'orbit' && !bare);
</script>

<svelte:head>
  <title>Form City app</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<svelte:window {onkeydown} onfocusin={rememberFocus} onclickcapture={rememberFocus} {ondragover} {ondrop} ondragleave={(e) => (e.relatedTarget === null ? (dragging = false) : undefined)} onhashchange={() => (selection = fromHash(location.hash, city))} />

<main tabindex="-1" class="relative h-dvh w-full overflow-clip text-[var(--fc-text)] outline-none" data-hydrated={hydrated} data-camera={mode} data-kept={kept} data-weak={hydrated && isWeak()}>
  <h1 class="sr-only" dir="auto">{dataset.title}</h1>
  <!-- The sky behind the canvas: it shows while the 3D view loads, and when a browser has none. -->
  <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-100 to-stone-50 dark:from-stone-950 dark:to-stone-800" style:background={hydrated ? `linear-gradient(${atmo.skyTop}, ${atmo.skyBottom})` : undefined} data-testid="sky"></div>
  {#if no3d}
    <FlatMap {city} {selection} highlighted={highlight?.optionId ?? null} {infoOf} {titleOf} onselect={show} onhighlight={(h) => (hover = h)} />
  {/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class={['absolute inset-0 touch-none', no3d && 'pointer-events-none']} onpointerdown={() => (hints.turned = true)} {@attach watchCanvas}>
    {#if !prefs.flat && restored}
    <svelte:boundary onerror={() => (broken = true)}>
      <Canvas toneMapping={ACESFilmicToneMapping} shadows={PCFShadowMap} {createRenderer}>
        <City
          bind:this={scene}
          {city} full={project.city} title={dataset.title} {phase} {infoOf} {titleOf} {answeredOf} {allAnswers} {selection} {highlight} {mode} {view} {inside} {level} {opening}
          alive={prefs.alive} weather={prefs.weather} print={prefs.print} graphics={prefs.graphics} settings={prefs.move} density={prefs.trees} crowdSize={prefs.people} numbers={prefs.numbers} {sound}
          onselect={show} onhover={(h) => (hover = h)} onready={(r) => (perPerson = r.people ? r.perPerson : 0)} onplace={(p) => (place = p)} onmode={(m) => (mode = m)} onstick={(s) => (stick = s)} {before}
          onprogress={(part) => progress(FILES + 15 + part * (85 - FILES))} onshown={() => (shown = true)}
        />
        <Stats bind:calls={drawCalls} bind:frames />
      </Canvas>
      {#snippet failed()}
        <p class="fc-panel absolute inset-x-4 top-16 z-10 mx-auto flex w-fit max-w-md items-center gap-2" role="status" data-testid="no-3d"><Icon name="info" size={18} />{t('The 3D view does not work on this device. This is the flat map.')}</p>
      {/snippet}
    </svelte:boundary>
    {/if}
  </div>
  {#if lost}<p class="fc-panel absolute inset-x-4 top-1/3 mx-auto w-fit max-w-md p-4" role="status" data-testid="lost-3d">{t('The 3D view stopped. It comes back by itself in a moment, or when you reload the page.')}</p>{/if}

  {#if loose}
    <div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-3" inert={panel === 'table'}>
      <div class="flex flex-col items-end gap-2" bind:offsetHeight={top}>
        <div class="flex w-full items-start justify-between gap-2">
          <div class="relative flex min-w-0 flex-col items-start [&>nav]:max-w-full">
            <Breadcrumbs crumbs={crumbs(selection, city, dataset)} onselect={show} />
            {#if older && !replaying}
              <div class="fc-bar absolute start-0 top-full mt-2 w-max max-w-[min(24rem,calc(100vw-1.5rem))] min-w-0 text-sm" data-testid="compared">
                <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm min-w-0" onclick={() => (panel = 'compare')}><Icon name="compare" size={18} /><span class="truncate">{t('Changes since {name}', { name: older.name })}</span></button>
                <IconButton icon="close" label={t('Stop comparing')} onclick={() => (older = null)} />
              </div>
            {/if}
          </div>
          <div class="flex shrink-0 flex-col items-end gap-2">
            <div class="fc-bar" role="toolbar" aria-label={t('Tools')}>
              <IconButton icon="search" label={t('Search')} data-testid="search" onclick={search} />
              <IconButton icon="table" label={t('Table view')} aria-pressed={panel === 'table'} data-testid="table-toggle" onclick={() => (panel = 'table')} />
              {#if hasTimeline}<IconButton icon="replay" label={t('Replay the responses')} aria-pressed={replaying} data-testid="replay-open" onclick={() => (replaying ? endReplay() : (replaying = true))} />{/if}
              {#if !no3d}<IconButton icon={prefs.sound ? 'sound' : 'mute'} label={t('Sound')} aria-pressed={prefs.sound} data-testid="sound-toggle" onclick={toggleSound} />{/if}
              <IconButton icon={resolved === 'day' ? 'sun' : 'moon'} label={resolved === 'day' ? t('Theme: day. Change') : t('Theme: night. Change')} data-testid="theme-toggle" data-mode={theme} data-resolved={resolved} onclick={switchTheme} />
              <Menu id="menu" label={t('Menu')} items={menu}>{#snippet trigger()}<Icon name="more" />{/snippet}</Menu>
            </div>
          </div>
        </div>
        {#if replaying && timeline}
          {#key timeline}
            <Timeline {timeline} step={replayStep ?? timeline.times.length} onstep={(n) => (replayStep = n >= timeline.times.length && timeline.unparsed === 0 ? null : n)} onclose={endReplay} />
          {/key}
        {/if}
      </div>

      <div class={['flex flex-col items-center gap-2', selection.districtId && replayStep === null && 'max-md:hidden', detail.level !== 'city' && 'md:max-lg:pe-[21rem]']}>
        {#if saveState === 'saving' || saveState === 'saved' || saveState === 'failed'}
          <p role="status" class="fc-panel pointer-events-auto flex items-center gap-2" data-testid="save-status" data-state={saveState}>
            {#if saveState === 'saved'}<Icon name="check" size={16} />{:else if saveState === 'failed'}<Icon name="alert" size={16} />{/if}
            {saveState === 'saving' ? t('Saving…') : saveState === 'saved' ? t('Saved on this device') : t('Could not save on this device')}
          </p>
        {:else if !no3d}
          <Hints {...hints} sample={cityId === null && detail.level === 'city'} onimport={openWizard} />
        {/if}
        <div class="flex w-full items-end justify-between gap-2 max-md:flex-col-reverse max-md:items-center md:grid md:grid-cols-[1fr_auto_1fr]">
          <Legend legend={city.legend} {perPerson} night={resolved === 'night'} families={[...new Set(city.buildings.map((b) => FAMILY_OF[b.kind]))]} {lines} class={detail.level === 'city' ? 'max-md:hidden' : 'max-lg:hidden'} />
          {#if !no3d}
            <div class="md:col-start-2"><Dock mode="orbit" pressed={view === 'city'} ongo={(m) => { go(m); if (m === 'orbit') scene?.resetView(); }} /></div>
          {/if}
        </div>
      </div>
    </div>

    {#if detail.level !== 'city'}
      <div inert={panel === 'table'} class="pointer-events-none absolute inset-0 md:inset-auto md:end-3 md:top-(--sheet-top)" style:--sheet-top="{top + 24}px">
        {#key selection.districtId + (selection.questionId ? ':q' : '')}
          <Sheet
            {detail} {city} compare={compared} changes={selection.questionId ? (changeOf.get(selection.questionId) ?? null) : null} olderName={replayStep === null ? (older?.name ?? null) : null} canEnter={!no3d && detail.level === 'question'} highlighted={highlight?.questionId === selection.questionId ? (highlight?.optionId ?? null) : null}
            others={city.buildings.filter((b) => b.questionId !== selection.questionId).map((b) => ({ id: b.questionId, title: titleOf(b.questionId) }))}
            colorOf={(id) => colors.get(id) ?? hslToHex(0, 0, 60)}
            onselect={show} onhighlight={(id) => (pointed = id)} oncompare={(id) => (compareId = id)} onpicture={questionPicture} onenter={() => selection.questionId && enter(selection.questionId)} onthemes={project.results ? undefined : () => (panel = 'themes')} onsort={project.results ? undefined : () => (panel = 'sort')} onclose={() => show({})}
          />
        {/key}
      </div>
    {/if}
  {:else if mode !== 'orbit'}
    <ExploreHud {mode} sound={prefs.sound} onsound={toggleSound} city={project.city} {place} {inside} near={place?.near ?? null} {titleOf} ongo={go} onenter={enter} {level} {floors} onlevel={toFloor} onleave={() => (inside = null)} onview={() => scene?.toggleThird()} onup={(v) => scene?.setUp(v)} onride={() => scene?.rideOn()} onspeak={() => scene?.speak()} {stick} ontravel={(id) => scene?.travel(id)} />
  {/if}

  {#if hover && tip && loose}
    <div class="fc-tip pointer-events-none fixed z-10 max-w-64" style:left="{Math.min(hover.x + 14, innerWidth - 270)}px" style:top="{hover.y + 14}px" data-testid="tooltip" dir="auto">
      {#if hover.person}
        <div>{tn('{n} answer', '{n} answers', hover.person)}: {tip.label}</div>
      {:else}
        <div class="font-semibold">{tip.question}</div>
        <div>{tip.label}: {num(tip.count)} ({pct(tip.share)})</div>
      {/if}
    </div>
  {/if}

  {#if panel === 'table'}
    <TableView {city} {dataset} {aggregates} {infoOf} themes={project.themes} onselect={(s) => { show(s); close(); }} onclose={close} />
  {:else if panel === 'report'}
    <Report {city} {dataset} {aggregates} {infoOf} themes={project.themes} {picture} onclose={close} />
  {:else if panel === 'share'}
    <ShareDialog {project} ondownload={download} onclose={close} />
  {:else if panel === 'palette'}
    <Palette items={paletteItems} onrun={runPalette} onclose={() => panel === 'palette' && close()} />
  {:else if panel === 'import'}
    <Wizard initialFile={dropped} onclose={() => panel === 'import' && close()} onbuilt={built} />
  {:else if panel === 'settings'}
    <SettingsDialog {prefs} scale={project.scaleMode ?? 'share'} onprefs={setPrefs} onscale={(scaleMode) => rebuild({ scaleMode })} onshuffle={() => rebuild({ seed: (project.seed % 100000) + 1 })} ontheme={setTheme} onproblem={() => (panel = 'problem')} onclose={() => panel === 'settings' && close()} />
  {:else if panel === 'sort' && selection.questionId}
    <SortDialog {project} questionId={selection.questionId} onchange={setThemes} onclose={() => panel === 'sort' && close()} />
  {:else if panel === 'themes' && selection.questionId}
    <ThemesDialog {project} questionId={selection.questionId} onchange={setThemes} onclose={() => panel === 'themes' && close()} />
  {:else if panel === 'library'}
    <Library currentId={cityId} onopen={openCity} ondeleted={forget} onrestored={keepAgain} onrename={(id, name) => id === cityId && (project = { ...project, name, dataset: { ...project.dataset, title: name } })} onnew={openWizard} onclose={() => panel === 'library' && close()} />
  {:else if panel === 'keys'}
    <KeysDialog onclose={() => panel === 'keys' && close()} />
  {:else if panel === 'problem'}
    <ProblemDialog onclose={() => panel === 'problem' && close()} />
  {:else if panel === 'compare'}
    <Compare currentId={cityId} olderName={older?.name ?? null} {changes} {titleOf} {lines} onpick={compareWith} onopen={(id) => { close(); show(selectBuilding(id, city)); }} onnew={openWizard} onstop={() => { older = null; close(); }} onclose={() => panel === 'compare' && close()} />
  {:else if panel === 'photo' && scene}
    <Photo shoot={() => scene!.snapshot(2)} film={(s, start) => scene!.flyRound(s, start)} title={dataset.title} {legend} night={resolved === 'night'} ontheme={() => setTheme(resolved === 'night' ? 'day' : 'night')} onclose={close} />
  {:else if panel === 'present'}
    <Present stops={city.buildings.flatMap((b) => { const agg = aggregates.questions.find((q) => q.questionId === b.questionId); return agg ? [{ id: b.questionId, title: titleOf(b.questionId), agg }] : []; })} onshow={(id) => show(id ? selectBuilding(id, city) : {})} onclose={() => { close(); show({}); }} />
  {/if}

  {#if dragging}
    <div class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--fc-scrim)] p-6" role="status" data-testid="drop-hint">
      <p class="fc-panel text-base font-semibold">{t('Drop a .formcity, CSV, or XLSX file to open it')}</p>
    </div>
  {/if}

  <Loader done={shown || (hydrated && no3d)} low={prefs.graphics === 'simple'} onlow={hydrated && !isWeak() ? (on) => setPrefs({ ...prefs, graphics: on ? 'simple' : 'auto' }) : undefined} />

  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary" dir="auto" data-draw-calls={drawCalls} data-frames={frames} data-floors={totalFloors(city)}>
    {dataset.title}: {together([tn('{n} district', '{n} districts', city.districts.length), tn('{n} building', '{n} buildings', city.buildings.length), tn('{n} answer option', '{n} answer options', units)], 'unit')}. {legend}
  </p>
</main>
