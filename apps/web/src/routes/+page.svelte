<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description =
    'Form City turns the results of a Google Forms survey, a CSV file, or pasted cells into a city you can explore. Each question is a building. It is under construction.';

  let canvas = $state<HTMLCanvasElement>();
  let halo = $state<HTMLDivElement>();
  let ring = $state<HTMLDivElement>();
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
            if (ring) {
              ring.style.transform = halo.style.transform;
              ring.style.setProperty('--r', `${r.toFixed(1)}px`);
              ring.style.setProperty('--v', visible.toFixed(2));
              ring.style.visibility = shown ? 'visible' : 'hidden';
            }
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
  <div class="ring" bind:this={ring} aria-hidden="true"></div>
  <canvas class="scene" bind:this={canvas} aria-hidden="true" data-testid="scene"></canvas>
  <div class="veil" aria-hidden="true"></div>

  <main id="main" tabindex="-1" class="hero" data-hydrated="true">
    <p class="sub" data-testid="status">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="currentColor">
        <rect x="1" y="9" width="5" height="10" rx="0.6" />
        <rect x="7.5" y="2" width="5" height="17" rx="0.6" />
        <rect x="14" y="6" width="5" height="13" rx="0.6" />
      </svg>
      Form City is opening soon.
    </p>
    <h1>Something big is being built.</h1>
  </main>

  <nav class="links" aria-label="Site">
    <a href={resolve('/app')}>Open the app</a>
    <a href={resolve('/changelog')}>What's new</a>
    <a href="https://github.com/adhamhaithameid/form-city" rel="noopener">GitHub</a>
  </nav>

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
    left: calc(var(--r, 40px) * -10);
    top: calc(var(--r, 40px) * -10);
    width: calc(var(--r, 40px) * 20);
    height: calc(var(--r, 40px) * 20);
    background: radial-gradient(closest-side, rgb(255 250 230 / 0.85), rgb(255 236 190 / 0.35) 22%, rgb(255 255 255 / 0.08) 55%, transparent 100%);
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

  /* In daylight the sun is white on a pale sky. A thin ring keeps it readable. It sits outside the halo, which blends with screen and would wash it out. */
  .ring {
    z-index: 1;
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 1400ms ease;
  }
  .ring::before {
    content: '';
    position: absolute;
    left: calc(var(--r, 40px) * -1.22);
    top: calc(var(--r, 40px) * -1.22);
    width: calc(var(--r, 40px) * 2.44);
    height: calc(var(--r, 40px) * 2.44);
    box-sizing: border-box;
    border-radius: 50%;
    border: 2px solid rgb(255 176 64 / 0.95);
    box-shadow: 0 0 calc(var(--r, 40px) * 0.4) rgb(255 190 90 / 0.6), inset 0 0 calc(var(--r, 40px) * 0.3) rgb(255 190 90 / 0.35);
  }
  .day.ready .ring { opacity: var(--v, 1); transition-duration: 400ms; }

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
  .day .veil { background: linear-gradient(160deg, rgb(235 242 250 / 0.7) 0%, rgb(235 242 250 / 0.3) 32%, transparent 55%); }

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

  .sub {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin: 0 0 1.25rem;
    font-size: clamp(1rem, 1.6vw, 1.25rem);
    font-weight: 500;
    letter-spacing: -0.005em;
    color: var(--soft);
    animation: lift 1100ms cubic-bezier(0.23, 1, 0.32, 1) 900ms both;
  }
  .sub svg {
    flex: none;
    width: 1.15em;
    height: 1.15em;
    color: var(--amber);
    filter: drop-shadow(0 0 0.5rem color-mix(in oklab, var(--amber) 55%, transparent));
  }

  /* Three small links, so the page leads somewhere. They stay readable over the lit city and over the day sky. */
  .links {
    position: absolute;
    z-index: 3;
    left: 50%;
    bottom: 0.75rem;
    transform: translateX(-50%);
    display: flex;
    gap: 0.125rem;
    padding: 0 0.375rem;
    border-radius: 999px;
    background: rgb(10 16 30 / 0.62);
    backdrop-filter: blur(10px);
    font: 500 0.8125rem/1 var(--fc-font-system);
    transition: opacity 600ms ease, background 1200ms ease;
  }
  .day .links { background: rgb(255 255 255 / 0.7); }
  .links a {
    padding: 0.75rem 0.75rem; /* a tap target of about 44px */
    color: #eef3fb;
    text-decoration: none;
    opacity: 0.85;
    transition: opacity 150ms ease-out;
  }
  .day .links a { color: #0d1726; }
  .links a:hover { opacity: 1; text-decoration: underline; text-underline-offset: 0.25em; }
  .links a:focus-visible { opacity: 1; outline: 2px solid var(--amber); outline-offset: 2px; border-radius: 4px; }
  .travelled .links { opacity: 0.7; }

  /* One quiet button, eight seconds after load. It flies the camera down to the street to walk, and back up. */
  .hint {
    position: absolute;
    z-index: 3;
    left: 50%;
    bottom: 4.25rem;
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

  @media (prefers-reduced-motion: reduce) {
    h1, .sub, .hint { animation: none; }
    .scene, .halo, .ring, .sky, .veil, .hint, .hero, .links, .links a { transition: none; }
  }
</style>
