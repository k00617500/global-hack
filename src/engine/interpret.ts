// Rule-based reading of the producer's messages. No model is called.
//
// Cancelling cannot be undone, so nothing is guessed. Every part of a message must be a
// phrase listed here. One unfamiliar part makes the whole message 'unclear', and the agent
// asks. A list of negations could never be complete; a list of accepted phrases fails safe.
//
// A message is read against what was already agreed: "thank you" changes nothing, and
// "leave it as it is" does not mean red once the producer has asked for navy.
import type { Colour, OrderRef } from './types.ts';

export type Goal = 'switch' | 'keep' | 'stop' | 'unclear';
type ClearGoal = Exclude<Goal, 'unclear'>;

export interface Mandate {
  readonly goal: Goal;
  readonly conditions: readonly string[];
  /** The last wish that was clear. */
  readonly clear: ClearGoal;
  /** The producer said this matters more than having any posters. */
  readonly acceptsMiss: boolean;
}

/** The order a message can be about: the newest one that might still print. */
export interface OrderInHand {
  readonly ref: OrderRef;
  readonly colour: Colour;
}

export const ORIGINAL_ORDER: OrderInHand = { ref: 'R17', colour: 'red' };

/** Before any message arrives, the authority is the original one. */
export const ORIGINAL_MANDATE: Mandate = {
  goal: 'keep',
  clear: 'keep',
  acceptsMiss: false,
  conditions: ['Print one batch of 80 red posters'],
};

/** What one message does, before it is set against what was already agreed. */
type Reading = Goal | 'unchanged' | 'none';

/** One part of a message. 'beside' only qualifies one of the listed goals. */
type Part =
  | ClearGoal
  | 'unchanged'
  | 'cancel-by-reference'
  | 'opener'
  | 'chatter'
  | 'unknown'
  | { readonly beside: readonly ClearGoal[] };

