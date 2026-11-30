/**
 * The JSON messages two sessions exchange during a match, alongside the binary frames in
 * `codec.ts`: `next` (ready for the next game), `claim` (a win by claim), `concede` (the answer to
 * a claim made before the sender had finished, yielded or claimed: the claim stands) and `away`
 * (the sender's tab was hidden or shown). Each carries the index of the game it was sent in, and arrives with
 * `from`, the sender's peer id, added by the room.
 */
import { MAX_PEER_ID } from '@arcade/api/protocol';
import { z } from 'zod';

/** Why a claim wins: the opponent's tab stayed hidden, or nothing was heard from them. */
export type ClaimReason = 'away' | 'silent';

/** A message as a session sends it; the room adds `from` on the way. */
export type OutgoingMessage =
  | { type: 'next'; game: number }
  | { type: 'claim'; game: number; reason: ClaimReason }
  | { type: 'concede'; game: number }
  | { type: 'away'; game: number; away: boolean };

/** A message as the other session receives it. */
export type SessionMessage = OutgoingMessage & { from: number };

/** The `type` of every session message, so a router can tell them from lobby messages. */
export const SESSION_MESSAGE_TYPES: readonly SessionMessage['type'][] = ['next', 'claim', 'concede', 'away'];

const Game = z.number().int().min(0).max(0xffff);
const From = z.number().int().min(1).max(MAX_PEER_ID);

const MessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('next'), game: Game, from: From }),
  z.strictObject({ type: z.literal('claim'), game: Game, reason: z.enum(['away', 'silent']), from: From }),
  z.strictObject({ type: z.literal('concede'), game: Game, from: From }),
  z.strictObject({ type: z.literal('away'), game: Game, away: z.boolean(), from: From }),
]);

/** What a received message is checked against. */
export interface MessageContext {
  /** The game the receiving session is in. */
  game: number;
  /** The opponent's peer id. */
  from: number;
}

/**
 * A relayed message from the opponent, or null when it has extra or missing fields, comes from
 * another peer, or is a `next`, `claim` or `concede` for a game other than the current one. `away` is taken
 * for any game, since it reports the tab and a show can arrive just after a game starts.
 */
export function parseSessionMessage(message: unknown, context: MessageContext): SessionMessage | null {
  const parsed = MessageSchema.safeParse(message);
  if (!parsed.success || parsed.data.from !== context.from) return null;
  if (parsed.data.type !== 'away' && parsed.data.game !== context.game) return null;
  return parsed.data;
}
