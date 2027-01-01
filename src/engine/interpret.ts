// Rule-based reading of the producer's message. No model is called.
//
// Cancelling cannot be undone, so nothing is guessed. Every part of a message must be a
// phrase listed here. One unfamiliar part makes the whole message 'unclear', and the agent
// asks. A list of negations could never be complete; a list of accepted phrases fails safe.

export type Goal = 'switch' | 'keep' | 'stop' | 'unclear';

export interface Mandate {
  readonly goal: Goal;
  readonly conditions: readonly string[];
}

/** How one part of a message reads. 'beside-x' only qualifies a request for x. */
type Reading = Exclude<Goal, 'unclear'> | 'beside-switch' | 'beside-stop' | 'filler' | 'unknown';

const STARTED = '(?:red|it) has (?:already )?(?:started|begun)';
const NOT_STARTED = "(?:red|it) (?:has not|hasn't) (?:already )?(?:started|begun)(?: yet)?";

/** Phrases that only qualify a request. They are removed before the rest is read. */
const QUALIFIERS: readonly RegExp[] = [
  new RegExp(`\\b(?:but )?if ${STARTED},? (?:then )?keep (?:it|red)\\b`, 'g'),
  /,? (?:otherwise|else),? keep (?:it|red)\b/g,
  new RegExp(`(?:, )?\\b(?:but )?(?:(?:only )?if (?:you (?:still )?can|possible|${NOT_STARTED})|unless ${STARTED})\\b`, 'g'),
  /(?:, )?\beven if (?:we miss (?:the )?deadline|it means no posters)\b/g,
  /\bwe can only afford one run\b/g,
];

const ASK = '(?:(?:can|could|will|would) you |you (?:must|should) |we (?:need|have) to |i want to |let\'s )?';

const RULES: ReadonlyArray<readonly [Reading, RegExp]> = [
  ['beside-switch', /^(?:don't|do not) (?:stop|print (?:the )?red)$/],
  ['beside-stop', /^no navy either$/],
  [
    'switch',
    new RegExp(
      `^(?:${ASK}(?:switch|change|go ahead|go|make|swap|use)(?: (?:it|the (?:order|posters|run)))?(?: (?:to|with))? navy|(?:i'd|i would) (?:prefer|like) navy|i want navy|navy|not red|cancel (?:the )?red and (?:switch to|make it) navy)$`,
    ),
  ],
  [
    'keep',
    /^(?:(?:keep|stick with|stick to|stay with|go with|leave)(?: it)?(?: as)? red(?: order)?|keep (?:the (?:red(?: order)?|original)|it as (?:it )?is)|red|go back to red|(?:change|switch) (?:it |navy )?back to red|(?:don't|do not) (?:switch|change)(?: (?:it|the colour))?(?: to navy)?|(?:don't|do not) (?:make it|go with|use|print|do|order) navy|(?:i )?(?:don't|do not) (?:want|like) navy|(?:not|no) navy|(?:huwag|wag) na navy|forget (?:the )?navy|ignore the navy idea|navy (?:is off the table|won't work)|we can't do navy)$/,
  ],
  [
    'stop',
    new RegExp(
      `^(?:${ASK}(?:stop|cancel|abort|halt)(?: (?:it|everything|printing|all of it|the (?:order|run|job|print|press)))?|call (?:it|the (?:order|run|job)) off|(?:don't|do not) print(?: it| anything)?)$`,
    ),
  ],
];

const OPENER = /^(?:yes|no|ok|okay|wait|actually|hey)$/;
const COURTESY = /^(?:please|thanks|thank you)$/;
const LEAD = /^(?:(?:please|pls|yes|ok|okay|so|then|and|but|actually|now|just|hey) )+/;
const TAIL = /(?: (?:please|now|instead|after all|thanks))+$/;
const POLITE_REQUEST = /\b(?:can|could|would|will) you\b/;

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(don|can|won|hasn)t\b/g, "$1't")
    .replace(/\s+/g, ' ')
    .trim();
}

function readPart(part: string, index: number): Reading {
  if (COURTESY.test(part) || (index === 0 && OPENER.test(part))) return 'filler';
  const core = part.replace(LEAD, '').replace(TAIL, '');
  return RULES.find(([, pattern]) => pattern.test(core))?.[0] ?? 'unknown';
}

function readGoal(text: string): Goal {
  if (text.includes('?') && !POLITE_REQUEST.test(text)) return 'unclear';

  const readings = QUALIFIERS.reduce((rest, qualifier) => rest.replace(qualifier, ' '), text)
    .split(/[.;!?,]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(readPart)
    .filter((reading) => reading !== 'filler');

  const goals = [...new Set(readings.filter((r) => r === 'switch' || r === 'keep' || r === 'stop'))];
  const [goal, ...others] = goals;
  if (!goal || others.length > 0) return 'unclear';
  return readings.every((r) => r === goal || r === `beside-${goal}`) ? goal : 'unclear';
}

export function interpret(message: string): Mandate {
  const text = normalise(message);
  const goal = readGoal(text);
  const conditions: string[] = [];

  if (goal === 'switch') {
    conditions.push('Wants navy');
    if (/still can|\b(?:if|only if|unless)\b.*\b(?:start|started|printing|running|rolling)\b/.test(text)) {
      conditions.push('Keep red if the press has started');
    }
  }
  if (goal === 'keep') conditions.push('Keep red');
  if (goal === 'stop') conditions.push('Stop the run; order nothing new');
  if (goal === 'unclear') conditions.push('Not clear enough to act on');
  if (/even if we miss|even if it means|miss the deadline/.test(text) && goal === 'stop') {
    conditions.push('Stopping matters more than the deadline');
  }
  conditions.push('One run only');

  return { goal, conditions };
}
