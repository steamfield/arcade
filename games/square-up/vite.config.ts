import { defineGameConfig } from '@arcade/config/vite';

/**
 * The CPU ladder checks play dozens of whole matches each, so they run in their own `handicap`
 * project (`pnpm test:handicap`, `@handicap`) and the default run keeps to the fast tests.
 */
const LADDER_CHECKS = 'src/logic/handicap/*.slow.test.ts';

/** One check plays 30 to 40 matches; on a busy machine that is well past Vitest's 5 s default. */
const LADDER_TIMEOUT_MS = 180_000;

export default defineGameConfig(
  import.meta.url,
  {},
  { slowTests: { project: 'handicap', include: [LADDER_CHECKS], testTimeout: LADDER_TIMEOUT_MS } },
);
