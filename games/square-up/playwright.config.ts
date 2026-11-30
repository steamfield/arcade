import { gamePlaywrightConfig } from '@arcade/testing/playwright';

/**
 * The shared game config, plus the room service for the online tests. Against the dev server (the
 * default) it starts the API Worker on a free port in `ARCADE_API_PORT_SQUARE_UP`, where the
 * game's Vite config proxies `/api`. Against a production build (`arcade smoke`) the site already
 * forwards `/api`, so nothing is added.
 */

/** Spec files named on the command line; none means every spec runs. */
const namedSpecs = process.argv.filter((arg) => arg.includes('.spec'));

/** The Worker only takes seconds to start, but a run that names specs and leaves out online's skips it. */
const needsApi = namedSpecs.length === 0 || namedSpecs.some((arg) => arg.includes('online'));

// `arcade smoke` runs tests/online.spec.ts on desktop too, on purpose: two browsers against the real build and Worker.
export default await gamePlaywrightConfig(import.meta.url, {
  extraWebServers: needsApi
    ? [
        {
          portVar: 'ARCADE_API_PORT_SQUARE_UP',
          command: (port) =>
            `pnpm exec wrangler dev --config ../../apps/api/wrangler.jsonc --port ${port} --ip 127.0.0.1 --log-level error`,
          env: { WRANGLER_SEND_METRICS: 'false' },
        },
      ]
    : [],
});
