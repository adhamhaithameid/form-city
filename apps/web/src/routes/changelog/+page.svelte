<script lang="ts">
  import { resolve } from '$app/paths';
  import raw from '../../../../../CHANGELOG.md?raw';
  import { APP_VERSION } from '../../lib/version';
  import { inlinePieces, latestRelease, parseChangelog } from '../../lib/changelog/parse';

  const releases = parseChangelog(raw);
  const latest = latestRelease(releases);
  const unreleased = releases.filter((r) => r.version.toLowerCase() === 'unreleased' && r.sections.length > 0);
  const older = releases.filter((r) => r !== latest && r.version.toLowerCase() !== 'unreleased');
  const description = 'What changed in each version of Form City.';
</script>

<svelte:head>
  <title>What’s new · Form City</title>
  <meta name="description" content={description} />
</svelte:head>

<div class="wrap">
  <header><a class="back" href={resolve('/')}>Form City</a></header>
  <main id="main" tabindex="-1" data-hydrated="true" data-testid="changelog">
    <h1>What’s new</h1>
    {#if APP_VERSION}<p class="ver" data-testid="app-version">Version {APP_VERSION}</p>{/if}

    {#snippet block(r: (typeof releases)[number], level: 'latest' | 'plain')}
      <section class="release" class:latest={level === 'latest'} aria-labelledby="r-{r.version}" data-testid="release">
        {#if level === 'latest'}<p class="tag">Release notes</p>{/if}
        <h2 id="r-{r.version}">{r.version.toLowerCase() === 'unreleased' ? 'Unreleased' : `Version ${r.version}`}{#if r.date}<span class="date"> · <time datetime={r.date}>{r.date}</time></span>{/if}</h2>
        {#each r.sections as s, k (k)}
          {#if s.title}<h3>{s.title}</h3>{/if}
          <ul>
            {#each s.items as item, i (i)}
              <li>{#each inlinePieces(item) as p, j (j)}{#if p.code}<code>{p.text}</code>{:else}{p.text}{/if}{/each}</li>
            {/each}
          </ul>
        {/each}
      </section>
    {/snippet}

    {#if latest}{@render block(latest, 'latest')}{/if}
    {#each unreleased as r (r.version)}{@render block(r, 'plain')}{/each}
    {#each older as r (r.version)}{@render block(r, 'plain')}{/each}
    {#if releases.length === 0}<p>No release notes yet.</p>{/if}
  </main>
  <footer><a class="back" href={resolve('/privacy')}>Privacy</a> <a class="back" href={resolve('/terms')}>Terms</a></footer>
</div>

<style>
  .wrap {
    min-height: 100dvh;
    background: var(--fc-surface-solid);
    color: var(--fc-text);
    padding: 1.5rem 1.25rem 4rem;
  }
  main {
    max-width: 44rem;
    margin: 2rem auto 0;
    outline: none;
  }
  .back {
    display: inline-block;
    padding: 0.5rem 0;
    min-height: 2.75rem;
    color: var(--fc-link);
    text-underline-offset: 3px;
  }
  footer { display: flex; gap: 1.25rem; max-width: 44rem; margin: 3rem auto 0; }
  .back:focus-visible { outline: 2px solid var(--fc-focus); outline-offset: 3px; border-radius: 4px; }
  h1 { margin: 0; font-size: clamp(1.75rem, 4vw, 2.5rem); font-weight: 600; line-height: 1.15; }
  .ver { margin: 0.25rem 0 0; font-size: 0.875rem; color: var(--fc-muted); }
  .release { margin-top: 2.5rem; padding-top: 1.5rem; border-top: 1px solid var(--fc-border); }
  .latest {
    margin-top: 2rem;
    padding: 1.25rem 1.25rem 0.5rem;
    background: var(--fc-selected);
    border: 1px solid var(--fc-border);
    border-radius: var(--fc-radius-panel);
  }
  .tag { margin: 0 0 0.25rem; font-size: 0.8125rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--fc-link); }
  h2 { margin: 0; font-size: 1.375rem; font-weight: 600; line-height: 1.25; }
  .date { font-size: 0.9375rem; font-weight: 400; color: var(--fc-muted); }
  h3 { margin: 1.25rem 0 0.25rem; font-size: 0.9375rem; font-weight: 600; }
  ul { margin: 0.25rem 0 0; padding-inline-start: 1.25rem; list-style: disc; }
  li { margin: 0.5rem 0; line-height: 1.55; max-width: 68ch; overflow-wrap: anywhere; text-wrap: pretty; }
  code { padding: 0.0625rem 0.3125rem; border-radius: 4px; background: var(--fc-sunken); font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 0.875em; }
</style>
