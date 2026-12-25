<script lang="ts">
  import { msg, t } from '../i18n/i18n.svelte';
  import type { CitySpec } from '@form-city/city';
  import type { Where } from '../city/City.svelte';
  import type { ExploreId, ModeId } from '../city/camera/types';
  import { LOT, hslToHex, huesOf } from '../city/boxes';
  import { takeFocus } from '../ui/focus';
  import Dock from './Dock.svelte';
  import { MOVES, downKey } from './keys';
  import Icon from '../ui/Icon.svelte';
  import IconButton from '../ui/IconButton.svelte';
  import { STICK, type Stick } from '../city/camera/input';

  let {
    mode, ongo, sound, onsound, city, place, inside, near, titleOf, onenter, onleave, onview, onup, onride, onspeak, ontravel, stick = null, level = 0, floors = [], onlevel
  }: {
    mode: ExploreId;
    ongo: (m: ModeId) => void;
    sound: boolean;
    onsound: () => void;
    city: CitySpec;
    place: Where | null;
    inside: string | null;
    /** The building beside the player. */
    near: string | null;
    titleOf: (id: string) => string;
    onenter: (id: string) => void;
    onleave: () => void;
    onview: () => void;
    onup: (v: number) => void;
    /** Get into your car, or out of it. */
    onride: () => void;
    /** The horn, or the call of the bird. */
    onspeak: () => void;
    ontravel: (id: string) => void;
    /** Inside: the floor that you are on, and what is on each floor over the lobby. */
    level?: number;
    floors?: { id: string; label: string; share: string; color: string }[];
    onlevel: (n: number) => void;
    /** The thumb on the left side of a touch screen. */
    stick?: Stick | null;
  } = $props();

  const flies = $derived(mode === 'bird');
  const ride = $derived(inside || flies ? 'none' : (place?.ride ?? 'none'));
  const drives = $derived(ride === 'driving');
  const door = $derived(!inside && !flies && !drives && ride !== 'entering' && ride !== 'leaving' ? near : null);
  /** On foot, a person reads how to walk, also while the car comes. */
  const moves = $derived(MOVES[mode === 'car' && !drives ? 'walk' : mode]);
  /** A block is small for a finger, so a tap on the map goes to the block that is nearest. */
  function tapMap(e: MouseEvent & { currentTarget: SVGSVGElement }) {
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    const far = (b: { x: number; z: number }) => Math.hypot(b.x * LOT - at.x, b.z * LOT - at.y);
    const to = city.buildings.reduce((a, b) => (far(b) < far(a) ? b : a));
    ontravel(to.questionId);
  }
  const hues = $derived(huesOf(city));
  const box = $derived({ x: -LOT, z: -LOT, w: (city.bounds.w + 1) * LOT, h: (city.bounds.d + 1) * LOT });
  const NAMES: Record<ExploreId, string> = { walk: msg('Walk'), car: msg('Car'), bird: msg('Bird') };
  let help = $state(true);
  $effect(() => {
    void [mode, drives];
    help = true;
    const t = setTimeout(() => (help = false), 6000);
    return () => clearTimeout(t);
  });
</script>

