import type { Timing } from '../engine/types.ts';

export function Rules({ timing }: { readonly timing: Timing }) {
  return (
    <details>
      <summary>How the agent decides</summary>
      <ol>
        <li>It orders something new only when every earlier order is confirmed dead (rejected or cancelled).</li>
        <li>Once any press has started, it never orders again.</li>
        <li>Shop replies are ordered by the time they were true, not by when they arrived.</li>
        <li>An empty index, an acknowledgement or a refused cancel is not proof of anything.</li>
        <li>
          To switch colour it asks for a cancel only while {timing.cancelReplyAllowance + timing.submitAllowance} seconds
          or more remain: {timing.cancelReplyAllowance} s for the shop’s answer and {timing.submitAllowance} s to reorder.
          These allowances are assumptions. A producer who writes “even if we miss the deadline” overrides this.
        </li>
        <li>If the message is unclear, it asks and changes nothing. Thanks and status questions change nothing either.</li>
      </ol>
      <p className="small muted">
        The one-run guarantee assumes the shop’s final replies are true. No agent can keep it if the shop says “rejected”
        and prints anyway.
      </p>
    </details>
  );
}
