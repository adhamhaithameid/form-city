<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import type { Crumb, Selection } from './explorer';
  import Icon from '../ui/Icon.svelte';

  let { crumbs, onselect }: { crumbs: Crumb[]; onselect: (s: Selection) => void } = $props();
</script>

<!-- One line. The question shrinks first, and the sheet shows it in full. On a phone, only the way back and the place show. -->
<nav aria-label={t('Breadcrumb')} class="fc-bar min-w-0 px-1 text-sm" data-testid="breadcrumbs">
  <ol class="flex min-w-0 items-center">
    {#each crumbs as crumb, i (i)}
      <li class={['flex min-w-0 items-center', i < crumbs.length - 1 && 'max-w-[40%] shrink-0', i < crumbs.length - 2 && 'max-sm:hidden']}>
        {#if i > 0}<span class="fc-muted flex rtl:-scale-x-100 max-sm:hidden"><Icon name="right" size={14} /></span>{/if}
        {#if i === crumbs.length - 1}
          <span aria-current="page" class="truncate px-2 font-semibold" title={crumb.label} dir="auto">{crumb.label}</span>
        {:else}
          <button type="button" class="fc-crumb" title={crumb.label} dir="auto" onclick={() => onselect(crumb.sel)}><span class="sm:hidden rtl:-scale-x-100"><Icon name="left" size={18} /></span><span class="truncate max-sm:sr-only">{crumb.label}</span></button>
        {/if}
      </li>
    {/each}
  </ol>
</nav>
