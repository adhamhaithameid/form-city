<script lang="ts">
  import { resolve } from '$app/paths';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description = 'Form City turns a Google Forms export, CSV, or Excel file into a city you can walk through. Each question is a building. We are still building it.';

  // A skyline that reads like a bar chart: each tower is as tall as its floors.
  // `scaffold` floors sit on top of the unfinished tower, under the crane.
  type Tower = { floors: number; width: number; tone: 'stone' | 'clay' | 'sea' | 'slate'; scaffold?: number };
  const towers: Tower[] = [
    { floors: 5, width: 3, tone: 'stone' },
    { floors: 9, width: 4, tone: 'slate' },
    { floors: 7, width: 3, tone: 'clay' },
    { floors: 13, width: 5, tone: 'stone' },
    { floors: 8, width: 3, tone: 'sea' },
    { floors: 17, width: 5, tone: 'clay' },
    { floors: 10, width: 4, tone: 'slate' },
    { floors: 6, width: 3, tone: 'stone' },
    { floors: 12, width: 6, tone: 'sea', scaffold: 7 },
    { floors: 9, width: 3, tone: 'stone' },
    { floors: 14, width: 4, tone: 'slate' },
    { floors: 7, width: 3, tone: 'clay' },
    { floors: 11, width: 4, tone: 'stone' },
    { floors: 4, width: 3, tone: 'sea' },
    { floors: 8, width: 3, tone: 'slate' }
  ];
  // Delays shrink along the row, so the rise reads as one wave, not a queue.
  const delay = (i: number) => Math.round(260 + 900 * (1 - (1 - i / towers.length) ** 2));

  const log = [
    { what: 'Import, explore, and the timeline', state: 'Built' },
    { what: 'Sharing a city by link', state: 'Going live soon' },
    { what: 'The final look of the city', state: 'On the drawing board' }
  ];
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={url} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <!-- Old links to the app used the home page with a fragment, such as /#district-2/question-5. Move before first paint. -->
  <script>
    if (location.hash.indexOf('#district-') === 0) location.replace('/app' + location.search + location.hash);
  </script>
</svelte:head>

<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-30 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900 focus:shadow">Skip to content</a>

