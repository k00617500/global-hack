# Changelog

## 1.1.0 (2027-01-01)

### Added

- The order chat listens. A customer who writes “switch to navy”, “keep the original” or “stop” is acted on at
  once, and Latch answers in the thread with what it did. Looser wording gets a question first, and nothing new is ordered until it is answered. Only the customer
  can change their order, and the chat follows the same rule as the buttons: nothing new is ordered until the
  earlier order is confirmed dead. Chat is read on the device and is not sent to a model.
- A soft, draped T-shirt model in place of the flat cut-out.

### Fixed

- Without a model, Latch answered suggested questions with an unrelated stock alert. It now answers every one of
  them from the records, and says so plainly when it cannot answer something else.
- A page that failed to load its files stayed on the loader for ever. It now waits for the server and reloads,
  then offers Try again.
- Editing the model router no longer restarts the local server under open pages.
- The confirmation card no longer promises a cancel choice that has passed, and it names the ink really at the press.
- A model's reading of “stop” asks before cancelling, and AI errors no longer say what is wrong with the account.
- Taking a delivery or deleting a design closed the dialog and crashed the page. Both work again.
- The Ask Latch box no longer runs off the side of narrow phones.
- PIN screens are centred with even spacing.

## 1.0.0 (2027-01-01)

### Added

- A working demo shop around the decision: customer, shop and press workspaces that share one live set of orders.
- Landing page with a turnable 3D product, and the real app running inside a demo frame for each role.
- Ordering with eight products and twelve inks, uploaded designs, ink separation, resolution check and print preview.
- Live order page with a countdown, evidence, attempts and a press desk where a person decides what the press did,
  including a reply that gets lost.
- Dashboards: sales with forecast, product mix, order heatmap, press wait, press plan, stock with reorder points.
- Till, messages per order and for the team, alerts, PDF invoices, and a unique QR code per order.
- Profiles with setup questions and a personal PIN.
- Ask Latch: on-device lookups, then a Mistral router behind `/api/latch`.
- A side-by-side replay of four strategies over seven lost-reply cases.

### Changed

- Renamed the app Latch, with a new animated mark, a new design system (Manrope and Geist), and light and dark themes.
- The challenge dashboard is now the Replay lab. Its old links still work.
- The content security policy allows `data:` and `blob:` images, for uploaded designs.
- Removed Radix tabs and the earlier landing artwork.

### Fixed

- A reload could fail while the development server was still preparing libraries. They are now prepared at start.
- Found by review before release:
  - A typed change now asks whether the original may be cancelled, so "do not cancel" is never lost.
  - A full browser refuses a change and says so instead of losing an earlier one, and a lost press reply can be sent again so the job can finish.
  - Cancelled orders left today's sales; a double-click no longer moves a job two stages; changes close when the clock does.
  - Replacing artwork no longer alters jobs already printed, and resetting the demo keeps real customers' orders, designs and order messages.

## 0.1.0 (2027-01-01)

### Added

- Recovery Agent simulation: five shop behaviours, a playable clock and a message log that shows how each reply was treated.
- Fixed-rule reading of the producer's message, including stop, keep, switch and unclear.
- Comparison with two simpler agents, computed by running them in the same simulated shop.
- Disturbances: a second producer message at any moment and a late "queued" reply.
- Tests, including randomised shops that check two batches never print.
- Research notes, architecture, deployment, security, privacy, terms and handover documents.

### Fixed before release, found by independent review

- The producer's message is acted on only when every part of it is a known phrase. Earlier rules cancelled on
  sentences such as "Dont switch to navy" or "Cancel nothing".
- A follow-up message no longer changes what the simulation showed before it was sent.
- "Keep it as is" or "don't switch" after asking for navy now asks, instead of cancelling the navy order.
- "Thank you", "ok" and status questions no longer withdraw the switch.
- "Will you cancel it?" and "Can you stop?" now lead to a question instead of cancelling. More plain stops and
  switches are understood.
- "Keep it" in answer to the agent's question means the order in hand, never a navy order that was not sent.
- "Cancel R17" acts only when R17 is the order in hand. "Don't print it right now" asks instead of stopping.
- The panel now says when a cancel is already out or was refused, and an order that reappears is cancelled again.
- Contradictory shop replies are reported as contradictory, with a warning when two runs become possible. Tests cover
  this; no scripted shop in the demo produces it.
- A producer who writes "even if we miss the deadline" is obeyed until the queue closes.
- The simpler agents in the comparison now obey stop and use the same time window. Duplicate batches and empty
  results across all five scenarios are shown under the brief's three.
- Choosing another scenario restarts the clock, and the reading shown follows the latest message.
- The chosen scenario stays visible in Windows high-contrast mode.
- An obeyed "stop" is no longer shown or counted as a failure.
- The status text no longer says no second order was sent after one was.
- A stop that arrives after printing began now says it was too late.
- The panel shows the cancel or reorder at the moment the agent sends it.

### Replaced

- The placeholder start page.
