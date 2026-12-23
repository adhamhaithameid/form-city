<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';
  import type { IconName } from './icons';

  /** A button that shows only an icon. The label is its name for screen readers and its tooltip. */
  let { icon, label, tip = 'bottom', class: extra = '', ...rest }: { icon: IconName; label: string; tip?: 'top' | 'bottom'; class?: string } & Omit<HTMLButtonAttributes, 'class'> = $props();
</script>

<button type="button" aria-label={label} data-tip={label} class={['fc-icon', tip === 'top' && 'fc-tip-top', extra]} {...rest}><Icon name={icon} /></button>
