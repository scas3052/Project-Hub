import { Download, Trash2 } from 'lucide-react';
import type { ProjectFile } from '../types';
import { formatBytes, fullDate, timeAgo } from '../lib/format';
import { FileIcon } from './FileIcon';

type Props = {
  files: ProjectFile[];
  onDelete?: (file: ProjectFile) => void;
  busyId?: string | null;
};

export function FileTable({ files, onDelete, busyId }: Props) {
  if (!files.length) {
    return <p className="files-empty muted">No files yet. Add documents, code, slides or zip files below.</p>;
  }
  return (
    <ul className="file-list">
      {files.map((file, i) => (
        <li key={file.id} className="file-row" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
          <FileIcon name={file.name} />
          <a className="file-name" href={file.url} target="_blank" rel="noopener noreferrer" title={`Open ${file.name}`}>
            {file.name}
          </a>
          <span className="file-size">{formatBytes(file.size)}</span>
          <time className="file-date" dateTime={file.uploadedAt} title={fullDate(file.uploadedAt)}>
            {timeAgo(file.uploadedAt)}
          </time>
          <span className="file-actions">
            <a className="icon-btn" href={file.downloadUrl} download={file.name} aria-label={`Download ${file.name}`} title="Download">
              <Download size={16} />
            </a>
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
