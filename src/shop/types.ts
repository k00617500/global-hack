import type { Config, Input } from '../engine/operation.ts';

export type Role = 'customer' | 'shop' | 'staff';
export const ROLES: readonly Role[] = ['customer', 'shop', 'staff'];

/** What someone answered during setup. It decides which modules come first and how Latch talks. */
export interface Prefs {
  readonly focus: string;
  readonly pace: 'ask' | 'act';
  readonly ai: boolean;
}
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
  readonly tint: number;
  readonly demo?: boolean;
  readonly prefs: Prefs;
}

export type Shape = 'poster' | 'tee' | 'tote' | 'mug' | 'sticker' | 'cards' | 'banner' | 'box';
export interface Product {
  readonly id: Shape;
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
}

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
  readonly product: Shape;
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
}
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
}
export interface Message {
  readonly id: string;
  /** An order number, or `floor` for the team channel. */
  readonly thread: string;
  readonly from: string;
  readonly text: string;
  readonly at: number;
}
export interface Db {
  readonly version: 1;
  readonly next: number;
  readonly people: readonly Person[];
  readonly orders: readonly Order[];
  readonly designs: readonly Design[];
  readonly stock: readonly Stock[];
  readonly messages: readonly Message[];
}
