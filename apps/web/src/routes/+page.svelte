<script lang="ts">
  import { resolve } from '$app/paths';
  import { APP_VERSION } from '../lib/version';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description =
    'Form City turns the results of a Google Forms survey, a CSV file, or pasted cells into a city you can explore. Each question is a building. It is under construction.';

  // The skyline is drawn on the app's one scale: whole floors only. `scaffold` floors are the part still being built.
  type Tower = { floors: number; width: number; tone: 'stone' | 'slate'; scaffold?: number };
  const towers: Tower[] = [
    { floors: 5, width: 3, tone: 'stone' },
    { floors: 9, width: 4, tone: 'slate' },
    { floors: 7, width: 3, tone: 'stone' },
    { floors: 13, width: 5, tone: 'stone' },
    { floors: 8, width: 3, tone: 'slate' },
    { floors: 17, width: 5, tone: 'slate' },
    { floors: 10, width: 4, tone: 'stone' },
    { floors: 6, width: 3, tone: 'slate' },
    { floors: 12, width: 6, tone: 'stone', scaffold: 7 },
    { floors: 9, width: 3, tone: 'slate' },
    { floors: 14, width: 4, tone: 'stone' },
    { floors: 7, width: 3, tone: 'slate' },
    { floors: 11, width: 4, tone: 'stone' },
    { floors: 4, width: 3, tone: 'slate' },
    { floors: 8, width: 3, tone: 'stone' }
  ];
  // Delays shrink along the row, so the rise reads as one wave, not a queue.
  const delay = (i: number) => Math.round(120 + 520 * (1 - (1 - i / towers.length) ** 2));

  type Row = { kind: 'done' | 'doing' | 'open'; state: string; what: string };
  const log: Row[] = [
    { kind: 'done', state: 'Works today', what: 'Import a CSV, an Excel file, or pasted cells. Explore the city, or read it as a table.' },
    { kind: 'doing', state: 'In progress', what: 'Sharing a city with a link' },
    { kind: 'open', state: 'Not decided', what: 'The final 3D look of the city' }
  ];
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={url} />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <!-- Old links to the app used the home page with a fragment, such as /#district-2/question-5. Move before first paint. -->
  <script>
    if (location.hash.indexOf('#district-') === 0) location.replace('/app' + location.search + location.hash);
  </script>
</svelte:head>

<a href="#main" class="skip">Skip to content</a>

