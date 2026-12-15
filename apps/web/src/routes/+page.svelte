<script lang="ts">
  import { Canvas } from '@threlte/core';
  import City from '../lib/city/City.svelte';
  import { sampleCity } from '../lib/sample';

  const city = sampleCity();
  const units = city.buildings.reduce((n, b) => n + b.units.length, 0);
</script>

<main class="h-screen w-screen">
  <Canvas>
    <City {city} />
  </Canvas>
  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary">
    Sample city: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
  </p>
</main>
