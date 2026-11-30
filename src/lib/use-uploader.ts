import { useCallback, useState } from 'react';
import type { Project, ProjectFile } from '../types';
import type { UploadItem } from '../components/UploadZone';
import { api } from './api';
import { MAX_UPLOAD_MB } from './config';
import { randomId } from './ids';

/** Uploads files one by one, shows progress, then adds them to the project in one save. */
export function useUploader(slug: string) {
  const [items, setItems] = useState<UploadItem[]>([]);

  const patch = useCallback((key: string, change: Partial<UploadItem>) => {
    setItems((all) => all.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  const run = useCallback(
    async (files: File[]): Promise<Project | null> => {
      const batch: UploadItem[] = files.map((file) => ({ key: randomId(), name: file.name, percent: 0, state: 'waiting' }));
      setItems((all) => [...all.filter((item) => item.state === 'uploading' || item.state === 'waiting'), ...batch]);
      const maxBytes = MAX_UPLOAD_MB * 1024 * 1024;
      const uploaded: ProjectFile[] = [];

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const item = batch[i];
        if (file.size > maxBytes) {
          patch(item.key, { state: 'failed', error: `Over ${MAX_UPLOAD_MB} MB` });
          continue;
        }
        patch(item.key, { state: 'uploading' });
        try {
          uploaded.push(await api.uploadFile(slug, file, (percent) => patch(item.key, { percent: Math.min(99, percent) })));
          patch(item.key, { state: 'done', percent: 100 });
        } catch (error) {
          patch(item.key, { state: 'failed', error: error instanceof Error ? error.message : 'Failed' });
        }
      }

      if (!uploaded.length) return null;
      const { project } = await api.addFiles(slug, uploaded);
      window.setTimeout(() => setItems((all) => all.filter((item) => item.state !== 'done')), 2500);
      return project;
    },
    [patch, slug],
  );

  return { items, run };
}
