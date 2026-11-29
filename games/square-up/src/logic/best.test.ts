import { describe, expect, it } from 'vitest';
import { type RunResult, recordBest } from './best.ts';
import { NEW_GAME, type SaveData } from './save.ts';

const result = (overrides: Partial<RunResult> = {}): RunResult => ({
  difficulty: 'fly',
  level: 9,
  score: 12_000,
  triangles: 40,
  bestChain: 3,
  ticks: 3600,
  ...overrides,
});

const saveWithBest = (score: number, level: number): SaveData => ({
  ...NEW_GAME,
  solo: { best: { fly: { score, level } } },
});

describe('recordBest', () => {
  it('does not call a first run that scored nothing a best', () => {
    const { isBest } = recordBest(NEW_GAME, result({ score: 0 }));
    expect(isBest).toBe(false);
  });

  it('counts a first result as a best', () => {
    const { save, isBest } = recordBest(NEW_GAME, result());
    expect(isBest).toBe(true);
    expect(save.solo.best).toEqual({ fly: { score: 12_000, level: 9 } });
  });

  it('keeps the saved level when a higher score comes from a lower level', () => {
    const { save, isBest } = recordBest(saveWithBest(5000, 12), result({ score: 8000, level: 9 }));
    expect(isBest).toBe(true);
    expect(save.solo.best.fly).toEqual({ score: 8000, level: 12 });
  });

  it('raises only the level when the score is lower but the level is higher', () => {
    const { save, isBest } = recordBest(saveWithBest(20_000, 5), result({ score: 12_000, level: 9 }));
    expect(isBest).toBe(false);
    expect(save.solo.best.fly).toEqual({ score: 20_000, level: 9 });
  });

  it('does not call a tied score a new best', () => {
    const { save, isBest } = recordBest(saveWithBest(12_000, 9), result());
    expect(isBest).toBe(false);
    expect(save.solo.best.fly).toEqual({ score: 12_000, level: 9 });
  });

  it('leaves other difficulties and settings untouched', () => {
    const before: SaveData = {
      ...NEW_GAME,
      solo: { best: { chill: { score: 900, level: 3 } } },
    };
    const { save } = recordBest(before, result());
    expect(save.solo.best.chill).toEqual({ score: 900, level: 3 });
    expect(save.settings).toEqual(NEW_GAME.settings);
  });

  it('does not mutate the input save', () => {
    const before = saveWithBest(5000, 5);
    const snapshot = structuredClone(before);
    recordBest(before, result());
    expect(before).toEqual(snapshot);
  });
});
