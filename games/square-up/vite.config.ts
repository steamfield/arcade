import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineGameConfig } from '@arcade/config/vite';

/**
 * The CPU ladder checks play dozens of whole matches each, so they run in their own `handicap`
 * project (`pnpm test:handicap`, `@handicap`) and the default run keeps to the fast tests.
 */
const LADDER_CHECKS = 'src/logic/handicap/*.slow.test.ts';

/** One check plays 30 to 40 matches; on a busy machine that is well past Vitest's 5 s default. */
const LADDER_TIMEOUT_MS = 180_000;

/** Where the room service listens in development: `pnpm --filter @arcade/api dev`, or the port a test run picked. */
const API_ORIGIN = `http://127.0.0.1:${process.env.ARCADE_API_PORT_SQUARE_UP ?? '8788'}`;

/**
 * The folders whose code both browsers in an online match must share, relative to this file: the
 * rules, the core helpers they use, and the net modules that decide what a browser sends and how it
 * reads the other's frames. Every non-test `.ts` file under them counts, tracked or not, so a new
 * file is hashed without anyone listing it.
 */
const SIMULATION_FOLDERS = ['src/logic', '../../packages/core/src', 'src/net'];

/**
 * Paths under `SIMULATION_FOLDERS` left out on purpose, each with its reason. A path ending in `/`
 * leaves out the whole folder. Test files are always left out.
 */
const NOT_SIMULATION: Record<string, string> = {
  'src/net/client.ts': 'the flow around a match (rooms, joining, leaving), not what a match steps',
  'src/net/transport/': 'how messages travel (WebSocket, in-memory), which browsers may differ in',
};

/** Whether `path` (relative to this file) is a test or one of `NOT_SIMULATION`'s exclusions. */
function leftOut(path: string): boolean {
  if (path.endsWith('.test.ts')) return true;
  return Object.keys(NOT_SIMULATION).some((excluded) =>
    excluded.endsWith('/') ? path.startsWith(excluded) : path === excluded,
  );
}

/** The simulation `.ts` files under `folder`, sorted, as paths relative to `root`. */
function sourceFilesUnder(root: string, folder: string): string[] {
  // POSIX separators, so the id (and the exclusions) are the same on every OS.
  return readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(sep).join('/'))
    .filter((file) => file.endsWith('.ts'))
    .sort()
    .map((file) => `${folder}/${file}`)
    .filter((path) => !leftOut(path));
}

/**
 * Identifies the simulation code in this build: `sq-` and 12 hex characters of a hash of every
 * simulation file by path and content (with \r\n read as \n, so a Windows checkout agrees, and a
 * \0 after each path and each file, so no two file sets hash alike). The room refuses a browser whose id differs from the
 * others', which also keeps another game's page (Rush Racers shares the room codes) out.
 */
function simulationBuildId(): string {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const hash = createHash('sha256');
  for (const folder of SIMULATION_FOLDERS) {
    for (const path of sourceFilesUnder(root, folder)) {
      hash
        .update(path)
        .update('\0')
        .update(readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n'))
        .update('\0');
    }
  }
  return `sq-${hash.digest('hex').slice(0, 12)}`;
}

export default defineGameConfig(
  import.meta.url,
  {
    define: { __BUILD_ID__: JSON.stringify(simulationBuildId()) },
    // Room requests go to the API Worker, as the site Worker's service binding sends them in production.
    server: { proxy: { '/api': { target: API_ORIGIN, ws: true } } },
  },
  { slowTests: { project: 'handicap', include: [LADDER_CHECKS], testTimeout: LADDER_TIMEOUT_MS } },
);
