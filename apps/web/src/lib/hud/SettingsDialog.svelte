<script lang="ts">
  import type { ScaleMode } from '@form-city/city';
  import Dialog from '../ui/Dialog.svelte';
  import { DEFAULT_PREFS, PRINT, type Prefs } from './prefs';

  let { prefs, scale, onprefs, onscale, onshuffle, onclose }: { prefs: Prefs; scale: ScaleMode; onprefs: (p: Prefs) => void; onscale: (s: ScaleMode) => void; onshuffle: () => void; onclose: () => void } = $props();
  const set = (p: Partial<Prefs>) => onprefs({ ...prefs, ...p });
  const move = (m: Partial<Prefs['move']>) => set({ move: { ...prefs.move, ...m } });
  const DENSITY = [['off', 'None'], ['low', 'Few'], ['normal', 'Many']] as const;
</script>

{#snippet choice(legend: string, name: string, value: string, options: readonly (readonly [string, string])[], pick: (v: string) => void)}
  <fieldset class="fc-setting">
    <legend class="contents"><span>{legend}</span></legend>
    <div class="fc-segments">
      {#each options as [v, text] (v)}
        <label><input type="radio" {name} value={v} checked={value === v} onchange={() => pick(v)} /><span>{text}</span></label>
      {/each}
    </div>
  </fieldset>
{/snippet}
{#snippet toggle(text: string, on: boolean, pick: (v: boolean) => void, id: string)}
  <label class="fc-setting cursor-pointer"><span>{text}</span><input type="checkbox" role="switch" class="fc-switch" checked={on} onchange={(e) => pick(e.currentTarget.checked)} data-testid={id} /></label>
{/snippet}

<Dialog title="Settings" testid="settings" {onclose}>
  <h3 class="fc-group">City</h3>
  {@render choice('Height shows', 'scale', scale, [['share', 'Share'], ['count', 'Count']], (v) => onscale(v as ScaleMode))}
  {@render choice('Trees', 'trees', prefs.trees, DENSITY, (v) => set({ trees: v as Prefs['trees'] }))}
  {@render choice('People', 'people', prefs.people, DENSITY, (v) => set({ people: v as Prefs['people'] }))}
  {@render choice('Weather', 'weather', prefs.weather, [['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow'], ['autumn', 'Autumn']], (v) => set({ weather: v as Prefs['weather'] }))}
  {@render toggle('Top share on roofs', prefs.numbers, (v) => set({ numbers: v }), 'set-numbers')}
  {@render toggle('Moving city', prefs.alive, (v) => set({ alive: v }), 'set-alive')}
  {@render toggle('Sound', prefs.sound, (v) => set({ sound: v }), 'set-sound')}
  <h3 class="fc-group">Walking and flying</h3>
  <label class="fc-setting"><span>Look speed</span><input type="range" class="w-36" min="0.3" max="3" step="0.1" value={prefs.move.look} oninput={(e) => move({ look: Number(e.currentTarget.value) })} /></label>
  <label class="fc-setting"><span>Field of view</span><input type="range" class="w-36" min="45" max="95" step="5" value={prefs.move.fov} oninput={(e) => move({ fov: Number(e.currentTarget.value) })} /></label>
  {@render toggle('Invert look up and down', prefs.move.invert, (v) => move({ invert: v }), 'set-invert')}
  {@render toggle('Always run', prefs.move.alwaysRun, (v) => move({ alwaysRun: v }), 'set-run')}
  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={onshuffle}>Shuffle details</button>
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={() => set(PRINT)}>Plain look</button>
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={() => onprefs(DEFAULT_PREFS)}>Reset</button>
  {/snippet}
</Dialog>
