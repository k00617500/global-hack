import { CONTACT_FIELDS } from '../shop/contact.ts';
import { LANGUAGES, translated } from '../shop/languages.ts';
import type { Contact } from '../shop/types.ts';
import { TextField } from './fields.tsx';

export function ContactFields({ value, onChange }: { readonly value: Contact; readonly onChange: (next: Contact) => void }) {
  return <div className="contact-fields">{CONTACT_FIELDS.map(([key, label, max]) => (key !== 'language'
    ? <TextField key={key} label={`${label} (optional)`} value={value[key] ?? ''} max={max} onChange={(v) => onChange({ ...value, [key]: v })} />
    : <label key={key} className="language-pick"><span className="field-label">{label} (optional)</span>
      <select value={value.language ?? ''} onChange={(e) => onChange({ ...value, language: e.target.value })}><option value="">Choose a language</option>{value.language && !LANGUAGES.includes(value.language) && <option>{value.language}</option>}{LANGUAGES.map((n) => <option key={n}>{n}</option>)}</select>
      {!translated(value.language) && <small className="muted">Menus are not translated into {value.language} yet, so they stay in English.</small>}</label>))}</div>;
}
