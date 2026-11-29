import { describe, expect, it } from 'vitest';
import { createLayerPlan } from './layers.ts';

const BEATS_PER_BAR = 4;
const barStart = (bar: number) => bar * BEATS_PER_BAR;

describe('layer plan', () => {
  it('plays only drums, bass and stabs when nothing is happening', () => {
    const plan = createLayerPlan(BEATS_PER_BAR);
    expect(plan.layersForBar(0, barStart(0))).toEqual(['drums', 'bass', 'stabs']);
  });

  it('brings the lead in on the next bar line after a chain of 2, and holds it two bars', () => {
    const plan = createLayerPlan(BEATS_PER_BAR);
    plan.layersForBar(0, barStart(0));
    plan.observe(2, 2, 0);
    expect(plan.layersForBar(0, barStart(0))).not.toContain('lead');
    expect(plan.layersForBar(1, barStart(1))).toContain('lead');
    expect(plan.layersForBar(2, barStart(2))).toContain('lead');
    expect(plan.layersForBar(3, barStart(3))).not.toContain('lead');
  });

  it('ignores a chain of 1', () => {
    const plan = createLayerPlan(BEATS_PER_BAR);
    plan.observe(2, 1, 0);
    expect(plan.layersForBar(1, barStart(1))).not.toContain('lead');
  });

  it('adds tension above 0.6 danger and drops it once danger falls, on a bar line', () => {
    const plan = createLayerPlan(BEATS_PER_BAR);
    plan.observe(0, 0, 0.6);
    expect(plan.layersForBar(0, barStart(0))).not.toContain('tension');
    plan.observe(5, 0, 0.61);
    expect(plan.layersForBar(0, barStart(0))).not.toContain('tension');
    expect(plan.layersForBar(1, barStart(1))).toContain('tension');
    plan.observe(9, 0, 0.2);
    expect(plan.layersForBar(1, barStart(1))).toContain('tension');
    expect(plan.layersForBar(2, barStart(2))).not.toContain('tension');
  });
});
