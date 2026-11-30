import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { api, ApiError } from './api';

const STORAGE_KEY = 'project-hub:edit-key';

/** Thrown when the person closes the edit-key dialog; callers stop quietly. */
export class EditCancelled extends Error {
  constructor() {
    super('Cancelled');
  }
}

type EditKeyApi = {
  required: boolean;
  unlocked: boolean;
  /** Runs a change with the edit key, asking for it first when needed. */
  withKey: <T>(run: (key: string) => Promise<T>) => Promise<T>;
  forget: () => void;
};

const EditKeyContext = createContext<EditKeyApi>({
  required: false,
  unlocked: true,
  withKey: (run) => run(''),
  forget: () => undefined,
});

function readStored(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeStored(value: string) {
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, value);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: the key lives for this visit only */
  }
}

type Pending = { message: string; resolve: (key: string) => void; reject: (error: Error) => void };

export function EditKeyProvider({ required, children }: { required: boolean; children: ReactNode }) {
  const [key, setKey] = useState(() => (required ? readStored() : ''));
  const keyRef = useRef(key);
  const [pending, setPending] = useState<Pending | null>(null);
  const [value, setValue] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  const remember = useCallback((next: string) => {
    keyRef.current = next;
    setKey(next);
    writeStored(next);
  }, []);

  const ask = useCallback(
    (message: string) =>
      new Promise<string>((resolve, reject) => {
        setValue('');
        setError('');
        setPending({ message, resolve, reject });
      }),
    [],
  );

  const withKey = useCallback(
    async <T,>(run: (key: string) => Promise<T>): Promise<T> => {
      if (!required) return run('');
      const current = keyRef.current || (await ask('Enter the edit key to make changes.'));
      try {
        return await run(current);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 401)) throw err;
        remember('');
        const retry = await ask('That key did not work. Enter the edit key again.');
        return run(retry);
      }
    },
    [ask, remember, required],
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!pending || !value.trim()) return;
    setChecking(true);
    setError('');
    try {
      const { ok } = await api.checkKey(value.trim());
      if (!ok) {
        setError('That key is not right.');
        return;
      }
      remember(value.trim());
      pending.resolve(value.trim());
      setPending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the key.');
    } finally {
      setChecking(false);
    }
  }

  function cancel() {
    pending?.reject(new EditCancelled());
    setPending(null);
  }

  return (
    <EditKeyContext.Provider value={{ required, unlocked: !required || !!key, withKey, forget: () => remember('') }}>
      {children}
      {pending && (
        <div className="modal-backdrop" onMouseDown={cancel}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-key-title"
            onMouseDown={(e) => e.stopPropagation()}
            onSubmit={submit}
          >
            <div className="modal-icon">
              <KeyRound size={22} aria-hidden />
            </div>
            <h2 id="edit-key-title">Edit key</h2>
            <p className="muted">{pending.message}</p>
            <input
              className="input"
              type="password"
              autoFocus
              autoComplete="current-password"
              placeholder="Edit key"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && cancel()}
              aria-label="Edit key"
            />
            {error && <p className="form-error">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={cancel}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={checking || !value.trim()}>
                {checking ? <Loader2 size={16} className="spin" aria-hidden /> : null}
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
    </EditKeyContext.Provider>
  );
}

export function useEditKey() {
  return useContext(EditKeyContext);
}
