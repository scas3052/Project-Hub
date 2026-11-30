import { useRef, useState, type DragEvent } from 'react';
import { CloudUpload } from 'lucide-react';

type Props = {
  onFiles: (files: File[]) => void;
  maxUploadMb: number;
  disabled?: boolean;
};

export function UploadZone({ onFiles, maxUploadMb, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (files.length) onFiles(files);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    if (!disabled) take(event.dataTransfer.files);
  }

  return (
    <div
      className={`dropzone${over ? ' is-over' : ''}${disabled ? ' is-disabled' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <CloudUpload size={26} aria-hidden className="dropzone-icon" />
      <div>
        <strong>Drop files here</strong> or{' '}
        <button type="button" className="link-btn" onClick={() => input.current?.click()} disabled={disabled}>
          browse
        </button>
        <div className="muted small">Any type: docs, code, slides, zip. Up to {maxUploadMb} MB each.</div>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export type UploadItem = { key: string; name: string; percent: number; state: 'waiting' | 'uploading' | 'done' | 'failed'; error?: string };

export function UploadProgress({ items }: { items: UploadItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="upload-list" aria-label="Uploads">
      {items.map((item) => (
        <li key={item.key} className={`upload-item state-${item.state}`}>
          <span className="upload-name">{item.name}</span>
          <span className="upload-state">
            {item.state === 'failed' ? item.error || 'Failed' : item.state === 'done' ? 'Done' : `${Math.round(item.percent)}%`}
          </span>
          <span className="upload-bar" style={{ ['--pct' as string]: `${item.state === 'done' ? 100 : item.percent}%` }} />
        </li>
      ))}
    </ul>
  );
}