<div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 outline-none" role="region" aria-label={t(NAMES[mode])} data-focus {@attach takeFocus} data-testid="explore" data-mode={mode} data-inside={inside ?? ''}>
  <div class="flex items-start justify-between gap-2">
    <div class="fc-bar">
      {#if inside}<button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" data-testid="go-outside" onclick={onleave}><Icon name="out" size={18} />{t('Go outside')}</button>{/if}
      {#if !inside}<IconButton icon="view" label={t('Change view (V)')} data-testid="explore-view" onclick={onview} />{/if}
      {#if drives || (flies && !inside)}<IconButton icon="voice" label={drives ? t('Sound the horn (H)') : t('Call like a gull (H)')} data-testid="speak" onclick={onspeak} />{/if}
      <IconButton icon={sound ? 'sound' : 'mute'} label={t('Sound')} aria-pressed={sound} data-testid="explore-sound" onclick={onsound} />
    </div>
    {#if inside}
      <!-- The buttons of the lift. -->
      <nav class="fc-panel fc-lift pointer-events-auto" aria-label={t('Floors')} data-testid="lift" data-level={level}>
        <h2 class="px-2 pb-1 text-sm font-semibold">{t('Floors')}</h2>
        <ol>
          {#each [{ id: '', label: t('Lobby'), share: '', color: '' }, ...floors] as f, i (f.id)}
            <li><button type="button" aria-current={i === level ? 'true' : undefined} onclick={() => onlevel(i)}><b>{i}</b><i style:background={f.color || 'var(--fc-muted)'}></i><span class="truncate" dir="auto">{f.label}</span><span class="fc-muted">{f.share}</span></button></li>
          {/each}
        </ol>
      </nav>
    {:else}
      <!-- The map: districts by colour, you as the arrow. A tap on a block takes you there. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <svg onclick={tapMap} class="fc-panel pointer-events-auto max-h-36 w-32 p-1.5 max-sm:w-24" viewBox={`${box.x} ${box.z} ${box.w} ${box.h}`} role="group" aria-label={t('Map')} data-testid="minimap">
        {#each city.buildings as b (b.questionId)}
          <rect x={b.x * LOT - 12} y={b.z * LOT - 12} width="24" height="24" rx="3" fill={hslToHex(hues.get(b.districtId) ?? 0, 55, near === b.questionId ? 42 : 62)} role="button" tabindex="0" aria-label={t('Go to {name}', { name: titleOf(b.questionId) })} class="cursor-pointer" onkeydown={(e) => e.key === 'Enter' && ontravel(b.questionId)}><title>{titleOf(b.questionId)}</title></rect>
        {/each}
        {#if place}{@const at = { x: Math.max(box.x + 9, Math.min(box.x + box.w - 9, place.x)), z: Math.max(box.z + 9, Math.min(box.z + box.h - 9, place.z)) }}<!-- Far from the city, the arrow waits at the edge. --><path d="M0,-11 L8,9 L0,4 L-8,9 Z" fill="var(--fc-text)" stroke="var(--fc-surface-solid)" stroke-width="2.5" transform={`translate(${at.x} ${at.z}) rotate(${(-place.yaw * 180) / Math.PI})`} />{/if}
      </svg>
    {/if}
  </div>
  {#if inside}{#key level}<div class="fc-ride" aria-hidden="true"></div>{/key}{/if}
  <!-- What a person sees from the street, for a person who cannot see it. -->
  <p class="sr-only" role="status" data-testid="beside">{door ? t('You are beside: {name}', { name: titleOf(door) }) : inside ? (level ? `${floors[level - 1]?.label}: ${floors[level - 1]?.share}` : t('Inside: {name}', { name: titleOf(inside) })) : ''}</p>
  <!-- The stick of a touch screen: it waits at the left, and goes to where the thumb is. -->
  <div class="fc-stick" class:fc-stick-run={stick?.run} style:--r="{STICK}px" style:left={stick ? `${stick.x}px` : undefined} style:top={stick ? `${stick.y}px` : undefined} data-testid="stick" data-held={stick !== null} data-run={stick?.run ?? false} aria-hidden="true">
    <span style:transform="translate({stick?.dx ?? 0}px, {stick?.dy ?? 0}px)"></span>
  </div>
  <div class="flex items-end justify-center gap-2">
    <div class="flex flex-col items-center gap-2">
      {#if help}
        <p class="fc-panel max-w-[60vw] text-center pointer-fine:hidden" role="status">{t('Left thumb to move, right thumb to look')}</p>
        {#if !door}<p class="fc-panel hidden sm:pointer-fine:block" role="status">{inside ? t('Each floor is one answer. Page Up and Page Down go to the next one.') : t(moves, { down: downKey() })}</p>{/if}
      {/if}
      {#if ride === 'coming' || (mode === 'car' && ride === 'waiting')}
        <p class="fc-panel flex items-center gap-2" role="status" data-testid="ride-status"><Icon name="car" size={18} />{ride === 'coming' ? t('Your car is on its way') : t('Your car is here. Walk to its door')}</p>
      {/if}
      <div class="flex max-w-[92vw] flex-wrap justify-center gap-2">
        {#if ride === 'here' || drives}
          <button type="button" class="fc-btn fc-btn-primary pointer-events-auto shadow-md" data-testid="ride" onclick={onride}><Icon name={drives ? 'out' : 'car'} size={18} />{drives ? t('Get out') : t('Get in')}<kbd class="fc-kbd pointer-coarse:hidden" aria-hidden="true">G</kbd></button>
        {/if}
        {#if door}
          <button type="button" class="fc-btn fc-btn-primary pointer-events-auto max-w-[min(26rem,70vw)] shadow-md" data-testid="go-inside" onclick={() => onenter(door)}><Icon name="enter" size={18} /><span class="truncate">{t('Go inside: {name}', { name: titleOf(door) })}</span><kbd class="fc-kbd pointer-coarse:hidden" aria-hidden="true">↵</kbd></button>
        {/if}
      </div>
      <Dock {mode} pressed {ongo} />
    </div>
    {#if flies}
      <div class="fc-bar absolute end-3 bottom-3 hidden flex-col pointer-coarse:flex">
        <IconButton icon="up" label={t('Up|fly')} tip="top" onpointerdown={() => onup(1)} onpointerup={() => onup(0)} onpointerleave={() => onup(0)} />
        <IconButton icon="up" label={t('Down|fly')} tip="top" class="[&_svg]:rotate-180" onpointerdown={() => onup(-1)} onpointerup={() => onup(0)} onpointerleave={() => onup(0)} />
      </div>
    {/if}
  </div>
</div>
