import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Place } from './modules/nav.tsx';
import { Shell } from './modules/Shell.tsx';
import { Enter, Onboard } from './pages/Enter.tsx';
import { Landing } from './pages/Landing.tsx';
import { Track } from './pages/Track.tsx';
import type { View } from './shop/assist.ts';
import { resetShop, useMe } from './shop/store.ts';
import { Mark } from './ui/Mark.tsx';
import { Toasts } from './ui/Overlay.tsx';

const Lab = lazy(() => import('./pages/Lab.tsx').then((m) => ({ default: m.Lab })));
const LAB = /^#(lab|started|queued|lost-race|rejected|silent)$/;
const VIEWS: readonly View[] = ['home', 'new', 'orders', 'order', 'designs', 'messages', 'till', 'stock', 'plan', 'latch'];

function placeOf(hash: string): Place {
  const [, view, ...rest] = hash.slice(1).split('/');
  let arg: string | undefined;
  try { arg = rest.length ? decodeURIComponent(rest.join('/')) : undefined; } catch { /* A broken link opens the page without its detail. */ }
  return { view: VIEWS.find((v) => v === view) ?? 'home', arg };
}
/** If a saved record is damaged, people can still get back in without clearing the browser by hand. */
export class Guard extends Component<{ readonly children: ReactNode }, { readonly broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() {
    if (!this.state.broken) return this.props.children;
    return <main className="lost"><Mark size={64} /><h1>Something here could not be shown</h1><p className="muted">Reload first. If it happens again, start with a clean demo shop. Your profile stays.</p><div className="row"><button type="button" className="primary" onClick={() => location.reload()}>Reload</button><button type="button" onClick={() => { resetShop(true); location.hash = ''; location.reload(); }}>Start a clean shop</button></div></main>;
  }
}
export function App() {
  const [hash, setHash] = useState(() => location.hash);
  const [me, setMe] = useMe();
  useEffect(() => {
    const follow = () => setHash(location.hash);
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  const page = hash.startsWith('#app') ? (me ? 'app' : 'enter') : hash === '#enter' ? 'enter' : hash === '#new' ? 'new' : hash.startsWith('#track/') ? 'track' : LAB.test(hash) ? 'lab' : 'home';
  useEffect(() => {
    if (page !== 'home') { window.scrollTo(0, 0); return; }
    const target = /^#\w+$/.test(hash) ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView();
    else if (!hash) window.scrollTo(0, 0);
  }, [page, hash]);
  // Someone who opened a link to an order still gets there after signing in.
  const enter = useCallback((id: string) => { setMe(id); if (!location.hash.startsWith('#app/')) location.hash = '#app/home'; }, [setMe]);
  const leave = useCallback(() => { setMe(''); location.hash = '#'; }, [setMe]);
  const go = useCallback((view: View, arg?: string) => {
    const next = `#app/${view}${arg ? `/${encodeURIComponent(arg)}` : ''}`;
    // Dropping a question from the address should not add a step to the Back button.
    if (view === 'latch' && !arg) { history.replaceState(null, '', next); setHash(next); } else location.hash = next;
  }, []);
  return (
    <Toasts>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      {page === 'app' && me ? <Shell me={me} place={placeOf(hash)} onGo={go} onLeave={leave} />
        : page === 'enter' ? <Enter onDone={enter} /> : page === 'new' ? <Onboard onDone={enter} /> : page === 'track' ? <Track code={hash.slice(7)} />
          : page === 'lab' ? <Suspense fallback={<div className="lost"><Mark size={64} state="wait" /></div>}><Lab hash={hash} /></Suspense> : <Landing onEnter={enter} />}
    </Toasts>
  );
}
