/** Sen's words, exactly as in the agreed spec (copy IDs W1, P2… in the keys). */
export const COPY = {
  W1: (name: string) => `Hi ${name}, I'm Sen. Tell me what you spent and I'll add it to the family's month.`,
  W2: 'Write one spend on each line, like this:',
  W3: 'Nothing is saved until you tap Save.',
  W4: 'Tell me what you spent. One per line, or a screenshot.',
  P1: (n: number) => (n === 1 ? 'Found 1 spend. Check it, then save.' : `Found ${n} spends. Check them, then save.`),
  /** NH2: some rows started skipped as possible duplicates. */
  P7: (n: number, skipped: number) =>
    `Found ${n} spend${n === 1 ? '' : 's'}. ${skipped} look${skipped === 1 ? 's' : ''} already saved, so I skipped ${skipped === 1 ? 'it' : 'them'}.`,
  P2: (n: number) => (n === 1 ? 'Found 1 spend. Check it, then save.' : `Found ${n} spends. Check the amber ones, then save.`),
  P3: (payee: string) => (payee ? `Found a payment to ${payee}. Check it, then save.` : 'Found a payment. Check it, then save.'),
  P5: (line: string) => `I didn't get this line: ${line}.`,
  R1: 'Reading your screenshot…',
  R2: 'Still reading…',
  S1: (n: number, total: string) => `Listo! ${n} spend${n === 1 ? '' : 's'} saved, ${total}.`,
  S4: (cat: string) => `Added ${cat} for the family.`,
  U1: 'Undone. Nothing from this list is saved.',
  X2: 'All removed. Nothing was saved.',
  E1: "I can't reach the internet right now. Your screenshot is still here. Tap Retry when you're back online.",
  E2: "Couldn't save. Nothing was saved. Try again.",
  E3: "I couldn't find a payment in this picture. Try a screenshot of the payment screen, or type it, like Coffee - 488.",
  E4: (status: 'Failed' | 'Pending') => `This payment says ${status}. I won't add it. If money did leave your account, type it in.`,
  E5: 'This is money you received, not a spend. Use Add to record money in.',
  E6: "I can see a payment but can't read the amount clearly. Type the amount and I'll fill in the rest.",
  E7: "Reading screenshots isn't switched on yet. You can type it instead, like Coffee - 488.",
  E8: "I've read a lot of screenshots today. Please type this one, like Coffee - 488.",
  E9: 'That took too long.',
  /** OpenAI failed (not the picture's fault). Shown with [Try again]; doesn't count toward the daily limit. */
  E13: "I couldn't read it right now. Try again, or type it, like Coffee - 488.",
  E10: "I didn't find an amount. Write it like Coffee - 488.",
  E11: "That's a long list. Send up to 30 spends at a time.",
  E12: 'I can read one payment per screenshot. Try a screenshot of a single payment.',
  Q0: "I can't answer questions yet. That's coming soon. For now, the Month tab shows where the money went.",
  UNDO_FAILED: 'Couldn’t undo. Try again.',
} as const;

export const EXAMPLES = ['Coffee - 488', 'Sabzi 450 cash', 'Auto 120 yesterday'];
/** The phone stops waiting for a screenshot after this long (the server gives up at 18 s). */
export const READ_TIMEOUT_MS = 20_000;
/** "Still reading…" after this long. */
export const SLOW_READ_MS = 6_000;

