import type { Config, Input } from '../engine/operation.ts';

export type Role = 'customer' | 'shop' | 'staff';
export const ROLES: readonly Role[] = ['customer', 'shop', 'staff'];

/** What someone answered during setup. It decides which modules come first and how Klərvoians talks. */
export interface Prefs {
  readonly focus: string;
  readonly pace: 'ask' | 'act';
  readonly ai: boolean;
  /** Notices off. What needs the person still shows on their Today page. */
  readonly quiet?: boolean;
  /** Notifications up to this moment have been read. */
  readonly seen?: number;
}
export interface Contact { readonly language?: string; readonly phone?: string; readonly email?: string; readonly address?: string }
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
  readonly tint: number;
  readonly demo?: boolean;
  /** Staff ID: tells two people with one name apart. */
  readonly code?: string;
  readonly contact?: Contact;
  readonly prefs: Prefs;
}

export type Shape = 'poster' | 'tee' | 'tote' | 'mug' | 'sticker' | 'cards' | 'banner' | 'box';
export interface Product {
  readonly id: string;
  /** What it is made from: the mockup, the print area and the icon. */
  readonly shape: Shape;
  readonly name: string;
  readonly note: string;
  readonly price: number;
  readonly min: number;
  readonly step: number;
  /** Press minutes for 100 pieces. */
  readonly pace: number;
  readonly stock: string;
  /** Pieces made from one stock unit. */
  readonly yield: number;
  /** Printed width in inches, used to check image resolution. */
  readonly inches: number;
  /** Charged once per run. */
  readonly setup: number;
  /** Off the shelf. Old orders still need it, so products are never erased. */
  readonly hidden?: boolean;
}
/** The price agreed when the order was made. Later price changes never touch it. */
export interface Terms { readonly unit: number; readonly setup: number; readonly off: number }

export type Stage = 'live' | 'queued' | 'printing' | 'ready' | 'collected' | 'cancelled';
export interface Live {
  readonly config: Config;
  readonly sentAt: number;
  readonly inputs: readonly Input[];
}
export interface Note { readonly at: number; readonly text: string }
export interface Order {
  readonly id: string;
  readonly customer: string;
  readonly product: string;
  readonly label: string;
  readonly quantity: number;
  readonly ink: string;
  readonly total: number;
  readonly paid: boolean;
  readonly created: number;
  readonly due: number;
  readonly stage: Stage;
  readonly staff?: string;
  readonly design?: string;
  readonly live?: Live;
  readonly notes: readonly Note[];
  /** Pieces counted at the counter before the hand-over. */
  readonly counted?: number;
  readonly terms?: Terms;
  /** A waiting job that must not start yet. */
  readonly hold?: 'question' | 'person';
  /** Who paused it. Their pause outlasts any question, and a customer can only lift their own. */
  readonly heldBy?: string;
  /** The customer has paused it too, over a pause the shop set. Each side lifts only its own. */
  readonly also?: boolean;
  /** Someone pressed Start. The press waits a few seconds, and any word from the customer in that time stops it. */
  readonly armed?: { readonly at: number; readonly by: string };
  /** What the customer asked after the press had it. The press has to say whether paper has moved. */
  readonly late?: Late;
}
export interface Late { readonly at: number; readonly text: string; readonly goal: 'switch' | 'keep' | 'stop' | 'hold' | 'clarify'; readonly ink?: string; readonly answer?: 'running' | 'recalled' }
export interface Design {
  readonly id: string;
  readonly owner: string;
  readonly name: string;
  readonly image: string;
  readonly width: number;
  readonly height: number;
  readonly inks: readonly { readonly hex: string; readonly share: number }[];
  readonly coverage: number;
  readonly at: number;
  /** Replaced or deleted, but an order still shows it. */
  readonly retired?: boolean;
}
export interface Stock {
  readonly id: string;
  readonly name: string;
  readonly unit: string;
  readonly on: number;
  readonly cost: number;
  readonly lead: number;
  readonly supplier?: string;
}
export interface Purchase {
  readonly id: string;
  readonly stock: string;
  readonly amount: number;
  readonly cost: number;
  readonly at: number;
  readonly eta: number;
  readonly by: string;
  readonly state: 'sent' | 'received' | 'cancelled';
}
/** One line in the stock book. Every change to a shelf leaves one. */
export interface Move { readonly at: number; readonly stock: string; readonly change: number; readonly left: number; readonly why: string }
export interface ShopInfo {
  readonly name: string;
  readonly address: string;
  /** Klərvoians starts the next clear job when the press is free. */
  readonly auto: boolean;
}
export interface Message {
  readonly id: string;
  /** An order number, or `floor` for the team channel. */
  readonly thread: string;
  readonly from: string;
  readonly text: string;
  readonly at: number;
  /** A picture sent with it, by its id in `designs`. */
  readonly image?: string;
  /** The order whose invoice is attached. The PDF is drawn when it is opened, so no file is stored. */
  readonly invoice?: string;
}
/** An operator's shift (weekdays, 0 is Sunday, and whole hours) and the hours they clocked. */
export interface Duty {
  readonly days: readonly number[];
  readonly from: number;
  readonly to: number;
  readonly leave?: boolean;
  /** When they clocked in, while they are in. */
  readonly since?: number;
  readonly worked: readonly { readonly from: number; readonly to: number }[];
}
export interface Db {
  readonly version: 1;
  readonly next: number;
  readonly people: readonly Person[];
  readonly orders: readonly Order[];
  readonly designs: readonly Design[];
  readonly stock: readonly Stock[];
  readonly messages: readonly Message[];
  // Added in 2.0. Shops saved before then do not have them.
  readonly products?: readonly Product[];
  readonly purchases?: readonly Purchase[];
  readonly moves?: readonly Move[];
  readonly shop?: ShopInfo;
  readonly duty?: Readonly<Record<string, Duty>>;
}
