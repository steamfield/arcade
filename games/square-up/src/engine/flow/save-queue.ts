/**
 * Writes saves one at a time in the order asked for, so a slow older write can't land after a
 * newer one, and turns every outcome into a callback. A failed write never rejects: play goes on
 * with the data in memory and the player keeps it for the session.
 */
import type { Logger } from '@arcade/core';
import type { SaveStore } from '@arcade/save';
import type { SaveData } from '../../logic/save.ts';

/** The one save slot the game uses. */
export const SAVE_SLOT = 'main';

/** Where a write's outcome goes. */
export interface SaveOutcomes {
  written(): void;
  failed(reason: string): void;
}

/** A queue of writes to one store. */
export class SaveQueue {
  private readonly store: SaveStore<SaveData>;
  private readonly outcomes: SaveOutcomes;
  private readonly log: Logger;
  /** Writes asked for and not yet settled. */
  private pending = 0;
  /** Where the queue ends: each write starts once the one before it has settled. */
  private tail: Promise<void> = Promise.resolve();

  constructor(store: SaveStore<SaveData>, outcomes: SaveOutcomes, log: Logger) {
    this.store = store;
    this.outcomes = outcomes;
    this.log = log;
  }

  /** True while any write is queued or running. */
  get saving(): boolean {
    return this.pending > 0;
  }

  /**
   * Queues a write of `data`. A write that fails, whether the store reports it or throws, is
   * warned about and reported through `failed`; the returned promise never rejects.
   */
  write(data: SaveData): Promise<void> {
    this.pending++;
    this.tail = this.tail.then(() => this.run(data));
    return this.tail;
  }

  private async run(data: SaveData): Promise<void> {
    try {
      const outcome = await this.store.save(SAVE_SLOT, data);
      if (outcome.ok) this.outcomes.written();
      else this.fail(outcome.reason);
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error));
    } finally {
      this.pending--;
    }
  }

  private fail(reason: string): void {
    this.log.warn(`progress not saved: ${reason}`);
    this.outcomes.failed(reason);
  }
}