<div class="site relative flex min-h-dvh flex-col overflow-hidden text-slate-800 dark:text-slate-100">
  <div class="orb" aria-hidden="true"></div>
  <main id="main" tabindex="-1" class="relative z-10 mx-auto w-full max-w-6xl px-6 pt-10 outline-none sm:px-10 sm:pt-16" data-hydrated="true">
    <p class="enter eyebrow flex items-center gap-2 text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300" data-testid="status">
      <span class="beacon" aria-hidden="true"></span>
      Form City · Under construction
    </p>

    <h1 class="enter lead mt-5 max-w-[14ch] font-serif text-[clamp(2.6rem,6.4vw,5rem)] leading-[1.02] font-medium tracking-[-0.02em] text-balance text-slate-900 dark:text-white">
      Your survey results, built into a city.
    </h1>

    <p class="enter support mt-6 max-w-[42ch] text-lg leading-relaxed text-pretty text-slate-700 dark:text-slate-300">
      Open a Google Forms export, a CSV, or an Excel file. Each question becomes a building, and each answer a tower as tall as its share. We are still pouring the concrete.
    </p>

    <ul class="enter support-late mt-8 grid max-w-md gap-2 text-[0.9375rem]" data-testid="build-log" aria-label="Build progress">
      {#each log as row (row.what)}
        <li class="flex flex-wrap items-baseline gap-x-3">
          <span class="h-px min-w-6 flex-1 translate-y-[-0.3em] border-t border-dotted border-slate-400/70 dark:border-slate-500/70 order-2" aria-hidden="true"></span>
          <span class="order-1 min-w-0">{row.what}</span>
          <span class="order-3 text-slate-600 tabular-nums dark:text-slate-400">{row.state}</span>
        </li>
      {/each}
    </ul>
  </main>

  <!-- The skyline is decoration; the text above says everything it says. -->
  <div class="skyline relative z-0 mx-auto mt-10 flex min-h-[14rem] w-full max-w-[100rem] flex-1 items-end gap-[0.6%] px-[2%]" aria-hidden="true" data-testid="skyline">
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

  <footer class="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-[var(--ground)] px-6 py-4 text-[0.8125rem] text-slate-600 sm:px-10 dark:text-slate-400">
    <span>© Form City. Your files stay in your browser.</span>
    <span class="flex gap-5">
      <a class="quiet" href="https://github.com/adhamhaithameid/form-city" rel="noopener">Source on GitHub</a>
      <a class="quiet" href={resolve('/app')}>Try the early demo</a>
    </span>
  </footer>
</div>

<style>
  .site {
    --ground: #e7e2d8;
    --floor: clamp(0.62rem, 1.55vh, 0.95rem);
    --glass: #f6f1e7;
    background:
      radial-gradient(120% 70% at 78% 8%, #fde7c8 0%, transparent 55%),
      linear-gradient(#f4efe6, #e9eef3 70%, #dfe6ec);
  }
  :global([data-theme='night']) .site {
    --ground: #0f1622;
    --glass: #f5b94a;
    background:
      radial-gradient(90% 60% at 80% 6%, #1d2c4a 0%, transparent 60%),
      linear-gradient(#0b1220, #121b2c 70%, #172234);
  }

  /* Sun by day, moon by night. Decoration: it fades in and never moves. */
  .orb {
    position: absolute;
    top: clamp(5rem, 12vh, 8rem);
    right: clamp(1.5rem, 12vw, 12rem);
    width: clamp(4.5rem, 9vw, 8rem);
    aspect-ratio: 1;
    border-radius: 999px;
    background: radial-gradient(circle at 40% 38%, #fff4dc, #ffd18a 62%, #f7b46a);
    box-shadow: 0 0 5rem 1.5rem rgb(255 196 120 / 0.35);
    animation: fade 900ms ease-out 400ms both;
  }
  @media (max-width: 40rem) {
    .orb { display: none; }
    .site { --floor: 0.5rem; }
  }
  :global([data-theme='night']) .orb {
    background: radial-gradient(circle at 38% 36%, #f4f7fb, #d9e1ec 70%, #c3cedd);
    box-shadow: 0 0 4rem 0.75rem rgb(190 210 240 / 0.14);
  }

  /* Towers: body colour plus a grid of windows. Mullions and slabs are drawn in the body colour over glass. */
  .tower {
    --body: #cfc8bb;
    position: relative;
    flex-basis: 0;
    height: calc(var(--n) * var(--floor));
    background:
      linear-gradient(to right, var(--body) 0 22%, transparent 22% 78%, var(--body) 78%) 0 0 / 0.7rem 100%,
      linear-gradient(to bottom, var(--body) 0 38%, transparent 38%) 0 0 / 100% var(--floor),
      color-mix(in oklab, var(--glass) 70%, var(--body));
    border-radius: 2px 2px 0 0;
    animation: rise calc(var(--n) * 55ms) steps(var(--n), end) var(--d) both;
  }
  .tone-stone { --body: #cbc4b6; }
  .tone-slate { --body: #9aa7b4; }
  .tone-clay { --body: #c47a5a; }
  .tone-sea { --body: #4f8796; }
  :global([data-theme='night']) .tone-stone { --body: #2a3446; }
  :global([data-theme='night']) .tone-slate { --body: #222c3d; }
  :global([data-theme='night']) .tone-clay { --body: #4a2f2a; }
  :global([data-theme='night']) .tone-sea { --body: #1f3a44; }
  :global([data-theme='night']) .tower {
    background:
      linear-gradient(to right, var(--body) 0 22%, transparent 22% 78%, var(--body) 78%) 0 0 / 0.7rem 100%,
      linear-gradient(to bottom, var(--body) 0 38%, transparent 38%) 0 0 / 100% var(--floor),
      color-mix(in oklab, var(--glass) 58%, var(--body));
  }

  /* The rise: the clip opens one floor at a time, so windows never squash. */
  @keyframes rise {
    from { clip-path: inset(100% 0 0 0); }
    to { clip-path: inset(-100vh -50vw 0 -50vw); }
  }

  /* Unfinished floors: braced scaffolding above the built part. */
  .scaffold {
    position: absolute;
    left: 6%;
    right: 6%;
    bottom: 100%;
    height: calc(var(--s) * var(--floor));
    border: 1.5px dashed color-mix(in oklab, currentColor 45%, transparent);
    border-bottom: 0;
    background: repeating-linear-gradient(135deg, transparent 0 calc(var(--floor) - 1px), color-mix(in oklab, currentColor 22%, transparent) calc(var(--floor) - 1px) var(--floor));
    color: #5b6675;
  }
  :global([data-theme='night']) .scaffold { color: #8794a8; }

  .crane {
    position: absolute;
    left: 30%;
    bottom: 0;
    width: clamp(9rem, 17vw, 15rem);
    overflow: visible;
    color: #3c4654;
    animation: fade 600ms ease-out 1200ms both;
  }
  :global([data-theme='night']) .crane { color: #9fb0c6; }
  .counterweight { fill: currentColor; opacity: 0.85; }
  .jib {
    transform-origin: 47px 18px;
    transform-box: view-box;
    animation: sway 7s ease-in-out 2.6s infinite;
  }
  @keyframes sway {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(-1.4deg); }
  }

  .tag rect {
    fill: #f2b544;
    transition: fill 160ms ease-out;
  }
  .tag text {
    font: 600 11px/1 ui-sans-serif, system-ui, sans-serif;
    fill: #2b2210;
    letter-spacing: 0.02em;
  }
  .hook { cursor: pointer; }
  .hook:hover .tag rect { fill: #ffc85c; }
  .hook .tag {
    transform-origin: 178px 104px;
    transform-box: view-box;
    transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .hook:hover .tag { transform: rotate(-6deg); }

  /* A slow construction beacon: one soft pulse, then it rests. */
  .beacon {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: #e8962e;
    box-shadow: 0 0 0 0 rgb(232 150 46 / 0.55);
    animation: beacon 2.4s ease-out 1.6s 2;
  }
  @keyframes beacon {
    to { box-shadow: 0 0 0 0.55rem rgb(232 150 46 / 0); }
  }

  /* Text entrance: one wave. The lead travels furthest; support follows with less. */
  .enter { animation: lift 640ms cubic-bezier(0.16, 1, 0.3, 1) both; }
  .eyebrow { animation-name: fade; animation-duration: 420ms; }
  .lead { --rise: 14px; }
  .support { --rise: 10px; animation-delay: 90ms; }
  .support-late { --rise: 6px; animation-delay: 170ms; }
  @keyframes lift {
    from { opacity: 0; transform: translateY(var(--rise, 8px)); }
  }
  @keyframes fade {
    from { opacity: 0; }
  }

  .quiet {
    text-decoration: none;
    border-radius: 4px;
    transition: color 160ms ease-out;
  }
  .quiet:hover {
    color: var(--color-slate-900);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  :global([data-theme='night']) .quiet:hover { color: white; }
  .quiet:focus-visible {
    outline: 2px solid var(--color-sky-700);
    outline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    .tower, .crane, .jib, .beacon, .enter, .orb { animation: none; }
    .hook .tag { transition: none; }
  }
</style>
