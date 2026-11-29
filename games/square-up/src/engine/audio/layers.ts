/**
 * Decides which music layers play, from how the match is going. The decision for a bar is made
 * once, when the bar is first scheduled, so layers only ever change on a bar line.
 */
import { BASE_LAYERS, type Layer } from './song-types.ts';

/** `danger` above this brings in the tension layer. */
export const TENSION_DANGER = 0.6;
/** The lead stays in for this many bars after the last chain of 2 or more. */
export const LEAD_HOLD_BARS = 2;
const LEAD_MIN_CHAIN = 2;

/** Tracks the match's intensity and answers which layers a bar plays. */
export interface LayerPlan {
  /** Records the chain and danger seen at `beat` (beats from the track's start). */
  observe(beat: number, chain: number, danger: number): void;
  /** The layers for the bar starting at `barStartBeat`; repeated calls for the same bar agree. */
  layersForBar(bar: number, barStartBeat: number): readonly Layer[];
}

/** A plan with nothing observed yet: base layers only. */
export function createLayerPlan(beatsPerBar: number): LayerPlan {
  let lastChainBeat: number | null = null;
  let danger = 0;
  let decided: { bar: number; layers: readonly Layer[] } | null = null;

  return {
    observe(beat, chain, nextDanger) {
      if (chain >= LEAD_MIN_CHAIN) lastChainBeat = beat;
      danger = nextDanger;
    },
    layersForBar(bar, barStartBeat) {
      if (decided?.bar === bar) return decided.layers;
      const layers: Layer[] = [...BASE_LAYERS];
      const chainWindowStart = barStartBeat - LEAD_HOLD_BARS * beatsPerBar;
      if (lastChainBeat !== null && lastChainBeat >= chainWindowStart) layers.push('lead');
      if (danger > TENSION_DANGER) layers.push('tension');
      decided = { bar, layers };
      return layers;
    },
  };
}
