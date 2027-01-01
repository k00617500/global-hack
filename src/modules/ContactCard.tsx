import { CONTACT_FIELDS, contactOf } from '../shop/contact.ts';
import { useDesk } from './nav.tsx';

/** For the shop and the press: how to reach the customer of this order. */
export function ContactCard({ id }: { readonly id: string }) {
  const { db, me } = useDesk();
  const person = db.people.find((p) => p.id === id);
  const contact = person && contactOf(person);
  // A demo account opens without a PIN, so it never shows a real customer's details.
  if (me.role === 'customer' || !person || !contact || (me.demo && !person.demo)) return null;
  return (
    <section className="panel contact-card"><h2>Reach {person.name}</h2>
      <dl>{CONTACT_FIELDS.filter(([key]) => contact[key]).map(([key, label]) => <div key={key} style={{ display: 'contents' }}><dt>{label}</dt><dd>{contact[key]}</dd></div>)}</dl>
    </section>
  );
}
