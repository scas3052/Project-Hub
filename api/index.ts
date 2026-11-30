/**
 * Project Hub API: one Vercel Function that answers every `/api?action=...` call.
 *
 * Storage
 *   - Vercel Blob (on Vercel): used when BLOB_READ_WRITE_TOKEN is set.
 *   - Local folder `.data/` (only for `npm run dev`): used when there is no Blob token
 *     and the code is not running on Vercel.
 *
 * What is stored
 *   index.json                               list of all projects, for the home page
 *   projects/<slug>/project.json             title, description, README and the file list
 *   projects/<slug>/files/<id>/<file name>   the attached files themselves
 *
 * Optional env vars
 *   EDIT_KEY        when set, every change needs this key (viewing stays open)
 *   MAX_UPLOAD_MB   largest single attachment, default 100
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { put, head, del, list, BlobNotFoundError } from '@vercel/blob';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';

type ProjectFile = {
  id: string;
  name: string;
  pathname: string;
  url: string;
  downloadUrl: string;
  size: number;
  contentType: string;
  uploadedAt: string;
};

type Project = {
  slug: string;
  title: string;
  description: string;
  readme: string;
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
};

type ProjectSummary = {
  slug: string;
  title: string;
  description: string;
  excerpt: string;
  fileCount: number;
  totalSize: number;
  updatedAt: string;
};

type Index = { projects: ProjectSummary[] };
type Mode = 'blob' | 'local' | 'missing';

type FileInfo = { url: string; downloadUrl: string; size: number; contentType: string };

interface Driver {
  readJson<T>(pathname: string): Promise<T | null>;
  writeJson(pathname: string, data: unknown): Promise<void>;
  fileInfo(pathname: string): Promise<FileInfo | null>;
  remove(pathnames: string[]): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const RESERVED = new Set(['api', 'assets', 'index.html', 'favicon.svg', 'robots.txt', 'sitemap.xml']);
const MAX_README_CHARS = 500_000;
const MAX_FILES_PER_REQUEST = 50;
const LOCAL_DIR = path.join(process.cwd(), '.data');

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ settings */

function maxUploadMb(): number {
  const value = Number(process.env.MAX_UPLOAD_MB);
  return Number.isFinite(value) && value > 0 ? value : 100;
}

function editKey(): string {
  return (process.env.EDIT_KEY ?? '').trim();
}

