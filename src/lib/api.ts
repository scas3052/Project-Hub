import type { Config, Project, ProjectDraft, ProjectSummary } from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type CallOptions = {
  method?: 'GET' | 'POST';
  params?: Record<string, string>;
  body?: unknown;
  key?: string;
};

async function call<T>(action: string, options: CallOptions = {}): Promise<T> {
  const query = new URLSearchParams({ action, ...options.params });
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.key) headers['x-edit-key'] = options.key;
  let response: Response;
  try {
    response = await fetch(`/api?${query}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.');
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new ApiError(response.status, data.error || `Request failed (${response.status}).`);
  return data as T;
}

export const api = {
  config: () => call<Config>('config'),
  list: () => call<{ projects: ProjectSummary[] }>('list'),
  get: (slug: string) => call<{ project: Project | null }>('get', { params: { slug } }),
  checkKey: (key: string) => call<{ ok: boolean }>('check-key', { method: 'POST', key }),
  save: (slug: string, draft: ProjectDraft, key: string) =>
    call<{ project: Project }>('save', { method: 'POST', params: { slug }, body: draft, key }),
  addFiles: (slug: string, files: { pathname: string; name: string }[], key: string) =>
    call<{ project: Project }>('add-files', { method: 'POST', params: { slug }, body: { files }, key }),
  deleteFile: (slug: string, id: string, key: string) =>
    call<{ project: Project }>('delete-file', { method: 'POST', params: { slug }, body: { id }, key }),
  deleteProject: (slug: string, key: string) =>
    call<{ ok: true }>('delete-project', { method: 'POST', params: { slug }, body: {}, key }),
};
