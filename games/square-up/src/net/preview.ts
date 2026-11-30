/** A short printable form of a received value, for the warning about a message that was dropped. */

/** At most this much of a message goes into its warning. */
const PREVIEW_CHARS = 80;

/** A short, printable form of whatever arrived, for a warning; never throws, whatever the value. */
export function preview(message: unknown): string {
  try {
    return (JSON.stringify(message) ?? String(message)).slice(0, PREVIEW_CHARS);
  } catch {
    // A cycle, a BigInt or a hostile toString: the type is all a warning needs.
    return `a value of type ${typeof message}`;
  }
}