function keyMatches(given: string | null): boolean {
  const expected = editKey();
  if (!expected) return true;
  if (!given) return false;
  const a = createHash('sha256').update(given.trim()).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function requireKey(request: Request): void {
  if (!keyMatches(request.headers.get('x-edit-key'))) {
    throw new HttpError(401, 'Edit key is missing or wrong.');
  }
}

function storageMode(): { mode: Mode; reason: 'no-store' | 'no-rw-token' | null } {
  if (process.env.BLOB_READ_WRITE_TOKEN) return { mode: 'blob', reason: null };
  if (process.env.VERCEL) {
    return { mode: 'missing', reason: process.env.BLOB_STORE_ID ? 'no-rw-token' : 'no-store' };
  }
  return { mode: 'local', reason: null };
}

/* ------------------------------------------------------- Vercel Blob storage */

async function headOrNull(pathname: string) {
  try {
    return await head(pathname);
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

const blobDriver: Driver = {
  async readJson<T>(pathname: string): Promise<T | null> {
    const meta = await headOrNull(pathname);
    if (!meta) return null;
    // Public blob URLs are cached by the CDN. A version tag in the query string
    // makes every saved version its own URL, so reads never see an old copy.
    const version = encodeURIComponent(meta.etag || String(new Date(meta.uploadedAt).getTime()));
    const response = await fetch(`${meta.url}?v=${version}`);
    if (response.status === 404) return null;
    if (response.status === 401 || response.status === 403) {
      throw new Error('The Blob store looks private. Project Hub needs a store created with Public access.');
    }
    if (!response.ok) throw new Error(`Could not read ${pathname} (${response.status}).`);
    return (await response.json()) as T;
  },
  async writeJson(pathname, data) {
    await put(pathname, JSON.stringify(data), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    });
  },
  async fileInfo(pathname) {
    const meta = await headOrNull(pathname);
    if (!meta) return null;
    return { url: meta.url, downloadUrl: meta.downloadUrl, size: meta.size, contentType: meta.contentType };
  },
  async remove(pathnames) {
    if (pathnames.length) await del(pathnames);
  },
  async removePrefix(prefix) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      if (page.blobs.length) await del(page.blobs.map((blob) => blob.url));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  },
};

/* ---------------------------------------------- local folder (npm run dev) */

function localPath(pathname: string): string {
  const full = path.resolve(LOCAL_DIR, pathname);
  if (!full.startsWith(LOCAL_DIR + path.sep)) throw new HttpError(400, 'Invalid path.');
  return full;
}

function localUrl(pathname: string): string {
  return `/api?action=local-file&path=${encodeURIComponent(pathname)}`;
}

const localDriver: Driver = {
  async readJson<T>(pathname: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(localPath(pathname), 'utf8')) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  },
  async writeJson(pathname, data) {
    const file = localPath(pathname);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2));
  },
  async fileInfo(pathname) {
    try {
      const stat = await fs.stat(localPath(pathname));
      const url = localUrl(pathname);
      return { url, downloadUrl: `${url}&download=1`, size: stat.size, contentType: guessType(pathname) };
    } catch {
      return null;
    }
  },
  async remove(pathnames) {
    await Promise.all(pathnames.map((p) => fs.rm(localPath(p), { force: true })));
  },
  async removePrefix(prefix) {
    await fs.rm(localPath(prefix), { recursive: true, force: true });
  },
};

const TYPES: Record<string, string> = {
  md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json', html: 'text/html',
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  svg: 'image/svg+xml', webp: 'image/webp', zip: 'application/zip', mp4: 'video/mp4', mp3: 'audio/mpeg',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function guessType(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return TYPES[ext] ?? 'application/octet-stream';
}

/* ------------------------------------------------------------------ helpers */

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function readBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, 'Request body must be JSON.');
  }
}

