import type { Mode } from '../types';
import { ApiError } from './api';

export function randomId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Keeps file names readable but safe inside a storage path and a URL. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._()\- ]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return (cleaned || 'file').slice(0, 120);
}

type UploadArgs = {
  file: File;
  slug: string;
  mode: Mode;
  editKey: string;
  onProgress: (percent: number) => void;
};

/** Uploads one file straight to storage and returns where it landed. */
export async function uploadFile({ file, slug, mode, editKey, onProgress }: UploadArgs): Promise<string> {
  const pathname = `projects/${slug}/files/${randomId()}/${safeFileName(file.name)}`;

  if (mode === 'blob') {
    // Loaded only when needed; sends the file directly from the browser to Vercel Blob.
    const { upload } = await import('@vercel/blob/client');
    const blob = await upload(pathname, file, {
      access: 'public',
      handleUploadUrl: '/api?action=upload-token',
      clientPayload: JSON.stringify({ slug }),
      headers: editKey ? { 'x-edit-key': editKey } : undefined,
      contentType: file.type || undefined,
      multipart: file.size > 8 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => onProgress(percentage),
    });
    return blob.pathname;
  }

  // Local development: the dev server writes the file into .data/
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const query = new URLSearchParams({ action: 'local-upload', slug, pathname });
    xhr.open('POST', `/api?${query}`);
    if (editKey) xhr.setRequestHeader('x-edit-key', editKey);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress((event.loaded / event.total) * 100);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Upload failed (${xhr.status}).`;
      try {
        message = (JSON.parse(xhr.responseText) as { error?: string }).error || message;
      } catch {
        /* keep the default message */
      }
      reject(new ApiError(xhr.status, message));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Upload failed. Check your connection.'));
    xhr.send(file);
  });
  onProgress(100);
  return pathname;
}
