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
- The chosen scenario stays visible in Windows high-contrast mode.
- An obeyed "stop" is no longer shown or counted as a failure.
- The status text no longer says no second order was sent after one was.
- A stop that arrives after printing began now says it was too late.
- The panel shows the cancel or reorder at the moment the agent sends it.

### Replaced

- The placeholder start page.
