import { useRef, useState } from 'react';
import { Eye, FileUp, PencilLine } from 'lucide-react';
import type { ProjectFile } from '../types';
import { Markdown } from './Markdown';

type Props = {
  value: string;
  onChange: (value: string) => void;
  files?: ProjectFile[];
  onSaveShortcut?: () => void;
};

export function ReadmeEditor({ value, onChange, files, onSaveShortcut }: Props) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const picker = useRef<HTMLInputElement>(null);
  const [loadError, setLoadError] = useState('');

  async function loadFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setLoadError('That file is too big for a README (2 MB max).');
      return;
    }
    setLoadError('');
    onChange(await file.text());
    setTab('preview');
  }

  return (
    <div className="editor">
      <div className="editor-bar">
        <div className="tabs" role="tablist" aria-label="README editor">
          <button type="button" role="tab" aria-selected={tab === 'write'} className={`tab${tab === 'write' ? ' active' : ''}`} onClick={() => setTab('write')}>
            <PencilLine size={15} aria-hidden /> Write
          </button>
          <button type="button" role="tab" aria-selected={tab === 'preview'} className={`tab${tab === 'preview' ? ' active' : ''}`} onClick={() => setTab('preview')}>
            <Eye size={15} aria-hidden /> Preview
          </button>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => picker.current?.click()}>
          <FileUp size={15} aria-hidden /> Load README file
        </button>
        <input
          ref={picker}
          type="file"
          accept=".md,.markdown,.mdx,.txt,text/markdown,text/plain"
          hidden
          data-testid="readme-input"
          onChange={(e) => {
            void loadFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {loadError && <p className="form-error">{loadError}</p>}
      {tab === 'write' ? (
        <textarea
          className="editor-text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && onSaveShortcut) {
              e.preventDefault();
              onSaveShortcut();
            }
          }}
          spellCheck
          placeholder="Describe the project in Markdown: what it is, how it works, how to run it…"
          aria-label="README (Markdown)"
        />
      ) : (
        <div className="editor-preview">
          <Markdown source={value} files={files} />
        </div>
      )}
      <div className="editor-foot muted small">Markdown supported, including tables, task lists, code blocks and HTML.</div>
    </div>
  );
}
