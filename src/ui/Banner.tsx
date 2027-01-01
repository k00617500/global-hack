import { Icon, type IconName } from './Icon.tsx';

/** The head of a dialog: soft light with grain and a few pixels, and one glass tile saying what it is about. */
export function Banner({ icon }: { readonly icon: IconName }) {
  return <div className="banner" aria-hidden="true"><span><Icon name={icon} size={34} /></span></div>;
}
