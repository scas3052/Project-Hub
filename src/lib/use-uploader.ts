import { useCallback, useState } from 'react';
import type { Project } from '../types';
import type { UploadItem } from '../components/UploadZone';
import { api, ApiError } from './api';
import { useConfig } from './config';
import { randomId, uploadFile } from './upload';

/** Uploads files one by one, shows progress, then adds them to the project in one save. */
export function useUploader(slug: string) {
  const config = useConfig();
  const [items, setItems] = useState<UploadItem[]>([]);

  const patch = useCallback((key: string, change: Partial<UploadItem>) => {
    setItems((all) => all.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  const run = useCallback(
    async (files: File[], editKey: string): Promise<Project | null> => {
      const batch: UploadItem[] = files.map((file) => ({ key: randomId(), name: file.name, percent: 0, state: 'waiting' }));
      setItems((all) => [...all.filter((item) => item.state === 'uploading' || item.state === 'waiting'), ...batch]);
      const maxBytes = config.maxUploadMb * 1024 * 1024;
      const uploaded: { pathname: string; name: string }[] = [];
      let authFailed = false;

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const item = batch[i];
        if (file.size > maxBytes) {
          patch(item.key, { state: 'failed', error: `Over ${config.maxUploadMb} MB` });
          continue;
        }
        patch(item.key, { state: 'uploading' });
        try {
          const pathname = await uploadFile({
            file,
            slug,
            mode: config.mode,
            editKey,
            onProgress: (percent) => patch(item.key, { percent: Math.min(99, percent) }),
          });
          uploaded.push({ pathname, name: file.name });
          patch(item.key, { state: 'done', percent: 100 });
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) authFailed = true;
          patch(item.key, { state: 'failed', error: error instanceof Error ? error.message : 'Failed' });
        }
      }

      if (!uploaded.length) {
        // A wrong edit key makes every upload fail; let the caller ask for the key again.
        if (config.editKeyRequired && (authFailed || !(await api.checkKey(editKey).then((r) => r.ok, () => true)))) {
          setItems((all) => all.filter((item) => !batch.some((b) => b.key === item.key)));
          throw new ApiError(401, 'Edit key is missing or wrong.');
        }
        return null;
      }
      const { project } = await api.addFiles(slug, uploaded, editKey);
      window.setTimeout(() => setItems((all) => all.filter((item) => item.state !== 'done')), 2500);
      return project;
    },
    [config, patch, slug],
  );

  return { items, run };
}
