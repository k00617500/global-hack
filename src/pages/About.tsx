import { BuiltWith } from '../ui/BuiltWith.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { InkField, type Tone } from '../ui/InkField.tsx';
import { Brand } from '../ui/Mark.tsx';

// Everything said here has to stay true of the app. Change the app, change this page.
const RULES: readonly (readonly [string, string])[] = [
  ['No second print by accident', 'Something new is ordered only when every earlier order is confirmed dead, and never once the press has started.'],
  ['The shop’s clock decides', 'Messages are read in the order the shop sent them, not the order they arrived.'],
  ['Silence is not a no', 'A lookup, a receipt or a refused cancel never proves that an order is dead.'],
  ['Unsure means ask', 'When a message is unclear, Klərvoians asks a question and holds any change until it is answered. A job still waiting to print is paused.'],
];
/** One colour and one picture for each rule, in the order above. Greens, teals and blues only. */
const LOOKS: readonly (readonly [Tone, IconName])[] = [['apple', 'check'], ['blue', 'flow'], ['teal', 'bell'], ['sea', 'chat']];
const HONEST: readonly (readonly [string, string])[] = [
  ['What is simulated', 'The print shop, the press, ink levels, payments and the sales history are invented. No order reaches a real printer.'],
  ['Where your data lives', 'Saved in this browser only, though some of it is sent to an AI when you use one, as described below. Another phone or computer starts fresh, and a PIN is not a real sign-in.'],
  ['What the AI does', 'Simple lookups are answered on your device. If AI is on in your profile (it is on for the demo people), other questions go to Google Gemini or Mistral as you typed them, with your role, chosen language, order facts and job titles, plus stock, the press plan and sales figures for staff. A customer’s message may be sent as written when the device cannot read it. What you type in Build your own is sent to them too. Playing a story, your own included, sends its text to Gemini for the voice. The AI never places, cancels or changes an order.'],
];
const TRY: readonly string[] = [
  'Open Klərvoians and enter as Mara, the customer.',
  'Open a second tab and enter as Ines, the shop.',
  'Place an order in the first tab. It shows up in the second without a reload.',
  'Enter as Theo in a third tab to run the press.',
];

export function About() {
  return (
    <div className="landing about">
      <nav className="site-nav" aria-label="Main"><div><Brand /><div className="links"><a href="#">Home</a></div><a className="button primary" href="#enter">Open Klərvoians</a></div></nav>
      <main id="main" tabIndex={-1}>
        <header className="about-hero">
          <InkField />
          <h1>About the app</h1>
          <p>Klərvoians runs a print shop where a lost reply never becomes a second bill. A customer can change their mind, the shop’s answer can go missing, and the order is still printed once.</p>
        </header>
        <section className="about-part about-rules">
          <h2>Four rules it never breaks</h2>
          <ul role="list">{RULES.map(([head, text], i) => <li key={head}><InkField tone={LOOKS[i]![0]} /><span className="pixel-badge"><Icon name={LOOKS[i]![1]} size={22} /></span><h3>{head}</h3><p>{text}</p></li>)}</ul>
        </section>
        <section className="about-part about-try">
          <h2>Try it live</h2>
          <p>Each tab keeps its own sign-in and they share one shop, so you can play both sides of the counter at once.</p>
          <ol>{TRY.map((step) => <li key={step}>{step}</li>)}</ol>
          <p><a className="button" href="#enter" target="_blank" rel="noopener">Open a second tab<Icon name="arrow" /></a></p>
        </section>
        <section className="about-part about-honest">
          <h2>What is real and what is not</h2>
          <ul role="list">{HONEST.map(([head, text]) => <li key={head}><h3>{head}</h3><p>{text}</p></li>)}</ul>
        </section>
        <section className="about-part about-us">
          <h2>About us</h2>
          <p>We are The Katalyst. We built Klərvoians for HackOrbit 2027, problem 01: stop an order from being printed twice when replies are lost, late or unclear.</p>
          <p>The code is public on <a href="https://github.com/k00617500/global-hack" rel="noreferrer">GitHub</a>.</p>
        </section>
        <BuiltWith />
      </main>
      <footer className="site-footer"><Brand /><p>Made for HackOrbit 2027. Orders and payments are simulated.</p><a href="#">Home</a></footer>
    </div>
  );
}
