<script lang="ts">
  import { msg, t } from '../i18n/i18n.svelte';
  import type { ModeId } from '../city/camera/types';
  import Icon from '../ui/Icon.svelte';
  import type { IconName } from '../ui/icons';

  /** The ways to look at the city. They stay at the bottom in each of them, so you can go from one to another. */
  let { mode, pressed, ongo }: { mode: ModeId; /** False when the city shows from above. */ pressed: boolean; ongo: (m: ModeId) => void } = $props();
  const WAYS: [ModeId, IconName, string][] = [['orbit', 'city', msg('City|see all of it')], ['walk', 'walk', msg('Walk')], ['bird', 'bird', msg('Bird')], ['car', 'car', msg('Car')]];
</script>

<div class="fc-bar fc-dock" role="toolbar" aria-label={t('Ways to look')} data-dock data-testid="dock">
  {#each WAYS as [id, icon, name] (id)}
    <!-- After a click, Space must jump and not press the button again. The keyboard keeps its focus. -->
    <button type="button" class="fc-tab" aria-pressed={mode === id && pressed} data-testid={id === 'orbit' ? 'view-city' : `mode-${id}`} onclick={(e) => { if (e.detail > 0) e.currentTarget.blur(); ongo(id); }}><Icon name={icon} size={18} />{t(name)}</button>
  {/each}
</div>
