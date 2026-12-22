<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description =
    'Form City turns the results of a Google Forms survey, a CSV file, or pasted cells into a city you can explore. Each question is a building. It is under construction.';

  let canvas = $state<HTMLCanvasElement>();
  let halo = $state<HTMLDivElement>();
  let ready = $state(false);
  let day = $state(false);
  let travelled = $state(false);
  let hint = $state(false);
  let walking = $state(false);
  let go: (() => void) | undefined;

  // The 3D city loads after the page is readable. No WebGL, or a failed load: the sky and the text stay.
  onMount(() => {
    let stop = () => {};
    let gone = false;
    let hintTimer: ReturnType<typeof setTimeout> | undefined;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('../lib/landing/scene')
      .then(({ startScene }) => {
        if (gone || !canvas) return;
        const handle = startScene(canvas, {
          reducedMotion: reduced,
          onReady: () => {
            ready = true;
            // One quiet button, eight seconds after the city has loaded.
            hintTimer = setTimeout(() => (hint = true), 8000);
          },
          onMode: (d) => (day = d),
          onTravel: () => (travelled = true),
          onPlane: () => void goto(resolve('/app')), // the banner plane opens the demo
          onWalk: (w) => (walking = w),
          onMoon: (x, y, r, shown, visible) => {
            if (!halo) return;
            halo.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            // The lens flare of the sun runs from the sun through the middle of the screen.
            halo.style.setProperty('--dx', `${((innerWidth / 2 - x) * 0.5).toFixed(1)}px`);
            halo.style.setProperty('--dy', `${((innerHeight / 2 - y) * 0.5).toFixed(1)}px`);
            halo.style.setProperty('--r', `${r.toFixed(1)}px`);
            halo.style.setProperty('--v', visible.toFixed(2)); // a tower in front dims the glow
            halo.style.visibility = shown ? 'visible' : 'hidden';
          }
        });
        stop = handle.dispose;
        go = handle.toggleWalk;
      })
      .catch(() => {});
    return () => {
      gone = true;
      clearTimeout(hintTimer);
      stop();
    };
  });
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta name="theme-color" content="#060a13" />
  <link rel="canonical" href={url} />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <!-- Old links to the app used the home page with a fragment, such as /#district-2/question-5. Move before first paint. -->
  <script>
    if (location.hash.indexOf('#district-') === 0) location.replace('/app' + location.search + location.hash);
  </script>
</svelte:head>

