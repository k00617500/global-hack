# Changelog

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
