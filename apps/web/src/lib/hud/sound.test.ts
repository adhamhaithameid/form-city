import { afterEach, expect, test, vi } from 'vitest';
import { createSound } from './sound';

const calls: string[] = [];
class Param { value = 0; linearRampToValueAtTime(v: number) { calls.push(`ramp ${v}`); } exponentialRampToValueAtTime() {} }
class Node { gain = new Param(); frequency = new Param(); connect<T>(to: T) { return to; } start() { calls.push('start'); } stop() {} }
class Context {
  state = 'running'; sampleRate = 10; currentTime = 0; destination = {};
  constructor() { calls.push('open'); }
  createBuffer(_: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  resume() { calls.push('resume'); } suspend() { calls.push('suspend'); } close() { calls.push('close'); }
}
afterEach(() => { vi.unstubAllGlobals(); calls.length = 0; });

test('no sound before the user turns it on; one player after that; quieter at night', () => {
  vi.stubGlobal('AudioContext', Context);
  for (const n of ['AudioBufferSourceNode', 'BiquadFilterNode', 'GainNode', 'OscillatorNode']) vi.stubGlobal(n, Node);
  const s = createSound();
  s.set(false, false);
  s.click();
  s.close();
  expect(calls).toEqual([]);
  s.set(true, false);
  expect(calls).toEqual(['open', 'start', 'resume', 'ramp 0.09', 'ramp 620']);
  calls.length = 0;
  s.set(true, true);
  expect(calls).toEqual(['resume', 'ramp 0.05', 'ramp 260']);
  calls.length = 0;
  s.click();
  s.set(false, true);
  s.close();
  expect(calls).toEqual(['start', 'suspend', 'close']);
});
