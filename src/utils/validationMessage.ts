/**
 * §263 — the wallets API answers a schema failure with zod's own sentence, e.g.
 * `Too small: expected string to have exactly 3 characters` for an empty
 * currency. That text is a developer diagnostic: it names no field, and it reads
 * as broken English in a dialog. Anything shaped like a validator issue is
 * replaced by the host dialog's own plain-language copy before it reaches the
 * screen.
 *
 * Messages the server writes by hand ("taxes cannot exceed the gross amount")
 * do not match and are passed through unchanged — they are already readable.
 */
const RAW_VALIDATOR_MESSAGE =
  /^(Too small|Too big|Invalid date|Invalid string|Invalid number|Invalid enum value|Invalid input|Received [A-Za-z]+, expected [A-Za-z]+|Expected [A-Za-z]+, received [A-Za-z]+|Unrecognized key)/i

export function isRawValidatorMessage(message: string): boolean {
  return RAW_VALIDATOR_MESSAGE.test(message.trim())
}
