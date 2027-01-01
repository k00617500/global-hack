export type Colour = 'red' | 'navy';
export type ShopStatus = 'queued' | 'started' | 'cancelled' | 'rejected';
export type OrderRef = string;

/** One line of the agent's log. Times are seconds after 09:00:00. `at` is when the agent saw or did it. */
export type LogEntry =
  | { readonly kind: 'order_sent'; readonly at: number; readonly ref: OrderRef; readonly colour: Colour }
  | { readonly kind: 'cancel_sent'; readonly at: number; readonly ref: OrderRef }
  | { readonly kind: 'question_sent'; readonly at: number; readonly question: string }
  | {
      readonly kind: 'index_lookup';
      readonly at: number;
      readonly ref: OrderRef;
      readonly indexedAt: number;
      readonly found: boolean;
    }
  | { readonly kind: 'instruction'; readonly at: number; readonly sentAt: number; readonly text: string }
  | {
      readonly kind: 'shop_status';
      readonly at: number;
      /** When this was true at the shop. Ordering uses this, never arrival. */
      readonly asOf: number;
      readonly ref: OrderRef;
      readonly status: ShopStatus;
    }
  | { readonly kind: 'cancel_ack'; readonly at: number; readonly asOf: number; readonly ref: OrderRef }
  | { readonly kind: 'cancel_refused'; readonly at: number; readonly asOf: number; readonly ref: OrderRef };

export type Action =
  | { readonly kind: 'submit'; readonly ref: OrderRef; readonly colour: Colour }
  | { readonly kind: 'cancel'; readonly ref: OrderRef }
  | { readonly kind: 'ask'; readonly question: string };

export interface Timing {
  readonly closeAt: number;
  /** Assumed longest wait for the shop's final reply to a cancel. */
  readonly cancelReplyAllowance: number;
  /** Assumed time needed to get a new order in. */
  readonly submitAllowance: number;
}

export const DEFAULT_TIMING: Timing = { closeAt: 180, cancelReplyAllowance: 25, submitAllowance: 5 };

export type Agent = (log: readonly LogEntry[], now: number, timing: Timing) => readonly Action[];
