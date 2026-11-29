import type { Migrations } from '@arcade/core';
import { z } from 'zod';
import { DIFFICULTY_IDS } from './difficulty.ts';

/**
 * Save format. To change it: bump SAVE_VERSION, add migrations[old] that
 * upgrades old → old+1, and commit a fixture tests/fixtures/save-v<old>.json
 * captured from the old code. The fixture test proves every old save still loads.
 */
export const SAVE_VERSION = 1;

const DifficultyIdSchema = z.enum(DIFFICULTY_IDS);

/** A player's choices, kept between visits. */
export const SettingsSchema = z.object({
  pace: z.enum(['classic', 'modern']),
  /** Show where the pair will land. */
  ghost: z.boolean(),
  /** The music track, or off. */
  track: z.enum(['a', 'b', 'off']),
  /** Sound effects on. */
  sound: z.boolean(),
  reducedMotion: z.boolean(),
  highContrast: z.boolean(),
  /** The difficulty last played solo. */
  difficulty: DifficultyIdSchema,
  /** The first-board tutorial has been shown. */
  tutorialSeen: z.boolean(),
});

/** The best solo result at one difficulty. */
export const BestSchema = z.object({
  score: z.number().int().nonnegative(),
  /** The highest level reached. */
  level: z.number().int().nonnegative(),
});

export const SaveSchema = z.object({
  settings: SettingsSchema,
  solo: z.object({
    /** Best result per difficulty; a difficulty never played has no entry. */
    best: z.partialRecord(DifficultyIdSchema, BestSchema),
  }),
});

export type Settings = z.infer<typeof SettingsSchema>;
export type Best = z.infer<typeof BestSchema>;
export type SaveData = z.infer<typeof SaveSchema>;

export const migrations: Migrations = {};

/** The save a first-time player starts from. */
export const NEW_GAME: SaveData = {
  settings: {
    pace: 'classic',
    ghost: true,
    track: 'a',
    sound: true,
    reducedMotion: false,
    highContrast: false,
    difficulty: 'chill',
    tutorialSeen: false,
  },
  solo: { best: {} },
};