const STARTED = '(?:red|it) has (?:already )?(?:started|begun)';
const NOT_STARTED = "(?:red|it) (?:has not|hasn't) (?:already )?(?:started|begun)(?: yet)?";
const IN_TIME = "(?:it(?:'s| is) (?:not too late|still possible)|there(?:'s| is) (?:still )?time)";
const ACCEPTS_MISS =
  /\beven if (?:we miss(?: the)? deadline|it means no posters)\b|(?:don't|do not) care (?:about the deadline|if we miss(?: the)? deadline)/;

/** Phrases that only qualify a request. They are removed before the rest is read. */
const QUALIFIERS: readonly RegExp[] = [
  new RegExp(`\\b(?:but )?if ${STARTED},? (?:then )?keep (?:it|red)\\b`, 'g'),
  /,? (?:otherwise|else),? keep (?:it|red)\b/g,
  new RegExp(
    `(?:, )?\\b(?:but )?(?:(?:only )?if (?:you (?:still )?can|possible|${IN_TIME}|${NOT_STARTED})|unless ${STARTED})\\b`,
    'g',
  ),
  /(?:, )?\beven if (?:we miss(?: the)? deadline|it means no posters)\b/g,
  /\bwe can only afford one run\b/g,
];

const ASK = '(?:(?:can|could) you |you (?:must|should) |we (?:need|have) to |i want to |let\'s )?';
const NAVY = '(?:the )?navy(?: (?:one|ones|posters))?';

const RULES: ReadonlyArray<readonly [Part, RegExp]> = [
  [{ beside: ['switch'] }, /^(?:don't|do not) stop$/],
  [{ beside: ['switch', 'stop'] }, /^(?:don't|do not) print (?:the )?red$/],
  [{ beside: ['switch'] }, /^cancel (?:the )?red(?: order)?$/],
  [{ beside: ['stop'] }, /^no navy either$/],
  [{ beside: ['switch', 'stop'] }, /^i (?:don't|do not) care (?:about the deadline|if we miss(?: the)? deadline)$/],
  [
    'switch',
    new RegExp(
      `^(?:${ASK}(?:switch|change|go ahead|go|make|swap|use|print|order|do)(?: (?:it|them|the (?:order|posters|run|colour|color)))?(?: (?:to|with|in))? ${NAVY}|(?:i'd|i would) (?:prefer|like) ${NAVY}|i want ${NAVY}|(?:keep|stay with|stick with) (?:the )?navy(?: order)?(?: as (?:it )?is)?|navy|navy na lang|not red|switch|cancel (?:the )?red and (?:switch to|make it) navy)$`,
    ),
  ],
  [
    'keep',
    /^(?:(?:keep|stick with|stick to|stay with|go with|leave)(?: it)?(?: as)? red(?: order)?|(?:order|print) red|keep the (?:red(?: order)?|original)|red|go back to red|(?:change|switch) (?:it |navy )?back to red|(?:don't|do not) (?:switch|change)(?: (?:it|the colour|the color))? to navy|(?:don't|do not) (?:make it|go with|use|print|do|order) navy|(?:i )?(?:don't|do not) (?:want|like) navy|(?:not|no) navy|(?:huwag|wag) na navy|forget (?:the )?navy|ignore the navy idea|navy (?:is off the table|won't work)|we can't do navy)$/,
  ],
  [
    'unchanged',
    /^(?:keep(?: it)?|(?:keep|leave)(?: it| everything| the order)? (?:alone|as (?:it )?is|as it was)|leave it|(?:don't|do not) (?:change|switch)(?: (?:it|anything|the colour|the color|the order))?|no changes?)$/,
  ],
  [
    'stop',
    new RegExp(
      `^(?:${ASK}(?:stop|cancel|abort|halt)(?: (?:it|everything|printing|all of it|the (?:order|run|job|print|press|printing|whole thing)))?|call (?:it|the (?:order|run|job|whole thing)) off|(?:don't|do not) print(?: it| anything)?)$`,
    ),
  ],
];

const CHATTER =
  /^(?:ok|okay|yes|great|good|perfect|cool|thanks|thank you(?: so much)?|got it|noted|any (?:news|update)(?: yet)?|status|what's happening|how is it going|(?:i'm|i am) waiting)$/;
const COURTESY = /^please$/;
const OPENER = /^(?:no|wait|actually|hey)$/;
const LEAD = /^(?:(?:please|pls|yes|ok|okay|so|then|and|but|actually|now|just|hey) )+/;
const TAIL = /(?: (?:please|now|instead|after all|thanks|immediately|right now|instead of (?:the )?red))+$/;
const POLITE_REQUEST = /\b(?:can|could) you\b/;
const CANCEL_BY_REFERENCE = new RegExp(`^${ASK}(?:stop|cancel) (?:order )?(r\\d+)$`);
// "Don't print it now" asks for a delay, so the time words there are not filler.
const DELAY = /^(?:don't|do not) print\b.*\b(?:now|immediately)\b/;

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(don|can|won|hasn)t\b/g, "$1't")
    .replace(/\s+/g, ' ')
    .trim();
}

const splitParts = (text: string): string[] =>
  text
    .split(/[.;!?,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

function readPart(part: string, index: number, order: OrderInHand | null): Part {
  if (CHATTER.test(part)) return 'chatter';
  // "No, switch to navy" opens with a word that means something else on its own.
  if (COURTESY.test(part) || (index === 0 && OPENER.test(part))) return 'opener';
  const request = part.replace(LEAD, '');
  if (DELAY.test(request)) return 'unknown';
  const core = request.replace(TAIL, '');
  const named = CANCEL_BY_REFERENCE.exec(core)?.[1];
  if (named) return named === order?.ref.toLowerCase() ? 'cancel-by-reference' : 'unknown';
  return RULES.find(([, pattern]) => pattern.test(core))?.[0] ?? 'unknown';
}

function read(text: string, clear: ClearGoal, order: OrderInHand | null): Reading {
  const whole = splitParts(text);
  if (whole.length === 0) return 'unclear';
  if (whole.every((part) => CHATTER.test(part) || COURTESY.test(part))) return 'none';

  const parts = splitParts(QUALIFIERS.reduce((rest, qualifier) => rest.replace(qualifier, ' '), text))
    .map((part, index) => readPart(part, index, order))
    .filter((part) => part !== 'opener' && part !== 'chatter')
    // Once navy has been agreed, cancelling a red order is part of the switch, not a stop.
    .map((part) => (part === 'cancel-by-reference' ? (clear === 'keep' ? 'stop' : 'unknown') : part));

  const named = new Set(parts.filter((part) => typeof part === 'string'));
  if (named.has('keep')) named.delete('unchanged');
  const [goal, ...others] = [...named];
  if (!goal || goal === 'unknown' || others.length > 0) return 'unclear';

  const fits = (part: (typeof parts)[number]) =>
    part === goal ||
    (goal === 'keep' && part === 'unchanged') ||
    (typeof part === 'object' && goal !== 'unchanged' && part.beside.includes(goal));
  if (!parts.every(fits)) return 'unclear';

  // A question is not an instruction, and "can you stop?" is too costly to guess at.
  if (text.includes('?') && (goal === 'stop' || !POLITE_REQUEST.test(text))) return 'unclear';
  return goal;
}

function conditionsFor(goal: Goal, text: string, acceptsMiss: boolean): string[] {
  const wish: Record<Goal, string[]> = {
    switch: [
      'Wants navy',
      ...(/still can|\b(?:if|only if|unless)\b.*\b(?:start|started|printing|running|rolling)\b/.test(text)
        ? ['Keep red if the press has started']
        : []),
      ...(acceptsMiss ? ['Wants navy even at the risk of having no posters'] : []),
    ],
    keep: ['Keep red'],
    stop: ['Stop the run; order nothing new', ...(acceptsMiss ? ['Stopping matters more than the deadline'] : [])],
    unclear: ['Not clear enough to act on'],
  };
  return [...wish[goal], 'One run only'];
}

/** What "leave it" means depends on the order in hand and on whether a question is pending. */
function leaveItMeans(previous: Mandate, order: OrderInHand | null): Goal {
  if (!order) return 'unclear';
  const asItStands: ClearGoal = order.colour === 'navy' ? 'switch' : 'keep';
  // It answers our question, which offers the order in hand. After a stop it could mean either.
  if (previous.goal === 'unclear') return previous.clear === 'stop' ? 'unclear' : asItStands;
  // Unprompted, it is clear only if nothing but keeping red was ever agreed.
  return previous.clear === 'keep' && asItStands === 'keep' ? 'keep' : 'unclear';
}

/** The authority after one more message. Returns `previous` itself if the message changes nothing. */
export function interpret(
  message: string,
  previous: Mandate = ORIGINAL_MANDATE,
  order: OrderInHand | null = ORIGINAL_ORDER,
): Mandate {
  const text = normalise(message);
  const reading = read(text, previous.clear, order);
  if (reading === 'none') return previous;

  const goal = reading === 'unchanged' ? leaveItMeans(previous, order) : reading;
  const acceptsMiss = (goal === 'switch' || goal === 'stop') && ACCEPTS_MISS.test(text);

  return {
    goal,
    clear: goal === 'unclear' ? previous.clear : goal,
    acceptsMiss,
    conditions: conditionsFor(goal, text, acceptsMiss),
  };
}
