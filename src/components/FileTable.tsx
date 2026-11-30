import { Download, Trash2 } from 'lucide-react';
import type { ProjectFile } from '../types';
import { downloadFile, openFile } from '../lib/file-urls';
import { formatBytes, fullDate, timeAgo } from '../lib/format';
import { useToast } from '../lib/toast';
import { FileIcon } from './FileIcon';

type Props = {
  slug: string;
  files: ProjectFile[];
  onDelete?: (file: ProjectFile) => void;
  busyId?: string | null;
};

export function FileTable({ slug, files, onDelete, busyId }: Props) {
  const toast = useToast();
  const run = (action: Promise<void>) =>
    action.catch((error) => toast(error instanceof Error ? error.message : 'Could not load the file.', 'error'));

  if (!files.length) {
    return <p className="files-empty muted">No files yet. Add documents, code, slides or zip files below.</p>;
  }
  return (
    <ul className="file-list">
      {files.map((file, i) => (
        <li key={file.id} className="file-row" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
          <FileIcon name={file.name} />
          <a
            className="file-name"
            href={`#${file.name}`}
            title={`Open ${file.name}`}
            onClick={(event) => {
              event.preventDefault();
              void run(openFile(slug, file));
            }}
          >
            {file.name}
          </a>
          <span className="file-size">{formatBytes(file.size)}</span>
          <time className="file-date" dateTime={file.uploadedAt} title={fullDate(file.uploadedAt)}>
            {timeAgo(file.uploadedAt)}
          </time>
          <span className="file-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void run(downloadFile(slug, file))}
              aria-label={`Download ${file.name}`}
              title="Download"
            >
              <Download size={16} />
            </button>
            {onDelete && (
              <button
                type="button"
                className="icon-btn danger"
                onClick={() => onDelete(file)}
                disabled={busyId === file.id}
                aria-label={`Delete ${file.name}`}
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