<div class="site" class:ready class:day class:travelled>
  <div class="sky night-sky" aria-hidden="true"></div>
  <div class="sky day-sky" aria-hidden="true"></div>
  <div class="halo" bind:this={halo}><i class="streak"></i><i class="ghost g1"></i><i class="ghost g2"></i><i class="ghost g3"></i></div>
  <canvas class="scene" bind:this={canvas} aria-hidden="true" data-testid="scene"></canvas>
  <div class="veil" aria-hidden="true"></div>

  <main id="main" tabindex="-1" class="hero" data-hydrated="true">
    <h1>
      Something <span class="nb">b<span class="swap tower"><span class="ch">i</span><svg viewBox="0 0 30 100" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="M14 0h2v14h-2zM9 14h12v8H9zM6 22h18v14H6zM2 36h26v64H2zM9.5 26h3.5v6H9.5zM17 26h3.5v6H17zM6.5 42h4v7h-4zM13 42h4v7h-4zM19.5 42h4v7h-4zM6.5 56h4v7h-4zM13 56h4v7h-4zM6.5 70h4v7h-4zM19.5 70h4v7h-4zM13 84h4v7h-4zM6.5 84h4v7h-4zM19.5 84h4v7h-4z" /><path class="lit" d="M13 56h4v7h-4zM19.5 56h4v7h-4zM13 70h4v7h-4z" /></svg></span>g</span> is being <span class="nb">built<span class="swap mark"><span class="ch">.</span><a href="https://github.com/adhamhaithameid/form-city" target="_blank" rel="external noopener noreferrer" aria-label="Form City on GitHub"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg></a></span></span>
    </h1>
  </main>

  <!-- The plane in the sky is the link for the mouse and for touch. This one is for the keyboard and screen readers. -->
  <a class="demo" href={resolve('/app')}>Try the demo</a>

  {#if hint && (walking || !travelled)}
    <button type="button" class="hint" onclick={() => go?.()}>{walking ? 'Fly up' : 'Move around'}</button>
  {/if}
</div>

<style>
  .site {
    --ink: #eef3fb;
    --soft: #a3b3cc;
    --amber: #ffb454;
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: #060a13;
    color: var(--ink);
    font-family: var(--fc-font-system);
    transition: color 1200ms ease;
  }
  .site.day {
    --ink: #0d1726;
    --soft: #2e3d55;
    --amber: #c2610f;
  }

  /* Two skies that cross-fade: night (deep blue, a warm glow of city light) and day (clear blue, pale haze). */
  .sky {
    position: absolute;
    inset: 0;
    transition: opacity 1400ms ease;
  }
  .night-sky {
    background:
      radial-gradient(90% 38% at 50% 100%, rgb(255 168 84 / 0.16), transparent 70%),
      radial-gradient(130% 55% at 50% 78%, #2a4272 0%, rgb(42 66 114 / 0) 72%),
      linear-gradient(to bottom, #04070d 0%, #080f1e 38%, #101c36 62%, #1a2c52 80%, #131f3a 100%);
  }
  .day-sky {
    opacity: 0;
    background:
      radial-gradient(120% 50% at 50% 100%, rgb(255 255 255 / 0.5), transparent 70%),
      linear-gradient(to bottom, #3d7cc9 0%, #6fa3dc 35%, #a9c8e8 65%, #c9d9e9 85%, #b5c8dc 100%);
  }
  .day .day-sky { opacity: 1; }
  .day .night-sky { opacity: 0; }

  /* Light spills into the air around the moon, or the sun. The scene moves this. */
  .halo {
    z-index: 1;
    mix-blend-mode: screen; /* light on top of the picture, not behind it */
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 400ms ease-out;
  }
  .halo::before,
  .halo::after {
    content: '';
    position: absolute;
    border-radius: 50%;
    transition: opacity 1400ms ease;
  }
  .halo::before {
    left: calc(var(--r, 40px) * -7);
    top: calc(var(--r, 40px) * -7);
    width: calc(var(--r, 40px) * 14);
    height: calc(var(--r, 40px) * 14);
    background: radial-gradient(closest-side, rgb(176 200 255 / 0.3), rgb(120 160 235 / 0.1) 45%, transparent 100%);
  }
  .halo::after {
    left: calc(var(--r, 40px) * -5);
    top: calc(var(--r, 40px) * -5);
    width: calc(var(--r, 40px) * 10);
    height: calc(var(--r, 40px) * 10);
    background: radial-gradient(closest-side, rgb(255 250 230 / 0.8), rgb(255 236 190 / 0.25) 28%, transparent 100%); /* small: a glare, not a white veil over the city */
    opacity: 0;
  }
  .day .halo::before { opacity: 0; }
  .day .halo::after { opacity: 1; }

  /* The sun, as a lens sees it: a long soft streak, and ghosts of the glare along the way to the middle of the screen. */
  .halo .streak, .halo .ghost {
    position: absolute;
    border-radius: 50%;
    opacity: 0;
    transition: opacity 1400ms ease;
    pointer-events: none;
  }
  .halo .streak {
    left: calc(var(--r, 40px) * -16);
    top: calc(var(--r, 40px) * -0.45);
    width: calc(var(--r, 40px) * 32);
    height: calc(var(--r, 40px) * 0.9);
    background: radial-gradient(closest-side, rgb(255 244 215 / 0.55), transparent);
  }
  .halo .ghost { background: radial-gradient(closest-side, rgb(255 230 180 / 0.16), rgb(255 200 140 / 0.06) 70%, transparent); }
  .halo .g1 { width: calc(var(--r, 40px) * 2.4); height: calc(var(--r, 40px) * 2.4); left: calc(var(--dx, 0px) * 0.6 - var(--r, 40px) * 1.2); top: calc(var(--dy, 0px) * 0.6 - var(--r, 40px) * 1.2); }
  .halo .g2 { width: calc(var(--r, 40px) * 1.1); height: calc(var(--r, 40px) * 1.1); left: calc(var(--dx, 0px) * 1.2 - var(--r, 40px) * 0.55); top: calc(var(--dy, 0px) * 1.2 - var(--r, 40px) * 0.55); }
  .halo .g3 { width: calc(var(--r, 40px) * 3.2); height: calc(var(--r, 40px) * 3.2); left: calc(var(--dx, 0px) * 1.8 - var(--r, 40px) * 1.6); top: calc(var(--dy, 0px) * 1.8 - var(--r, 40px) * 1.6); }
  .day .halo .streak, .day .halo .ghost { opacity: 1; }
  .ready .halo { opacity: var(--v, 1); }


  .scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    touch-action: none; /* drag and pinch move the camera, not the page */
    transition: opacity 1200ms ease-out;
  }
  .ready .scene { opacity: 1; }

  /* A soft shade behind the headline keeps it readable over the lit windows. It fades when the visitor travels. */
  .veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(160deg, rgb(4 7 13 / 0.62) 0%, rgb(4 7 13 / 0.25) 32%, transparent 55%);
    pointer-events: none;
    transition: opacity 1200ms ease;
  }
  .day .veil { background: linear-gradient(160deg, rgb(235 242 250 / 0.42) 0%, rgb(235 242 250 / 0.14) 26%, transparent 42%); }

  /* Hidden until a keyboard user reaches it. */
  .demo {
    position: absolute;
    z-index: 4;
    left: 1rem;
    bottom: 1rem;
    padding: 0.65rem 1.1rem;
    border-radius: 999px;
    background: #0d1726;
    color: #eef3fb;
    font: 500 0.875rem/1 var(--fc-font-system);
    text-decoration: none;
    transform: translateY(300%);
  }
  .demo:focus-visible { transform: none; outline: 2px solid var(--amber); outline-offset: 3px; }

  /* Text never blocks the scene: drags pass through it. */
  .hero { position: relative; z-index: 2; pointer-events: none; }

  .hero {
    padding: clamp(1.25rem, 4.5vh, 2.75rem) 1.5rem 0;
    outline: none;
    transition: opacity 900ms ease, transform 900ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  @media (min-width: 40rem) { .hero { padding-inline: 3.5rem; } }
  .travelled .hero { opacity: 0.35; }

  h1 {
    margin: 0;
    max-width: 11ch;
    font-size: clamp(2.5rem, 7.2vw, 6.25rem);
    font-weight: 650;
    line-height: 0.98;
    letter-spacing: -0.045em;
    text-wrap: balance;
    padding-bottom: 0.1em; /* the gradient clip must not cut the tail of the g */
    margin-bottom: -0.1em;
    background: linear-gradient(180deg, #ffffff 25%, #9db2d6 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: lift 1100ms cubic-bezier(0.23, 1, 0.32, 1) 1150ms both;
  }
  .day h1 { background-image: linear-gradient(180deg, #0b1424 30%, #33496b 100%); }

  /* Two letters are drawn: the i in "big" is a tower, the full stop is the GitHub mark. The real letters stay in the text for readers. */
  /* The box has no height, so the drawing sits on the baseline and does not push the line down. */
  .nb { white-space: nowrap; } /* a line must not break inside "big" or between "built" and the mark */
  .swap {
    --glyph: #f3f7fd;
    position: relative;
    display: inline-block;
    height: 0;
    vertical-align: baseline;
  }
  .swap svg { position: absolute; left: 0; bottom: 0; fill: var(--glyph); overflow: visible; }
  .tower { width: 0.33em; margin-inline: 0.01em; }
  .tower svg { width: 0.3em; height: 0.99em; }
  .tower .lit { fill: var(--amber); }
  /* The mark is as big as the full stop it replaces, and sits where that dot sat. */
  .mark { --glyph: #a7bbdd; width: 0.28em; }
  .mark svg { width: 0.17em; height: 0.17em; }
  /* The mark is a link. It is as small as a full stop, so its hit area reaches well past it. */
  .mark a { position: absolute; left: 0.055em; bottom: 0; width: 0.17em; height: 0.17em; border-radius: 50%; pointer-events: auto; }
  .mark a::after { content: ''; position: absolute; inset: -0.2em; }
  .mark a svg { left: 0; transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1); }
  .mark a:active svg { transform: scale(0.94); }
  .mark a:focus-visible { outline: 2px solid var(--amber); outline-offset: 4px; }
  @media (hover: hover) and (pointer: fine) { .mark a:hover svg { transform: scale(1.35); } }
  .day .tower { --glyph: #0e1a2e; }
  .day .mark { --glyph: #2c4064; }
  .ch {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    font-size: 0; /* the headline gradient is clipped to the text, and it paints a clipped letter anyway */
  }

  /* One quiet button, eight seconds after load. It flies the camera down to the street to walk, and back up. */
  .hint {
    position: absolute;
    z-index: 3;
    left: 50%;
    bottom: 1.75rem;
    transform: translateX(-50%);
    padding: 0.65rem 1.25rem;
    border: 1px solid color-mix(in oklab, var(--ink) 22%, transparent);
    border-radius: 999px;
    background: rgb(10 16 30 / 0.7);
    backdrop-filter: blur(10px);
    color: #eef3fb;
    font: 500 0.875rem/1 var(--fc-font-system);
    letter-spacing: 0.01em;
    cursor: pointer;
    animation: rise 700ms cubic-bezier(0.23, 1, 0.32, 1) both;
    transition: background 150ms ease-out, border-color 150ms ease-out;
  }
  .day .hint { background: rgb(255 255 255 / 0.72); color: #0d1726; border-color: rgb(13 23 38 / 0.25); }
  .hint:hover { background: rgb(30 44 72 / 0.85); }
  .day .hint:hover { background: rgb(255 255 255 / 0.92); }
  .hint:active { transform: translateX(-50%) scale(0.97); }
  .hint:focus-visible { outline: 2px solid var(--amber); outline-offset: 3px; }
  @keyframes rise {
    from { opacity: 0; transform: translateX(-50%) translateY(10px); }
  }

  @keyframes lift {
    from { opacity: 0; transform: translateY(18px); filter: blur(8px); }
  }

  /* Windows high contrast removes backgrounds, so text painted by a clipped gradient would vanish. */
  @media (forced-colors: active) {
    h1 { background: none; color: CanvasText; }
    .halo, .veil { display: none; }
  }

  @media (forced-colors: active) {
    .swap svg, .tower .lit { fill: CanvasText; }
  }

  @media (prefers-reduced-motion: reduce) {
    h1, .hint { animation: none; }
    .scene, .halo, .sky, .veil, .hint, .hero { transition: none; }
  }
</style>
