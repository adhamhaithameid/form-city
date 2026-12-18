<script lang="ts">
  import type { Crumb, Selection } from './explorer';

  let { crumbs, onselect }: { crumbs: Crumb[]; onselect: (s: Selection) => void } = $props();
</script>

<nav aria-label="Breadcrumb" class="fc-panel pointer-events-auto flex min-h-[var(--fc-control-h)] items-center max-sm:basis-full" data-testid="breadcrumbs">
  <ol class="flex flex-wrap items-center gap-x-1">
    {#each crumbs as crumb, i (i)}
      <li class="flex items-center gap-1">
        {#if i > 0}<span aria-hidden="true" class="fc-muted rtl:-scale-x-100">›</span>{/if}
        {#if i === crumbs.length - 1}
          <span aria-current="page" class="font-semibold" dir="auto">{crumb.label}</span>
        {:else}
          <button type="button" class="fc-link inline-flex min-h-8 items-center px-1 no-underline hover:underline max-sm:min-h-11" dir="auto" onclick={() => onselect(crumb.sel)}>{crumb.label}</button>
        {/if}
      </li>
    {/each}
  </ol>
</nav>
