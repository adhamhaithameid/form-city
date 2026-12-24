<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';

  /** A page of plain text: privacy and terms. */
  let { title, description, date, children }: { title: string; description: string; date: string; children: Snippet } = $props();
</script>

<svelte:head>
  <title>{title} · Form City</title>
  <meta name="description" content={description} />
</svelte:head>

<div class="wrap">
  <nav aria-label="Pages">
    <a href={resolve('/app')}>Open the app</a>
    <a href={resolve('/privacy')}>Privacy</a>
    <a href={resolve('/terms')}>Terms</a>
    <a href={resolve('/changelog')}>What’s new</a>
  </nav>
  <main id="main" tabindex="-1" data-hydrated="true" data-testid="legal">
    <h1>{title}</h1>
    <p class="date">Last change: <time datetime={date}>{date}</time></p>
    {@render children()}
  </main>
</div>

<style>
  .wrap { min-height: 100dvh; background: var(--fc-surface-solid); color: var(--fc-text); padding: 1.5rem 1.25rem 4rem; }
  nav { display: flex; flex-wrap: wrap; gap: 0 1.25rem; max-width: 42rem; margin: 0 auto; }
  nav a { display: inline-flex; min-height: 2.75rem; align-items: center; }
  .wrap :global(a) { color: var(--fc-link); text-underline-offset: 3px; }
  .wrap :global(a:focus-visible) { outline: 2px solid var(--fc-focus); outline-offset: 3px; border-radius: 4px; }
  main { max-width: 42rem; margin: 1.5rem auto 0; outline: none; line-height: 1.6; }
  h1 { margin: 0; font-size: clamp(1.75rem, 4vw, 2.5rem); font-weight: 600; line-height: 1.15; }
  .date { margin: 0.5rem 0 2rem; font-size: 0.875rem; color: var(--fc-muted); }
  main :global(h2) { margin: 2rem 0 0.5rem; font-size: 1.25rem; font-weight: 600; line-height: 1.3; }
  main :global(p) { margin: 0.75rem 0; max-width: 68ch; text-wrap: pretty; }
  main :global(ul) { margin: 0.75rem 0; padding-inline-start: 1.25rem; list-style: disc; }
  main :global(li) { margin: 0.375rem 0; }
  /* In a text, a link needs more than a colour. */
  main :global(a) { text-decoration: underline; }
</style>
