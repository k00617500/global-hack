import { useEffect } from 'react';
import { cue } from './Sound.tsx';

/** The one thing nobody should miss: paper has moved, so the change can no longer be made. */
export function Ping({ title, children }: { readonly title: string; readonly children: string }) {
  useEffect(() => { cue('alert'); }, []);
  return <div className="ping" role="alert"><i aria-hidden="true" /><div><b>{title}</b><span>{children}</span></div></div>;
}
