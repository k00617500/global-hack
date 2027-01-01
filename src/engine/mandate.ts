import { interpret, type Mandate } from './interpret.ts';
import type { LogEntry } from './types.ts';

export type InstructionEntry = Extract<LogEntry, { kind: 'instruction' }>;

/** Before any message arrives, the authority is the original one. */
const ORIGINAL: Mandate = { goal: 'keep', conditions: ['Print one batch of 80 red posters'] };

/** The message the producer sent last, which is not always the one that arrived last. */
export function latestInstruction(log: readonly LogEntry[]): InstructionEntry | null {
  return log.reduce<InstructionEntry | null>(
    (latest, entry) =>
      entry.kind === 'instruction' && (latest === null || entry.sentAt >= latest.sentAt) ? entry : latest,
    null,
  );
}

export function currentMandate(log: readonly LogEntry[]): Mandate {
  const instruction = latestInstruction(log);
  return instruction ? interpret(instruction.text) : ORIGINAL;
}