function slugParam(url: URL): string {
  const slug = (url.searchParams.get('slug') ?? '').trim();
  if (!SLUG_RE.test(slug) || RESERVED.has(slug)) throw new HttpError(400, 'That is not a valid project link.');
  return slug;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function firstHeading(readme: string): string {
  const match = /^#\s+(.+)$/m.exec(readme);
  return match ? match[1].replace(/[#*_`]/g, '').trim().slice(0, 120) : '';
}

function excerptOf(readme: string): string {
  const paragraph =
    readme
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith('#') && !/^[-*_=\s]{3,}$/.test(p)) ?? '';
  const clean = paragraph.replace(/[#>*_`~|]/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > 160 ? `${clean.slice(0, 157).trimEnd()}…` : clean;
}

function summarize(project: Project): ProjectSummary {
  return {
    slug: project.slug,
    title: project.title,
    description: project.description,
    excerpt: excerptOf(project.readme),
    fileCount: project.files.length,
    totalSize: project.files.reduce((sum, file) => sum + file.size, 0),
    updatedAt: project.updatedAt,
  };
}

const projectPath = (slug: string) => `projects/${slug}/project.json`;

async function readProject(d: Driver, slug: string): Promise<Project | null> {
  return d.readJson<Project>(projectPath(slug));
}

async function readIndex(d: Driver): Promise<Index> {
  const index = await d.readJson<Index>('index.json');
  return index && Array.isArray(index.projects) ? index : { projects: [] };
}

async function updateIndex(d: Driver, slug: string, summary: ProjectSummary | null): Promise<void> {
  const index = await readIndex(d);
  const projects = index.projects.filter((p) => p.slug !== slug);
  if (summary) projects.push(summary);
  projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  await d.writeJson('index.json', { projects });
}

async function saveProject(d: Driver, project: Project): Promise<void> {
  await d.writeJson(projectPath(project.slug), project);
  await updateIndex(d, project.slug, summarize(project));
}

function checkUploadPath(pathname: string, slug: string): void {
  if (!pathname.startsWith(`projects/${slug}/files/`) || pathname.includes('..') || pathname.includes('\\')) {
    throw new HttpError(400, 'Invalid file path.');
  }
}

function payloadSlug(payload: unknown): string {
  if (typeof payload !== 'string') return '';
  try {
    const parsed = JSON.parse(payload) as { slug?: unknown };
    return typeof parsed.slug === 'string' && SLUG_RE.test(parsed.slug) ? parsed.slug : '';
  } catch {
    return '';
  }
}

/* ------------------------------------------------------------------ actions */

async function saveAction(request: Request, d: Driver, slug: string): Promise<Response> {
  requireKey(request);
  const body = await readBody<{ title?: unknown; description?: unknown; readme?: unknown }>(request);
  const readme = typeof body.readme === 'string' ? body.readme : '';
  if (readme.length > MAX_README_CHARS) throw new HttpError(413, 'The README is too long.');
  const existing = await readProject(d, slug);
  const now = new Date().toISOString();
  const project: Project = {
    slug,
    title: text(body.title, 120) || firstHeading(readme) || slug,
    description: text(body.description, 300),
    readme,
    files: existing?.files ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await saveProject(d, project);
  return json({ project });
}

async function addFilesAction(request: Request, d: Driver, slug: string): Promise<Response> {
  requireKey(request);
  const body = await readBody<{ files?: unknown }>(request);
  const items = (Array.isArray(body.files) ? body.files : []) as Array<{ pathname?: unknown; name?: unknown }>;
  if (!items.length || items.length > MAX_FILES_PER_REQUEST) {
    throw new HttpError(400, `Send between 1 and ${MAX_FILES_PER_REQUEST} files at a time.`);
  }
  const project = await readProject(d, slug);
  if (!project) throw new HttpError(404, 'Project not found.');

  const now = new Date().toISOString();
  const replaced: string[] = [];
  for (const item of items) {
    const pathname = typeof item.pathname === 'string' ? item.pathname : '';
    checkUploadPath(pathname, slug);
    const info = await d.fileInfo(pathname);
    if (!info) throw new HttpError(400, `Upload not found: ${pathname.split('/').pop()}`);
    const name = text(item.name, 200) || pathname.split('/').pop() || 'file';
    const same = project.files.filter((f) => f.name.toLowerCase() === name.toLowerCase() && f.pathname !== pathname);
    replaced.push(...same.map((f) => f.pathname));
    project.files = project.files.filter((f) => !same.includes(f) && f.pathname !== pathname);
    project.files.push({
      id: randomUUID().replace(/-/g, '').slice(0, 12),
      name,
      pathname,
      url: info.url,
      downloadUrl: info.downloadUrl,
      size: info.size,
      contentType: info.contentType,
      uploadedAt: now,
    });
  }
  project.files.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  project.updatedAt = now;
  await saveProject(d, project);
  if (replaced.length) await d.remove(replaced).catch(() => undefined);
  return json({ project });
}

async function deleteFileAction(request: Request, d: Driver, slug: string): Promise<Response> {
  requireKey(request);
  const body = await readBody<{ id?: unknown }>(request);
  const project = await readProject(d, slug);
  if (!project) throw new HttpError(404, 'Project not found.');
  const file = project.files.find((f) => f.id === body.id);
  if (!file) throw new HttpError(404, 'File not found.');
  project.files = project.files.filter((f) => f !== file);
  project.updatedAt = new Date().toISOString();
  await saveProject(d, project);
  await d.remove([file.pathname]).catch(() => undefined);
  return json({ project });
}

async function deleteProjectAction(request: Request, d: Driver, slug: string): Promise<Response> {
  requireKey(request);
  await d.removePrefix(`projects/${slug}/`);
  await updateIndex(d, slug, null);
  return json({ ok: true });
}

/** Vercel Blob client uploads: the browser asks here for a short-lived upload token. */
async function uploadTokenAction(request: Request): Promise<Response> {
  const body = await readBody<HandleUploadBody>(request);
  if (body.type === 'blob.generate-client-token') requireKey(request);
  const limit = maxUploadMb();
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const slug = payloadSlug(clientPayload);
        if (!slug) throw new Error('Missing project link.');
        checkUploadPath(pathname, slug);
        return {
          maximumSizeInBytes: limit * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
    });
    return json(result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, error instanceof Error ? error.message : 'Upload was refused.');
  }
}

async function localUploadAction(request: Request, url: URL, slug: string): Promise<Response> {
  requireKey(request);
  const pathname = url.searchParams.get('pathname') ?? '';
  checkUploadPath(pathname, slug);
  const data = Buffer.from(await request.arrayBuffer());
  const limit = maxUploadMb();
  if (data.length > limit * 1024 * 1024) throw new HttpError(413, `Files must be smaller than ${limit} MB.`);
  const file = localPath(pathname);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
  return json({ pathname });
}

async function localFileAction(url: URL): Promise<Response> {
  const pathname = url.searchParams.get('path') ?? '';
  if (!pathname.startsWith('projects/')) throw new HttpError(400, 'Invalid path.');
  const file = localPath(pathname);
  let data: Buffer;
  try {
    data = await fs.readFile(file);
  } catch {
    throw new HttpError(404, 'File not found.');
  }
  const name = pathname.split('/').pop() ?? 'file';
  const disposition = url.searchParams.get('download') ? 'attachment' : 'inline';
  const body = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  return new Response(body, {
    headers: {
      'content-type': guessType(name),
      'content-disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
      'cache-control': 'no-store',
    },
  });
}

/* ------------------------------------------------------------------- router */

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const action = url.searchParams.get('action') ?? '';
  const method = request.method.toUpperCase();
  const { mode, reason } = storageMode();

  if (action === 'config') {
    return json({ mode, reason, editKeyRequired: editKey() !== '', maxUploadMb: maxUploadMb() });
  }
  if (mode === 'missing') {
    throw new HttpError(503, 'Storage is not connected yet. Connect a Vercel Blob store to this project.');
  }
  const d = mode === 'blob' ? blobDriver : localDriver;

  if (method === 'GET') {
    if (action === 'list') return json(await readIndex(d));
    if (action === 'get') return json({ project: await readProject(d, slugParam(url)) });
    if (action === 'local-file' && mode === 'local') return localFileAction(url);
    throw new HttpError(404, 'Unknown action.');
  }
  if (method !== 'POST') throw new HttpError(405, 'Method not allowed.');

  switch (action) {
    case 'check-key':
      return json({ ok: keyMatches(request.headers.get('x-edit-key')) });
    case 'save':
      return saveAction(request, d, slugParam(url));
    case 'add-files':
      return addFilesAction(request, d, slugParam(url));
    case 'delete-file':
      return deleteFileAction(request, d, slugParam(url));
    case 'delete-project':
      return deleteProjectAction(request, d, slugParam(url));
    case 'upload-token':
      if (mode === 'blob') return uploadTokenAction(request);
      break;
    case 'local-upload':
      if (mode === 'local') return localUploadAction(request, url, slugParam(url));
      break;
  }
  throw new HttpError(404, 'Unknown action.');
}

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      return await route(request);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error('[project-hub]', error);
      return json({ error: error instanceof Error ? error.message : 'Something went wrong.' }, 500);
    }
  },
};
