<script lang="ts">
  import { useTask, useThrelte } from '@threlte/core';

  let { calls = $bindable(0) }: { calls?: number } = $props();
  const { renderer } = useThrelte();
  // Reads the last frame. autoInvalidate off: this must not keep the render loop running.
  useTask(() => (calls = renderer.info.render.calls), { autoInvalidate: false });
</script>
