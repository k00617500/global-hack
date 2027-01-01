import type { View } from '../shop/assist.ts';
import type { Role } from '../shop/types.ts';

/** One thing worth pointing at. Without a target the card sits in the middle of the screen. */
export interface Stop { readonly title: string; readonly text: string; readonly target?: string; readonly view?: View }

const DOCK: Stop = { title: 'Everything is in the dock', text: 'Each icon is one part of the shop. Today is where you start, and the list follows your role.', target: '.dock', view: 'home' };
const ASK: Stop = { title: 'Ask Latch anything', text: 'Type a question about an order, stock or the day. The answer is worked out from the shop’s own records.', target: '.latch-bar', view: 'home' };
const END: Stop = { title: 'That is the whole tour', text: 'You can open it again from the same button, and jump straight to the part you need.' };
export const TOURS: Readonly<Record<Role, readonly Stop[]>> = {
  customer: [DOCK,
    { title: 'Your live order', text: 'Today opens on the job that needs you, with a picture of what will be printed.', target: '.hero-card', view: 'home' },
    { title: 'Make an order', text: 'Pick a product and an ink, and turn the model to see it from every side.', target: '.maker-view', view: 'new' },
    { title: 'Then the details', text: 'Quantity, artwork and the day you need it. The price changes as you type.', target: '.maker-form', view: 'new' },
    { title: 'Your designs', text: 'Start from a template or open the studio: layers, text, warp, crop, draw and upload.', target: '.page', view: 'designs' },
    { title: 'Change your mind here', text: 'Write “make it navy instead” in the order’s conversation. Latch changes the same job when it is safe, and asks when it is not.', target: '.talk-main', view: 'messages' },
    { title: 'Your own numbers', text: 'How often changes were caught in time, what you spend and what Latch expects next.', target: '.kpis', view: 'progress' }, ASK, END],
  shop: [DOCK,
    { title: 'The day in four numbers', text: 'Sales, orders, on-time rate and planned press efficiency. Hover a line to read a day.', target: '.kpis', view: 'home' },
    { title: 'What needs you', text: 'Late jobs, low stock and open questions come here first.', target: '.alerts', view: 'home' },
    { title: 'Sell at the counter', text: 'Tap products into the basket and take the payment. It is simulated.', target: '.basket', view: 'till' },
    { title: 'Edit your products', text: 'Names, prices, sizes and what they are made from. Old orders keep the price they were sold at.', target: '.cards', view: 'products' },
    { title: 'Stock and restocking', text: 'Latch works out when each material runs out and how much to buy.', target: '.stock-table', view: 'stock' },
    { title: 'The press plan', text: 'Jobs are ordered to cut ink washing without missing a due date.', target: '.gantt', view: 'plan' },
    { title: 'How well Latch decides', text: 'The algorithm against other strategies, and the message reader against sentences it never saw.', target: '.kpis', view: 'progress' }, ASK, END],
  staff: [DOCK,
    { title: 'The job in front of you', text: 'What is on the press now, and the button that says it is printed and checked.', target: '.hero-card', view: 'home' },
    { title: 'What needs you', text: 'Paused jobs and questions wait here. A paused job never starts by itself.', target: '.alerts', view: 'home' },
    { title: 'The order of the day', text: 'Latch puts similar inks together, so the press is washed less often.', target: '.gantt', view: 'plan' },
    { title: 'Materials', text: 'What is on the shelf and how many days it lasts.', target: '.stock-table', view: 'stock' },
    { title: 'Talk to the customer', text: 'Each job has its own conversation. Changes written there reach the job by themselves.', target: '.talk-main', view: 'messages' },
    { title: 'Your press in numbers', text: 'Washing, lateness and how the plan compares with arrival order.', target: '.kpis', view: 'progress' }, ASK, END],
};
export const LANDING_TOUR: readonly Stop[] = [
  { title: 'A print shop that prints once', text: 'Customers change their minds while the press is silent. Latch makes sure that never turns into two prints.' },
  { title: 'The promise', text: 'You may change your mind until the press starts. Whatever happens to the replies, one batch is printed.', target: '.hero-words' },
  { title: 'Try the real app', text: 'Open the shop as a customer, the owner or the press operator, right inside this page.', target: '#demo' },
  { title: 'Watch four strategies race', text: 'Press Play. The same lost reply, handled four ways. Three of them go wrong in some case.', target: '#proof' },
  { title: 'Numbers from your browser', text: 'The tests run when this page opens. Nothing here is typed in by hand.', target: '#numbers' },
  { title: 'Ready?', text: 'Sign in with a demo account, or make your own profile. No email and no password.', target: '.site-nav .primary' },
];
