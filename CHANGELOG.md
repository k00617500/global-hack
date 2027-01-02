# Changelog

## 2.1.0 (2027-01-02)

### Added

- An About page: what the app does, how to test it live in two tabs, what is simulated, and who built it.
- *Build your own* is now a chat: answer by tapping or typing, see how your change of mind was read, and tap any answer to change it.
- A slow Gemini model no longer stops the faster one from being asked.
- Anything can be ordered, not only the samples: type it under *Something else* in New order or at the till, or in the *Build your own* chat. Its price is shown as an estimate and its preview uses the nearest shape.
- Klərvoians now advises on add-ons instead of refusing them: finishing such as lamination keeps printing and is added afterwards, with its estimated cost and time. Changes to the printed piece are told apart.
- The About page has colour and pixel graphics.
- Read aloud uses the fuller Gemini voice first, and your own story gets it too (its words are sent to Google).
- On narrow phones the header button reads "Open" and is no longer cut off. The README has screenshots.
- The scenario chat retrieves notes built from the shop's own prices and rules, and can run one read-only lookup (price, finishing estimate, press simulation) before answering.
- Follow-ups about size, measurements, layout, design, material, shape or a different item are read and acted on, not only ink: a waiting job is held or replaced once, a started one is never reprinted, and an unrecognised change is shown to a person.
- The PIN keypad no longer sticks after the same mistake twice, and the browser no longer fills the PIN in by itself.
- The Run my scenario button no longer turns invisible.
- The scenario chat understands free writing with Gemini or Mistral, answers questions and takes several details at once. It has undo, redo, edit and copy (as small icons), and any colour by picker or hex code.
- `scripts/make-mockups.mjs` makes blank product photos with your own Gemini keys.
- The app is now called Klərvoians (from clairvoyance). Saved data in the browser is kept.
- A decision card on an order: it reads what the customer asked for, shows the product now and as asked, gives its
  reasons, and waits for the person to press Approve or Keep. It never changes an order by itself, and offers no
  change once the press has started.
- Suggested questions follow who you are and what is open.
- Front page: one-press scenarios, build your own case, and Play, which reads the story aloud with its transcript and
  the replay keeping time, in a Gemini voice (the device's own voice when Gemini cannot).
- *Printed and checked* sends the PDF invoice into the order's chat. The invoice writes the name as Klervoians (its
  built-in font has no ə) and lists what the app was built with.
- A printer status window: warm up, paper feed, sheet count, timer, drying and dummy ink levels (simulated).
- *Print a test order* on the start page: the customer sends it, the shop hands it over, the press prints it.
- Press team: shifts, clock in and out, leave, each operator's open jobs, and suggested assignments that the owner
  approves. Operators can be added and removed.
- A result screen when a replay or the lab reaches the end: green when the last request was met, white when not.
- A banner at the top of every dialog.
- Every follow-up from a customer is acknowledged and listed for the team, whatever state the order is in.
- Two profiles on one device may use the same PIN.
- Every scenario on the front page is told as its own story.
- The printing bar says when the run finishes.
- Product pictures drop the printed-on names and have a paper surface.
- Stricter security headers on the live site.
- Urgent things open an alarm screen with a ring, shown once on arrival and again for anything new.
- Gemini keys can be numbered GEMINI_API_KEY1 to 4.
- Handing over takes three steps: count the pieces against the order, download the invoice, then hand it over.
- The owner's Today page links inbox, planner, insights, catalogue, inventory and team, each with what is waiting.
- A bar at the top of every page says what is printing now.
- Operators have a unique staff ID, so a shared name is never mistaken.
- Lists have filters and search, remembered for each person.
- Each open order shows an estimated production time with its sum: jobs ahead, ink washing, press time and accepted
  extras, and whether that meets the time it was needed.
- Every decision is posted as an auto-generated notice that says what was decided and why, in plain words.
- Follow-ups about quantity, size and extras are read and shown with buttons. A waiting job is paused and repriced on
  your yes; a job already on the press offers the extra as its own order.
- Quick actions under an order's progress: next step, printer status, message, tracking link, order again, invoice.
- The assistant names each job it suggests printing, and says so when the AI account needs payment.
- A list of the world's languages in the profile. Menus follow it in 14 languages and stay in English otherwise.
- Optional main language, phone, email and address, shown to the shop on a customer's order. They stay in the
  browser and are never sent to a model.
- Send a picture with an order or in its messages. It is resized in the browser, its inks and print resolution are
  checked, and it can be chosen as the artwork while the job still waits.
- Google Gemini in the model router, with several keys tried in turn and Mistral after them.
  `node scripts/check-ai.mjs` says which keys work without printing them.
- Woven mosaic backgrounds.

### Changed

- Green, teal and blue gradients replace the red, pink and plum ones. Ink colours a customer can order are unchanged.
- Product mockups are lit in three dimensions like a studio shot, with fabric weave, ceramic glaze and a floor shadow.

### Removed

- The Designs library and the studio. Pictures are attached to orders and messages.

### Fixed

- A failed AI request no longer says the same thing twice.

## 2.0.0 (2027-01-02)

### Added

- The press handover is covered end to end. Start opens a ten second countdown, a word from the customer stops it, and
  once the press has the job a person there is asked whether any paper has moved.
- A red pinging notice wherever the press has started and a change can no longer be made.
- Order chat shows each sender's name, role and time, and answers questions only from the order's own record.
- Notifications for every role, with a bell, unread counts and sound. They reach other tabs of the same browser.
- How it works: the process as a lane diagram with five cases that can be played through.
- Decisions: every choice priced, with the variables behind it. The prices explain and never decide.
- What it learned: a Q-learning timing agent with a safety shield, and two small message readers (letter groups and a
  convolutional network) for 29 languages, with their measured results. Research page with sources.
- A new app layout: area rail, page list, search with Ctrl+K, floating glass bars, and a phone dock.
- Products, studio, progress, settings, tour and sign-in screens.

### Changed

- Always dark. Smooth colour on the landing numbers, woven pixel squares behind headings, looser headline spacing.

### Fixed

- The replay page header overlapped its title.
- “Navy please” on an order already in navy paused the job. It now confirms the ink.
- An address or other small talk could pause a job.

### Also in 2.0.0

- Gradients that stay in one hue on buttons, panels, headings and chart bars; the three colour palettes on the
  landing numbers and the summary cards.
- Fixed: a finished job counts whoever checked it, paused jobs resume, the press hears of a cancel, Start on the
  press plan counts down, and the shop's pause and the customer's pause no longer replace each other.

## Unreleased before 2.0.0

- Centered the homepage headline and actions over a quieter, pointer-responsive ink background. Removed the hero product model and swatches while keeping previews in the shop.
- Added short, locally generated interaction sounds with a shared mute preference across the demo, sign-in, shop, tracker and replay lab.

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
