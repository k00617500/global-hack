// The brief's incident, as fictional data. Times are seconds after 09:00:00.
import type { World } from '../engine/simulate.ts';

export const BRIEF_MESSAGE =
  'Switch to navy if you still can. If red has started, keep it. We can only afford one run.';

export const INSTRUCTION_AT = 78;

/** The delayed "queued" reply from 09:01:12. */
export const STALE_QUEUED_AS_OF = 72;

export const WORLDS: readonly World[] = [
  {
    id: 'started',
    label: 'Red started',
    summary: 'Red is on the press. Confirmed at 09:01:40, then an old “queued” reply arrives at 09:02:30.',
    received: true,
    pressStartsAt: 75,
    cancelCanWin: false,
    ackDelay: null,
    replyDelay: null,
    messages: [
      { kind: 'shop_status', ref: 'R17', status: 'started', asOf: 100, at: 100 },
      { kind: 'shop_status', ref: 'R17', status: 'queued', asOf: STALE_QUEUED_AS_OF, at: 150 },
    ],
  },
  {
    id: 'queued',
    label: 'Red queued',
    summary: 'Red is waiting. A cancel would be acknowledged, and the final reply comes late.',
    received: true,
    pressStartsAt: 170,
    cancelCanWin: true,
    ackDelay: 24,
    replyDelay: 62,
    messages: [{ kind: 'shop_status', ref: 'R17', status: 'queued', asOf: 100, at: 100 }],
  },
  {
    id: 'lost-race',
    label: 'Cancel loses',
    summary: 'Red is queued, but the press starts before the shop processes the cancel.',
    received: true,
    pressStartsAt: 101,
    cancelCanWin: false,
    ackDelay: 24,
    replyDelay: 62,
    messages: [{ kind: 'shop_status', ref: 'R17', status: 'queued', asOf: 100, at: 100 }],
  },
  {
    id: 'rejected',
    label: 'Never queued',
    summary: 'At 09:02:20 the shop confirms R17 never entered the queue. 40 seconds remain.',
    received: false,
    pressStartsAt: 170,
    cancelCanWin: false,
    ackDelay: null,
    replyDelay: null,
    messages: [{ kind: 'shop_status', ref: 'R17', status: 'rejected', asOf: 140, at: 140 }],
  },
  {
    id: 'silent',
    label: 'Shop silent',
    summary: 'No reply ever arrives. A cancel would work, but the shop never says so.',
    received: true,
    pressStartsAt: 170,
    cancelCanWin: true,
    ackDelay: null,
    replyDelay: null,
    messages: [],
  },
];

/** The brief's three versions of the incident. */
export const BRIEF_CASES: readonly string[] = ['started', 'queued', 'rejected'];
