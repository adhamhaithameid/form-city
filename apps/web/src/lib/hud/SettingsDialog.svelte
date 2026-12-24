<script lang="ts">
  import type { ScaleMode } from '@form-city/city';
  import { chooseLanguage, currentLanguage, msg, t } from '../i18n/i18n.svelte';
  import { LANGUAGES, type Language } from '../i18n/languages';
  import Dialog from '../ui/Dialog.svelte';
  import { GROUPS, type Group } from '../sound/scape';
  import { DEFAULT_PREFS, LOOKS, type Prefs } from './prefs';

  let { prefs, scale, onprefs, onscale, onshuffle, ontheme, onproblem, onclose }: { prefs: Prefs; scale: ScaleMode; onprefs: (p: Prefs) => void; onscale: (s: ScaleMode) => void; onshuffle: () => void; ontheme: (t: 'day' | 'night') => void; onproblem: () => void; onclose: () => void } = $props();
  const set = (p: Partial<Prefs>) => onprefs({ ...prefs, ...p });
  const move = (m: Partial<Prefs['move']>) => set({ move: { ...prefs.move, ...m } });
  const KINDS: Record<Group, string> = { traffic: msg('Traffic|sound'), people: msg('People'), nature: msg('Nature|sound'), machines: msg('Machines|sound'), steps: msg('Steps|sound') };
  const DENSITY = [['off', msg('None')], ['low', msg('Few')], ['normal', msg('Many')]] as const;
</script>

{#snippet choice(legend: string, name: string, value: string, options: readonly (readonly [string, string])[], pick: (v: string) => void)}
  <fieldset class="fc-setting">
    <legend class="contents"><span>{t(legend)}</span></legend>
    <div class="fc-segments">
      {#each options as [v, text] (v)}
        <label><input type="radio" {name} value={v} checked={value === v} onchange={() => pick(v)} /><span>{t(text)}</span></label>
      {/each}
    </div>
  </fieldset>
{/snippet}
{#snippet toggle(text: string, on: boolean, pick: (v: boolean) => void, id: string)}
  <label class="fc-setting cursor-pointer"><span>{t(text)}</span><input type="checkbox" role="switch" class="fc-switch" checked={on} onchange={(e) => pick(e.currentTarget.checked)} data-testid={id} /></label>
{/snippet}

<Dialog title={t('Settings')} testid="settings" {onclose}>
  <label class="fc-setting"><span>{t('Language')}</span>
    <select class="fc-field" value={currentLanguage()} data-testid="language" onchange={(e) => void chooseLanguage(e.currentTarget.value as Language)}>
      {#each LANGUAGES as [id, name] (id)}<option value={id} lang={id} dir="auto">{name}</option>{/each}
    </select>
  </label>
  {#if currentLanguage() !== 'en'}<p class="fc-muted mb-2" data-testid="translated">{t('A computer made this translation. Tell us about a wrong word with “{action}”.', { action: t('Report a problem') })}</p>{/if}
  <div role="group" aria-label={t('Look|style of the city')}>
    <span>{t('Look|style of the city')}</span>
    <div class="mt-1 mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {#each Object.entries(LOOKS) as [id, l] (id)}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid={`look-${id}`} onclick={() => { set(l.prefs); if (l.theme) ontheme(l.theme); }}>{t(l.name)}</button>{/each}
    </div>
  </div>
  <h3 class="fc-group">{t('City')}</h3>
  {@render choice(msg('Height shows'), 'scale', scale, [['share', msg('Share|part of all answers')], ['count', msg('Count|number of answers')]], (v) => onscale(v as ScaleMode))}
  {@render choice(msg('Trees'), 'trees', prefs.trees, DENSITY, (v) => set({ trees: v as Prefs['trees'] }))}
  {@render choice(msg('People'), 'people', prefs.people, DENSITY, (v) => set({ people: v as Prefs['people'] }))}
  {@render choice(msg('Weather'), 'weather', prefs.weather, [['clear', msg('Clear|weather')], ['rain', msg('Rain')], ['snow', msg('Snow')], ['autumn', msg('Autumn')]], (v) => set({ weather: v as Prefs['weather'] }))}
  {@render choice(msg('Graphics'), 'graphics', prefs.graphics, [['auto', msg('Automatic|graphics')], ['full', msg('Best|graphics')], ['simple', msg('Simple|graphics')]], (v) => set({ graphics: v as Prefs['graphics'] }))}
  {@render toggle(msg('Top share on roofs'), prefs.numbers, (v) => set({ numbers: v }), 'set-numbers')}
  {@render toggle(msg('Moving city'), prefs.alive, (v) => set({ alive: v }), 'set-alive')}
  {@render toggle(msg('Flat map in place of 3D'), prefs.flat, (v) => set({ flat: v }), 'set-flat')}
  <h3 class="fc-group">{t('Sound')}</h3>
  {@render toggle(msg('Sound'), prefs.sound, (v) => set({ sound: v }), 'set-sound')}
  <label class="fc-setting"><span>{t('Volume')}</span><input type="range" class="w-36" min="0" max="1" step="0.05" value={prefs.volume} data-testid="set-volume" oninput={(e) => set({ volume: Number(e.currentTarget.value), sound: Number(e.currentTarget.value) > 0 })} /></label>
  {#if prefs.sound}
    {#each GROUPS as g (g)}{@render toggle(KINDS[g], !prefs.quiet.includes(g), (v) => set({ quiet: GROUPS.filter((x) => (x === g ? !v : prefs.quiet.includes(x))) }), `set-sound-${g}`)}{/each}
  {/if}
  <h3 class="fc-group">{t('Walking and flying')}</h3>
  <label class="fc-setting"><span>{t('Look speed')}</span><input type="range" class="w-36" min="0.3" max="3" step="0.1" value={prefs.move.look} oninput={(e) => move({ look: Number(e.currentTarget.value) })} /></label>
  <label class="fc-setting"><span>{t('Field of view')}</span><input type="range" class="w-36" min="45" max="95" step="5" value={prefs.move.fov} oninput={(e) => move({ fov: Number(e.currentTarget.value) })} /></label>
  <h3 class="fc-group">{t('Help')}</h3>
  <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm mt-1" data-testid="report-problem" onclick={onproblem}>{t('Report a problem')}</button>
  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={onshuffle}>{t('Shuffle details')}</button>
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={() => onprefs(DEFAULT_PREFS)}>{t('Reset')}</button>
  {/snippet}
</Dialog>
