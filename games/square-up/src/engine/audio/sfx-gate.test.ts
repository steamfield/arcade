import { describe, expect, it } from 'vitest';
import { createSfxGate } from './sfx-gate.ts';

describe('sfx gate', () => {
  it('drops the same event type inside 30 ms and lets it through after', () => {
    const gate = createSfxGate();
    expect([0, 0.01, 0.029, 0.031].map((t) => gate.allow('piece.moved', t))).toEqual([true, false, false, true]);
  });

  it('measures the window from the last sound that played, not the last one dropped', () => {
    const gate = createSfxGate();
    gate.allow('piece.moved', 0);
    gate.allow('piece.moved', 0.02);
    expect(gate.allow('piece.moved', 0.031)).toBe(true);
  });

  it('treats different event types separately', () => {
    const gate = createSfxGate();
    gate.allow('piece.moved', 0);
    expect(gate.allow('piece.rotated', 0.001)).toBe(true);
  });
});
