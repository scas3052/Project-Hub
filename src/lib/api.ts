import {
  Bytes,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore/lite';
import type { Project, ProjectDraft, ProjectFile, ProjectSummary } from '../types';
import { db } from './firebase';
import { randomId } from './ids';
import { cleanText, firstHeading, MAX_README_CHARS, summarize } from './summary';

/*
 * Storage layout in Firestore (all reads and writes come straight from the browser):
 *   summaries/{slug}                  small record for the home page list
 *   projects/{slug}                   title, description, README and the file list
 *   projects/{slug}/chunks/{id}_{n}   the bytes of each attached file, in pieces under Firestore's 1 MiB document limit
 */

const CHUNK_BYTES = 800_000;
const BATCH_LIMIT = 400;
const PARALLEL = 5;

/** Runs `task` for 0..count-1 with a few in flight at once, stopping at the first failure. */
async function inParallel(count: number, task: (index: number) => Promise<void>): Promise<void> {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < count) {
      const index = next;
      next += 1;
      try {
        await task(index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  // Wait for every worker so no write is still in flight when a failed upload is cleaned up.
  const results = await Promise.allSettled(Array.from({ length: Math.min(PARALLEL, count) }, worker));
  const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failure) throw failure.reason;
}

function store(): Firestore {
  if (!db) throw new Error('Firebase is not configured yet.');
  return db;
}

/** Turns Firestore errors into messages a person can act on. */
async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code.includes('permission-denied')) {
      throw new Error('Firestore refused the request. Publish the rules from firestore.rules in your Firebase project.');
    }
    if (code.includes('resource-exhausted')) {
      throw new Error("Today's free Firestore quota is used up. It resets daily; try again later.");
    }
    if (code.includes('unavailable') || code.includes('failed-precondition')) {
      throw new Error('Could not reach Firestore. Check your connection and that Firestore is created in your Firebase project.');
    }
    throw error instanceof Error ? error : new Error('Something went wrong.');
  }
}

const projectRef = (slug: string) => doc(store(), 'projects', slug);
const summaryRef = (slug: string) => doc(store(), 'summaries', slug);
const chunkRef = (slug: string, fileId: string, index: number) =>
  doc(store(), 'projects', slug, 'chunks', `${fileId}_${index}`);

async function readProject(slug: string): Promise<Project | null> {
  const snapshot = await getDoc(projectRef(slug));
  return snapshot.exists() ? (snapshot.data() as Project) : null;
}

async function saveProject(project: Project): Promise<void> {
  const batch = writeBatch(store());
  batch.set(projectRef(project.slug), project);
  batch.set(summaryRef(project.slug), summarize(project));
  await batch.commit();
}

async function removeChunks(slug: string, files: Pick<ProjectFile, 'id' | 'chunks'>[]): Promise<void> {
  const refs = files.flatMap((file) => Array.from({ length: file.chunks }, (_, i) => chunkRef(slug, file.id, i)));
  for (let start = 0; start < refs.length; start += BATCH_LIMIT) {
    const batch = writeBatch(store());
    refs.slice(start, start + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

export const api = {
  list: () =>
    guard(async () => {
      const snapshot = await getDocs(query(collection(store(), 'summaries'), orderBy('updatedAt', 'desc')));
      return { projects: snapshot.docs.map((d) => d.data() as ProjectSummary) };
    }),

  get: (slug: string) => guard(async () => ({ project: await readProject(slug) })),

  save: (slug: string, draft: ProjectDraft) =>
    guard(async () => {
      if (draft.readme.length > MAX_README_CHARS) throw new Error('The README is too long.');
      const existing = await readProject(slug);
      const now = new Date().toISOString();
      const project: Project = {
        slug,
        title: cleanText(draft.title, 120) || firstHeading(draft.readme) || slug,
        description: cleanText(draft.description, 300),
        readme: draft.readme,
        files: existing?.files ?? [],
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await saveProject(project);
      return { project };
    }),

  /** Writes one file into the project's chunks collection. The file shows up once addFiles records it. */
  uploadFile: (slug: string, file: File, onProgress: (percent: number) => void) =>
    guard(async (): Promise<ProjectFile> => {
      const id = randomId();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK_BYTES));
      try {
        let done = 0;
        await inParallel(chunks, async (i) => {
          const part = bytes.slice(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES);
          await setDoc(chunkRef(slug, id, i), { data: Bytes.fromUint8Array(part) });
          done += 1;
          onProgress((done / chunks) * 100);
        });
      } catch (error) {
        await removeChunks(slug, [{ id, chunks }]).catch(() => undefined);
        throw error;
      }
      return {
        id,
        name: cleanText(file.name, 200) || 'file',
        size: file.size,
        contentType: file.type || 'application/octet-stream',
        chunks,
        uploadedAt: new Date().toISOString(),
      };
    }),

  addFiles: (slug: string, files: ProjectFile[]) =>
    guard(async () => {
      const project = await readProject(slug);
      if (!project) throw new Error('Project not found.');
      const names = new Set(files.map((f) => f.name.toLowerCase()));
      const replaced = project.files.filter((f) => names.has(f.name.toLowerCase()));
      project.files = [...project.files.filter((f) => !replaced.includes(f)), ...files].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      );
      project.updatedAt = new Date().toISOString();
      await saveProject(project);
      await removeChunks(slug, replaced).catch(() => undefined);
      return { project };
    }),

  deleteFile: (slug: string, id: string) =>
    guard(async () => {
      const project = await readProject(slug);
      if (!project) throw new Error('Project not found.');
      const file = project.files.find((f) => f.id === id);
      if (!file) throw new Error('File not found.');
      project.files = project.files.filter((f) => f !== file);
      project.updatedAt = new Date().toISOString();
      await saveProject(project);
      await removeChunks(slug, [file]).catch(() => undefined);
      return { project };
    }),

  deleteProject: (slug: string) =>
    guard(async () => {
      const chunks = await getDocs(collection(store(), 'projects', slug, 'chunks'));
      for (let start = 0; start < chunks.docs.length; start += BATCH_LIMIT) {
        const batch = writeBatch(store());
        chunks.docs.slice(start, start + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      const batch = writeBatch(store());
      batch.delete(projectRef(slug));
      batch.delete(summaryRef(slug));
      await batch.commit();
      return { ok: true as const };
    }),

  /** Reads a file's chunks back and joins them into one Blob. */
  readFile: (slug: string, file: ProjectFile) =>
    guard(async () => {
      const parts: Uint8Array[] = new Array(file.chunks);
      await inParallel(file.chunks, async (i) => {
        const snapshot = await getDoc(chunkRef(slug, file.id, i));
        if (!snapshot.exists()) throw new Error(`${file.name} is incomplete in storage.`);
        parts[i] = (snapshot.data().data as Bytes).toUint8Array();
      });
      return new Blob(parts as BlobPart[], { type: file.contentType });
    }),
};
