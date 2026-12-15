<script lang="ts">
  import type { Crumb, Selection } from './explorer';

  let { crumbs, onselect }: { crumbs: Crumb[]; onselect: (s: Selection) => void } = $props();
</script>

<nav aria-label="Breadcrumb" class="pointer-events-auto rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-sm shadow backdrop-blur" data-testid="breadcrumbs">
  <ol class="flex flex-wrap items-center gap-1">
    {#each crumbs as crumb, i (i)}
      <li class="flex items-center gap-1">
        {#if i > 0}<span aria-hidden="true" class="text-slate-400">›</span>{/if}
        {#if i === crumbs.length - 1}
          <span aria-current="page" class="font-semibold text-slate-900 dark:text-slate-100" dir="auto">{crumb.label}</span>
        {:else}
          <button type="button" class="rounded px-1 text-sky-800 dark:text-sky-300 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2" dir="auto" onclick={() => onselect(crumb.sel)}>{crumb.label}</button>
        {/if}
      </li>
    {/each}
  </ol>
</nav>
