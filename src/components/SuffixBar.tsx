import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BASE } from '../lib/config';
import { isValidSlug, toSlug, typingSlug } from '../lib/slug';

export function SuffixBar({ autoFocus = false }: { autoFocus?: boolean }) {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const host = typeof window !== 'undefined' ? window.location.host + BASE : '/';

  function submit(event: FormEvent) {
    event.preventDefault();
    const slug = toSlug(value);
    if (!isValidSlug(slug)) {
      setError(slug ? 'That name is reserved. Try another.' : 'Type a name for the link first.');
      return;
    }
    navigate(`/${slug}`);
  }

  return (
    <form className="suffix" onSubmit={submit}>
      <label className="suffix-field">
        <span className="suffix-host">{host}</span>
        <input
          className="suffix-input"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => {
            setValue(typingSlug(e.target.value));
            setError('');
          }}
          placeholder="my-project"
          aria-label="Project link name"
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
        />
      </label>
      <button type="submit" className="btn btn-primary suffix-go">
        Open <ArrowRight size={18} aria-hidden />
      </button>
      {error && <p className="form-error suffix-error">{error}</p>}
    </form>
  );
}
