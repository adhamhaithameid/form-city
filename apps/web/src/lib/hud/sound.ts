/** Quiet city sound made in the browser: soft air, more by day, and a small click for a selection. No sound files. */
export function createSound() {
  let ctx: AudioContext | null = null;
  let air: GainNode | null = null;
  let tone: BiquadFilterNode | null = null;
  return {
    /** Must start from a click, or the browser keeps it silent. */
    set(on: boolean, night: boolean) {
      if (!on) {
        void ctx?.suspend();
        return;
      }
      if (!ctx) {
        ctx = new AudioContext();
        // Two seconds of brown noise in a loop: a far street.
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let v = 0;
        for (let i = 0; i < data.length; i++) data[i] = (v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02) * 3.2;
        const source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
        tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500 });
        air = new GainNode(ctx, { gain: 0 });
        source.connect(tone).connect(air).connect(ctx.destination);
        source.start();
      }
      void ctx.resume();
      air?.gain.linearRampToValueAtTime(night ? 0.05 : 0.09, ctx.currentTime + 1);
      tone?.frequency.linearRampToValueAtTime(night ? 260 : 620, ctx.currentTime + 1);
    },
    click() {
      if (!ctx || ctx.state !== 'running') return;
      const osc = new OscillatorNode(ctx, { type: 'sine', frequency: 520 });
      const gain = new GainNode(ctx, { gain: 0.06 });
      osc.connect(gain).connect(ctx.destination);
      osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.09);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    },
    close: () => void ctx?.close()
  };
}
