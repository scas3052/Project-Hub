import { useEffect, useMemo, useState } from 'react';
import type { LinkedFile, ProjectFile } from '../types';
import { api } from './api';

// Pages that could run scripts are shown as plain text so an attached .html file can't run on this site.
const SCRIPTABLE = /^(text\/html|application\/xhtml\+xml|text\/xml|application\/xml)\b/i;

const urls = new Map<string, Promise<string>>();

/** Downloads a file's chunks once and returns a local blob: URL for it. */
export function fileUrl(slug: string, file: ProjectFile): Promise<string> {
  const key = `${slug}/${file.id}`;
  let pending = urls.get(key);
  if (!pending) {
    pending = api
      .readFile(slug, file)
      .then((blob) => URL.createObjectURL(SCRIPTABLE.test(blob.type) ? new Blob([blob], { type: 'text/plain' }) : blob));
    pending.catch(() => urls.delete(key));
    urls.set(key, pending);
  }
  return pending;
}

export async function openFile(slug: string, file: ProjectFile): Promise<void> {
  // Opened before the download so the browser treats it as a click, not a blocked pop-up.
  const tab = window.open('', '_blank');
  try {
    const url = await fileUrl(slug, file);
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export async function downloadFile(slug: string, file: ProjectFile): Promise<void> {
  const link = document.createElement('a');
  link.href = await fileUrl(slug, file);
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Loads only the files a README mentions by name, so viewing a project doesn't download every attachment. */
export function useLinkedFiles(slug: string, files: ProjectFile[], readme: string): LinkedFile[] {
  const wantedIds = files
    .filter((file) => readme.toLowerCase().includes(file.name.toLowerCase()))
    .map((file) => file.id)
    .join(',');
  // Keyed by the matching ids, so keystrokes that don't change the set don't refetch.
  const wanted = useMemo(() => files.filter((file) => wantedIds.split(',').includes(file.id)), [files, wantedIds]);
  const [linked, setLinked] = useState<LinkedFile[]>([]);

  useEffect(() => {
    let live = true;
    void Promise.all(
      wanted.map((file) =>
        fileUrl(slug, file).then(
          (url): LinkedFile => ({ name: file.name, url }),
          () => null,
        ),
      ),
    ).then((result) => live && setLinked(result.filter((item): item is LinkedFile => item !== null)));
    return () => {
      live = false;
    };
  }, [slug, wanted]);

  return linked;
}
