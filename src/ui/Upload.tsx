import { useRef, useState } from 'react';
import { ACCEPT, readPicture } from '../shop/picture.ts';
import type { Design } from '../shop/types.ts';
import { Icon } from './Icon.tsx';
import { useToast } from './Overlay.tsx';

type Read = Omit<Design, 'id' | 'at' | 'owner'>;
/** A button that opens the file picker and hands over the picture. Without a label it is just the icon. */
export function PictureButton({ onPicture, label, name = label ?? 'Send a picture', disabled }: { readonly onPicture: (picture: Read) => void; readonly label?: string; readonly name?: string; readonly disabled?: boolean }) {
  const say = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try { onPicture(await readPicture(file)); } catch (e) { say(e instanceof Error ? e.message : 'That image could not be used.', 'alert'); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return <><button type="button" className={label ? undefined : 'icon-button'} aria-label={label ? undefined : name} title={label ? undefined : name} disabled={busy || disabled} onClick={() => input.current?.click()}><Icon name="image" /> {label && (busy ? 'Reading' : label)}</button><input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => void take(e.target.files?.[0])} /></>;
}
