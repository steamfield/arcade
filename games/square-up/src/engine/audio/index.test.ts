import type { GameContext } from '@arcade/shell';
import { describe, expect, it } from 'vitest';
import { createAudio, SILENT } from './index.ts';

describe('createAudio without WebAudio', () => {
  it('returns the silent port and reports once, without a fatal banner', () => {
    const reports: { source: string; fatal: boolean | undefined }[] = [];
    const ctx = {
      reportError: (source: string, _error: unknown, options?: { fatal?: boolean }) =>
        reports.push({ source, fatal: options?.fatal }),
    } as unknown as GameContext;

    const audio = createAudio(ctx, { track: 'a', sound: true });

    expect(audio).toBe(SILENT);
    expect(reports).toEqual([{ source: 'audio', fatal: false }]);
  });
});
