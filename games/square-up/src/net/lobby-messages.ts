/**
 * The JSON a room's peers send each other outside a match: each peer's pick and readiness, the
 * host's start and a peer's end. Every schema is strict, so a message with a stray or missing
 * field is dropped rather than half understood. The room relays them with `from` added; the room's
 * own types (`welcome`, `joined`, `left`, `phase`) and `kick` never appear here. Messages of any
 * other type are the match session's and are passed to it untouched.
 */
import { MAX_PEER_ID, StartRelaySchema } from '@arcade/api/protocol';
import { z } from 'zod';
import { DIFFICULTY_IDS } from '../logic/difficulty.ts';

/** The types this module owns; any other relayed type belongs to the session. */
export const LOBBY_MESSAGE_TYPES = ['lobby', 'start', 'end'] as const;

/** The slowest round trip a lobby message carries, in milliseconds. */
export const MAX_PING_MS = 9999;

const DifficultyField = z.enum(DIFFICULTY_IDS);
const PaceField = z.enum(['classic', 'modern']);
const PeerField = z.number().int().min(1).max(MAX_PEER_ID);
const SeatField = z.union([z.literal(0), z.literal(1)]);

/**
 * A peer's entry in the room, re-sent whenever it changes and whenever someone joins. Only the
 * host's carries `pace` and `evenItOut`; the others' are ignored.
 */
export const LobbySchema = z.strictObject({
  type: z.literal('lobby'),
  pick: DifficultyField,
  ready: z.boolean(),
  ping: z.number().int().min(0).max(MAX_PING_MS).nullable(),
  pace: PaceField.optional(),
  evenItOut: z.boolean().optional(),
});
export type LobbyMessage = z.infer<typeof LobbySchema>;

/**
 * The host's start: `slots` maps each player's peer id (as a string, as the room reads it) to its
 * seat, the host at 0. It extends the room's own check of a start, so the room accepts what this
 * accepts.
 */
export const StartSchema = StartRelaySchema.extend({
  slots: z.record(z.string().regex(/^[1-9]\d{0,2}$/), SeatField),
  seed: z.number().int().min(0).max(0xffffffff),
  pace: PaceField,
  evenItOut: z.boolean(),
  /** Each seat's difficulty for the first game, by seat. */
  picks: z.tuple([DifficultyField, DifficultyField]),
})
  .strict()
  .refine((start) => Object.values(start.slots).sort().join() === '0,1', {
    message: 'slots must name exactly two peers, one at seat 0 and one at seat 1',
  });
export type StartMessage = z.infer<typeof StartSchema>;

/** A peer is done with the match; the room returns to the lobby once every player has sent it. */
export const EndSchema = z.strictObject({ type: z.literal('end') });
export type EndMessage = z.infer<typeof EndSchema>;

/** What a peer receives of the lobby's three types: the message with the sender's id. */
export const RelayedLobbyMessageSchema = z.discriminatedUnion('type', [
  LobbySchema.extend({ from: PeerField }),
  StartSchema.safeExtend({ from: PeerField }),
  EndSchema.extend({ from: PeerField }),
]);
export type RelayedLobbyMessage = z.infer<typeof RelayedLobbyMessageSchema>;

/** Whether a relayed message's `type` is one of the lobby's, as opposed to the session's. */
export function isLobbyMessageType(type: unknown): boolean {
  return (LOBBY_MESSAGE_TYPES as readonly unknown[]).includes(type);
}