<div class="site">
  <header class="bar">
    <span class="wordmark">Form City</span>
    <p class="status" data-testid="status"><span class="dot" aria-hidden="true"></span>Under construction</p>
  </header>

  <main id="main" tabindex="-1" class="main" data-hydrated="true">
    <div class="copy">
      <h1 class="enter">Form City turns survey results into a city</h1>
      <p class="lede enter">
        Import the results of a survey. Each question becomes a building. Each answer becomes floors, one for every 4% of the people who chose it. Open any building to see the exact count.
      </p>
    </div>

    <section class="where enter" aria-labelledby="where">
      <h2 id="where">Where it stands</h2>
      <ul data-testid="build-log">
        {#each log as row (row.what)}
          <li class="row {row.kind}">
            <svg class="mark" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
              {#if row.kind === 'done'}
                <circle cx="8" cy="8" r="7" fill="currentColor" stroke="none" />
                <path d="M4.8 8.2l2.2 2.2 4.2-4.6" stroke="var(--ground)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              {:else if row.kind === 'doing'}
                <circle cx="8" cy="8" r="6.9" />
                <path d="M8 1.1a6.9 6.9 0 0 1 0 13.8z" fill="currentColor" stroke="none" />
              {:else}
                <circle cx="8" cy="8" r="6.9" stroke-dasharray="2.6 2.6" />
              {/if}
            </svg>
            <span class="state">{row.state}</span>
            <span class="what">{row.what}</span>
          </li>
        {/each}
      </ul>
    </section>
  </main>

  <!-- The skyline is decoration; the text above says everything it says. -->
  <div class="skyline" aria-hidden="true" data-testid="skyline">
    <div class="orb"></div>
    {#each towers as t, i (i)}
      <div class="tower tone-{t.tone}" style:--n={t.floors} style:--d="{delay(i)}ms" style:flex-grow={t.width}>
        {#if t.scaffold}
          <div class="scaffold" style:--s={t.scaffold}>
            <svg class="crane" viewBox="0 0 240 210" preserveAspectRatio="xMinYMax meet">
              <g class="mast" stroke="currentColor" fill="none" stroke-width="2">
                <path d="M40 210 V18 M54 210 V18" />
                <path d="M40 200 L54 184 M40 184 L54 168 M40 168 L54 152 M40 152 L54 136 M40 136 L54 120 M40 120 L54 104 M40 104 L54 88 M40 88 L54 72 M40 72 L54 56 M40 56 L54 40 M40 40 L54 24" stroke-width="1.2" />
              </g>
              <g class="jib">
                <path d="M47 6 L47 18 M6 18 H232 M6 26 H232" stroke="currentColor" stroke-width="2" fill="none" />
                <path d="M47 6 L232 18 M47 6 L6 18" stroke="currentColor" stroke-width="1" fill="none" />
                <rect x="4" y="18" width="22" height="14" rx="1.5" class="counterweight" />
                <g class="trolley">
                  <rect x="171" y="24" width="14" height="5" rx="1" fill="currentColor" />
                  <line x1="178" y1="29" x2="178" y2="98" stroke="currentColor" stroke-width="1" />
                  <a href={resolve('/app')} class="hook" tabindex="-1" aria-hidden="true" data-testid="crane-hook">
                    <path d="M178 98 v6 a5 5 0 1 1 -5 5" stroke="currentColor" stroke-width="2" fill="none" />
                    <g class="tag">
                      <rect x="152" y="114" width="52" height="22" rx="3" />
                      <text x="178" y="129" text-anchor="middle">demo →</text>
                    </g>
                  </a>
                </g>
              </g>
            </svg>
          </div>
        {/if}
      </div>
    {/each}
  </div>

  <footer class="foot">
    <span>Your files stay in your browser.{#if APP_VERSION} <small class="ver" data-testid="app-version">v{APP_VERSION}</small>{/if}</span>
    <span class="links">
      <a class="quiet" href="https://github.com/adhamhaithameid/form-city" rel="noopener">Source on GitHub</a>
      <a class="quiet" href={resolve('/changelog')}>What’s new</a>
      <a class="quiet" href={resolve('/app')}>Try the early demo</a>
    </span>
  </footer>
</div>

<style>
  .site {
    --ground: #f4f0e8;
    --ink: #1b222c;
    --soft: #485361;
    --rule: #cfc8ba;
    --accent: #b8571a;
    --foot: #e8e2d6;
    --glass: #f7f3ea;
    --stone: #cdc6b8;
    --slate: #a9b3bd;
    --crane: #2c3542;
    --disc: #f3c77a;
    --floor: clamp(0.62rem, 1.55vh, 0.95rem);
    --serif: var(--fc-font-heading, ui-serif, 'New York', 'Iowan Old Style', Georgia, 'Noto Serif', serif);
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    overflow: hidden;
    background: var(--ground);
    color: var(--ink);
  }
  :global([data-theme='night']) .site {
    --ground: #0e1520;
    --ink: #eaeff6;
    --soft: #aab6c7;
    --rule: #2b3648;
    --accent: #f0a23a;
    --foot: #0a101a;
    --glass: #f5b94a;
    --stone: #283245;
    --slate: #202a3a;
    --crane: #a9b9cf;
    --disc: #dfe6f0;
  }

  .skip {
    position: absolute;
    left: 0.75rem;
    top: 0.75rem;
    z-index: 30;
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    background: #fff;
    color: #111;
    transform: translateY(-200%);
  }
  .skip:focus { transform: none; outline: 2px solid var(--accent); outline-offset: 2px; }

  .bar, .main, .foot { position: relative; z-index: 2; width: 100%; max-width: 76rem; margin-inline: auto; padding-inline: 1.5rem; }
  @media (min-width: 40rem) { .bar, .main, .foot { padding-inline: 2.5rem; } }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 1.5rem;
    font-size: 0.9375rem;
  }
  .wordmark { font-family: var(--serif); font-size: 1.25rem; font-weight: 600; }
  .status { display: flex; align-items: center; gap: 0.5rem; margin: 0; color: var(--soft); }
  .dot { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--accent); }

  .main {
    display: grid;
    gap: 2rem;
    padding-top: 3rem;
    padding-bottom: 4rem;
    outline: none;
  }
  @media (min-width: 60rem) {
    .main { grid-template-columns: minmax(0, 1fr) 21rem; gap: 4rem; align-items: end; padding-top: 5rem; }
  }

  h1 {
    margin: 0;
    max-width: 16ch;
    font-family: var(--serif);
    font-size: clamp(2.25rem, 5.4vw, 4.25rem);
    font-weight: 500;
    font-synthesis-weight: none;
    line-height: 1.08;
    text-wrap: balance;
  }
  .lede {
    margin: 1.5rem 0 0;
    max-width: 38rem;
    font-size: 1.125rem;
    line-height: 1.55;
    color: var(--soft);
    text-wrap: pretty;
  }

  .where h2 { margin: 0 0 0.75rem; font-size: 0.9375rem; font-weight: 600; }
  .where ul { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--rule); }
  .row {
    display: grid;
    grid-template-columns: 1rem 1fr;
    column-gap: 0.75rem;
    row-gap: 0.125rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--rule);
  }
  .mark { grid-row: 1 / span 2; margin-top: 0.1875rem; color: var(--soft); }
  .done .mark { color: var(--ink); }
  .doing .mark { color: var(--accent); }
  .state { font-size: 0.8125rem; font-weight: 600; color: var(--soft); }
  .done .state { color: var(--ink); }
  .what { font-size: 0.9375rem; line-height: 1.45; }

  /* Skyline: a flat sky, towers on one floor height, one accent for the part still being built. */
  .skyline {
    position: relative;
    z-index: 1;
    display: flex;
    flex: 1;
    align-items: flex-end;
    gap: 0.6%;
    width: 100%;
    max-width: 100rem;
    min-height: 13rem;
    margin: 2.5rem auto 0;
    padding-inline: 2%;
  }
  @media (max-width: 40rem) {
    .skyline { --floor: 0.5rem; min-height: 11rem; margin-top: 0; }
    .orb { display: none; }
  }
  .orb {
    position: absolute;
    top: 8%;
    right: 6%;
    width: clamp(3rem, 6vw, 5rem);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--disc);
  }

  .tower {
    --body: var(--stone);
    position: relative;
    flex-basis: 0;
    height: calc(var(--n) * var(--floor));
    background:
      linear-gradient(to right, var(--body) 0 22%, transparent 22% 78%, var(--body) 78%) 0 0 / 0.7rem 100%,
      linear-gradient(to bottom, var(--body) 0 38%, transparent 38%) 0 0 / 100% var(--floor),
      color-mix(in oklab, var(--glass) 68%, var(--body));
    animation: rise calc(var(--n) * 40ms) steps(var(--n), end) var(--d) both;
  }
  .tone-slate { --body: var(--slate); }
  :global([data-theme='night']) .tower {
    background:
      linear-gradient(to right, var(--body) 0 22%, transparent 22% 78%, var(--body) 78%) 0 0 / 0.7rem 100%,
      linear-gradient(to bottom, var(--body) 0 38%, transparent 38%) 0 0 / 100% var(--floor),
      color-mix(in oklab, var(--glass) 55%, var(--body));
  }
  /* The rise: the clip opens one floor at a time, so windows never squash. It runs once. */
  @keyframes rise {
    from { clip-path: inset(100% 0 0 0); }
    to { clip-path: inset(-100vh -50vw 0 -50vw); }
  }

  .scaffold {
    position: absolute;
    left: 6%;
    right: 6%;
    bottom: 100%;
    height: calc(var(--s) * var(--floor));
    border: 1.5px dashed var(--accent);
    border-bottom: 0;
    background: repeating-linear-gradient(135deg, transparent 0 calc(var(--floor) - 1px), color-mix(in oklab, var(--accent) 35%, transparent) calc(var(--floor) - 1px) var(--floor));
  }
  .crane {
    position: absolute;
    left: 30%;
    bottom: 0;
    width: clamp(9rem, 17vw, 15rem);
    overflow: visible;
    color: var(--crane);
  }
  .counterweight { fill: currentColor; }
  .tag rect { fill: var(--accent); }
  .tag text { font: 600 11px/1 ui-sans-serif, system-ui, sans-serif; fill: #fff; }
  :global([data-theme='night']) .tag text { fill: #1b1405; }
  .hook { cursor: pointer; }
  .hook:hover .tag rect { filter: brightness(1.12); }
  @media (max-width: 40rem) { .tag { display: none; } }

  .foot {
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 1.5rem;
    max-width: none;
    padding-block: 0.75rem;
    background: var(--foot);
    font-size: 0.8125rem;
    color: var(--soft);
  }
  .links { display: flex; gap: 1.25rem; }
  .ver { margin-inline-start: 0.5rem; font-size: inherit; font-variant-numeric: tabular-nums; }
  .quiet {
    display: inline-block;
    padding: 0.375rem 0;
    border-radius: 4px;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    transition: color 150ms ease-out;
  }
  .quiet:hover { color: var(--ink); }
  .quiet:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }

  /* Text enters once, as one wave. */
  .enter { animation: lift 320ms cubic-bezier(0.23, 1, 0.32, 1) both; }
  .lede { animation-delay: 60ms; }
  .where { animation-delay: 120ms; }
  @keyframes lift {
    from { opacity: 0; transform: translateY(8px); }
  }

  @media (prefers-reduced-motion: reduce) {
    .tower, .enter { animation: none; }
  }
</style>
