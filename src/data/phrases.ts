import type { Goal } from '../engine/operation.ts';

/** What people write about a red order, and what they mean. `talk` is ordinary chat that asks for nothing. */
export const PHRASES: readonly (readonly [string, Goal | 'talk', string?])[] = [
  ['Switch to navy', 'switch', 'Navy'], ['Switch to Teal please', 'switch', 'Teal'], ['Prefer gold', 'switch', 'Gold'], ['Actually, switch to violet instead', 'switch', 'Violet'],
  ['Use coral', 'switch', 'Coral'], ['Can we make it navy?', 'switch', 'Navy'], ['I want it in teal', 'switch', 'Teal'], ['print it in forest', 'switch', 'Forest'],
  ['could you change the ink to sky', 'switch', 'Sky'], ['Lets go with lime', 'switch', 'Lime'], ['swap it for rose', 'switch', 'Rose'],
  ['Keep the original', 'keep'], ['Keep red', 'keep'], ['Actually, back to red', 'keep'], ['Switch back to red', 'keep'], ['please keep red', 'keep'], ['leave the original as it was, keep it', 'keep'],
  ['Stop', 'stop'], ['Stop printing', 'stop'], ['please stop', 'stop'], ['Cancel it', 'stop'], ['I want to cancel this order', 'stop'], ['can you stop the job', 'stop'],
  ['Do not switch to navy', 'clarify'], ['Navy or teal, you choose, switch it', 'clarify'], ['Stop, or maybe make it navy', 'clarify'], ['I don’t need it any more', 'clarify'], ['never mind', 'clarify'],
  ['Change the colour', 'clarify'], ['not navy', 'clarify'], ['Switch to black', 'clarify'], ['hold on a second', 'clarify'], ['change my mind about the ink', 'clarify'], ['don’t print it yet', 'clarify'],
  ['Thanks!', 'talk'], ['Any news?', 'talk'], ['Looks good, thank you', 'talk'], ['See you tomorrow', 'talk'], ['What time do you close?', 'talk'], ['The navy one last year was lovely', 'talk'],
  ['My address is 4 Hill Road', 'talk'], ['How much is delivery?', 'talk'],
];
