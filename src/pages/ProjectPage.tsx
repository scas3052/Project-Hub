import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Copy,
  Files,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Project, ProjectDraft, ProjectFile } from '../types';
import { api } from '../lib/api';
import { useConfig } from '../lib/config';
import { EditCancelled, useEditKey } from '../lib/edit-key';
import { formatBytes, fullDate, plural, timeAgo } from '../lib/format';
import { isValidSlug, toSlug } from '../lib/slug';
import { starterReadme, titleFromSlug } from '../lib/starter';
import { useToast } from '../lib/toast';
import { useUploader } from '../lib/use-uploader';
import { FileTable } from '../components/FileTable';
import { FileIcon } from '../components/FileIcon';
import { Markdown } from '../components/Markdown';
import { ReadmeEditor } from '../components/ReadmeEditor';
import { UploadProgress, UploadZone } from '../components/UploadZone';

type State = { status: 'loading' } | { status: 'ready'; project: Project | null } | { status: 'error'; message: string };

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export function ProjectPage() {
  const { slug: raw = '' } = useParams();
  const slug = toSlug(raw);
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (raw !== slug && isValidSlug(slug)) navigate(`/${slug}`, { replace: true });
  }, [raw, slug, navigate]);

  useEffect(() => {
    if (!isValidSlug(slug)) return;
    let live = true;
    setState({ status: 'loading' });
    api
      .get(slug)
      .then((result) => live && setState({ status: 'ready', project: result.project }))
      .catch((error) => live && setState({ status: 'error', message: errorText(error) }));
    return () => {
      live = false;
    };
  }, [slug, attempt]);

  if (!isValidSlug(slug)) {
    return (
      <section className="panel center-panel">
        <h1>That link can't be used</h1>
        <p className="muted">Project links use lowercase letters, numbers and dashes, and a few names are reserved.</p>
        <Link to="/" className="btn btn-primary">
          Back to projects
        </Link>
      </section>
    );
  }
  if (state.status === 'loading') {
    return (
      <div className="loading-block" aria-busy="true">
        <Loader2 className="spin" size={28} aria-hidden />
        <span className="muted">Loading /{slug}…</span>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <section className="panel center-panel">
        <h1>Couldn't load this project</h1>
        <p className="form-error">{state.message}</p>
        <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </section>
    );
  }
  if (!state.project) {
    return <CreateProject slug={slug} onCreated={(project) => setState({ status: 'ready', project })} />;
  }
  return (
    <ProjectView
      key={state.project.slug}
      project={state.project}
      onChange={(project) => setState({ status: 'ready', project })}
      onDeleted={() => navigate('/')}
    />
  );
}

/* ------------------------------------------------------------------ create */

function CreateProject({ slug, onCreated }: { slug: string; onCreated: (project: Project) => void }) {
  const config = useConfig();
  const { withKey } = useEditKey();
  const toast = useToast();
  const uploader = useUploader(slug);
  const [draft, setDraft] = useState<ProjectDraft>({ title: '', description: '', readme: starterReadme(slug) });
  const [queue, setQueue] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `New project · /${slug}`;
  }, [slug]);

  // Lets the README preview show images and links that point at files not uploaded yet.
  const [previewFiles, setPreviewFiles] = useState<ProjectFile[]>([]);
  useEffect(() => {
    const files = queue.map((file, i) => {
      const url = URL.createObjectURL(file);
      return { id: `q${i}`, name: file.name, pathname: '', url, downloadUrl: url, size: file.size, contentType: file.type, uploadedAt: '' };
    });
    setPreviewFiles(files);
    return () => files.forEach((file) => URL.revokeObjectURL(file.url));
  }, [queue]);

  async function create() {
    setBusy(true);
    try {
      const project = await withKey(async (key) => {
        const saved = (await api.save(slug, { ...draft, title: draft.title.trim() || titleFromSlug(slug) }, key)).project;
        if (!queue.length) return saved;
        return (await uploader.run(queue, key)) ?? saved;
      });
      toast('Project created');
      window.scrollTo({ top: 0 });
      onCreated(project);
    } catch (error) {
      if (!(error instanceof EditCancelled)) toast(errorText(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="create">
      <div className="create-head">
        <span className="pill">
          <Plus size={14} aria-hidden /> New project
        </span>
        <h1>
          <span className="muted-slash">/</span>
          {slug} <span className="gradient-text">is free</span>
        </h1>
        <p className="muted">Describe the project, attach its files, and it will live at this link.</p>
      </div>

      <div className="panel form-panel">
        <div className="field-row">
          <label className="field">
            <span>Title</span>
            <input
              className="input"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder={titleFromSlug(slug)}
              maxLength={120}
            />
          </label>
          <label className="field">
            <span>Short description</span>
            <input
              className="input"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="One line about the project"
              maxLength={300}
            />
          </label>
        </div>

        <div className="field">
          <span>README</span>
          <ReadmeEditor value={draft.readme} onChange={(readme) => setDraft({ ...draft, readme })} files={previewFiles} />
        </div>

        <div className="field">
          <span>Files</span>
          <UploadZone
            maxUploadMb={config.maxUploadMb}
            disabled={busy}
            onFiles={(files) => setQueue((current) => [...current, ...files])}
          />
          {queue.length > 0 && (
            <ul className="queue">
              {queue.map((file, i) => (
                <li key={`${file.name}-${i}`}>
                  <FileIcon name={file.name} size={16} />
                  <span className="queue-name">{file.name}</span>
                  <span className="muted small">{formatBytes(file.size)}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${file.name}`}
                    disabled={busy}
                    onClick={() => setQueue((current) => current.filter((_, j) => j !== i))}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <UploadProgress items={uploader.items} />
        </div>

        <div className="form-actions">
          <Link to="/" className="btn btn-ghost">
            Cancel
          </Link>
          <button type="button" className="btn btn-primary btn-lg" onClick={create} disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" aria-hidden /> : <Check size={18} aria-hidden />}
            {busy ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- view */

type ViewProps = { project: Project; onChange: (project: Project) => void; onDeleted: () => void };

function ProjectView({ project, onChange, onDeleted }: ViewProps) {
  const config = useConfig();
  const { withKey } = useEditKey();
  const toast = useToast();
  const uploader = useUploader(project.slug);
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProjectDraft>(toDraft(project));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const link = `${window.location.origin}/${project.slug}`;
  const totalSize = project.files.reduce((sum, f) => sum + f.size, 0);
  const dirty =
    editing &&
    (draft.title !== project.title || draft.description !== project.description || draft.readme !== project.readme);

  useEffect(() => {
    document.title = `${project.title} · Project Hub`;
  }, [project.title]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast('Link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link', link);
    }
  }

  function startEdit() {
    setDraft(toDraft(project));
    setEditing(true);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await withKey((key) => api.save(project.slug, draft, key));
      onChange(updated.project);
      setEditing(false);
      toast('Saved');
    } catch (error) {
      if (!(error instanceof EditCancelled)) toast(errorText(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function addFiles(files: File[]) {
    setUploading(true);
    try {
      const updated = await withKey((key) => uploader.run(files, key));
      if (updated) {
        onChange(updated);
        toast(`${plural(files.length, 'file')} added`);
      } else {
        toast('No files were uploaded.', 'error');
      }
    } catch (error) {
      if (!(error instanceof EditCancelled)) toast(errorText(error), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function deleteFile(file: ProjectFile) {
    if (!window.confirm(`Delete ${file.name}? This can't be undone.`)) return;
    setBusyFile(file.id);
    try {
      const updated = await withKey((key) => api.deleteFile(project.slug, file.id, key));
      onChange(updated.project);
      toast(`${file.name} deleted`);
    } catch (error) {
      if (!(error instanceof EditCancelled)) toast(errorText(error), 'error');
    } finally {
      setBusyFile(null);
    }
  }

  async function deleteProject() {
    if (!window.confirm(`Delete the whole project /${project.slug} and all its files? This can't be undone.`)) return;
    try {
      await withKey((key) => api.deleteProject(project.slug, key));
      toast('Project deleted');
      onDeleted();
    } catch (error) {
      if (!(error instanceof EditCancelled)) toast(errorText(error), 'error');
    }
  }

  return (
    <article className="project">
      <header className="project-head">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Projects</Link>
          <span aria-hidden>/</span>
          <span className="crumb-slug">{project.slug}</span>
        </nav>
        {editing ? (
          <div className="field-row head-fields">
            <label className="field">
              <span>Title</span>
              <input className="input input-lg" value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="field">
              <span>Short description</span>
              <input
                className="input"
                value={draft.description}
                maxLength={300}
                placeholder="One line about the project"
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
          </div>
        ) : (
          <>
            <h1 className="project-title">{project.title}</h1>
            {project.description && <p className="lead">{project.description}</p>}
          </>
        )}
        <div className="head-actions">
          {editing ? (
            <>
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? <Loader2 size={16} className="spin" aria-hidden /> : <Save size={16} aria-hidden />}
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={copyLink}>
                {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} Copy link
              </button>
              <button type="button" className="btn" onClick={startEdit}>
                <Pencil size={16} aria-hidden /> Edit
              </button>
            </>
          )}
        </div>
      </header>

      <div className="project-grid">
        <div className="project-main">
          <section className="panel files-panel" aria-labelledby="files-title">
            <div className="panel-head">
              <h2 id="files-title">
                <Files size={18} aria-hidden /> Files <span className="count">{project.files.length}</span>
              </h2>
              <button type="button" className="btn btn-sm" onClick={() => picker.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 size={15} className="spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                Upload files
              </button>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                data-testid="view-file-input"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (files.length) void addFiles(files);
                }}
              />
            </div>
            <FileTable files={project.files} onDelete={deleteFile} busyId={busyFile} />
            <UploadProgress items={uploader.items} />
            <UploadZone maxUploadMb={config.maxUploadMb} disabled={uploading} onFiles={(files) => void addFiles(files)} />
          </section>

          <section className="panel readme-panel" aria-labelledby="readme-title">
            <div className="panel-head">
              <h2 id="readme-title">
                <BookOpen size={18} aria-hidden /> README
              </h2>
              {!editing && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={startEdit}>
                  <Pencil size={15} aria-hidden /> Edit README
                </button>
              )}
            </div>
            {editing ? (
              <ReadmeEditor
                value={draft.readme}
                onChange={(readme) => setDraft({ ...draft, readme })}
                files={project.files}
                onSaveShortcut={save}
              />
            ) : (
              <Markdown source={project.readme} files={project.files} />
            )}
          </section>
        </div>

        <aside className="sidebar">
          <section className="panel about">
            <h3>About</h3>
            <p className={project.description ? '' : 'muted'}>{project.description || 'No description yet.'}</p>
            <dl className="facts">
              <div>
                <dt>Link</dt>
                <dd>
                  <button type="button" className="link-btn mono" onClick={copyLink} title="Copy link">
                    /{project.slug}
                  </button>
                </dd>
              </div>
              <div>
                <dt>Files</dt>
                <dd>
                  {plural(project.files.length, 'file')} · {formatBytes(totalSize)}
                </dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd title={fullDate(project.updatedAt)}>{timeAgo(project.updatedAt)}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{fullDate(project.createdAt)}</dd>
              </div>
            </dl>
          </section>
          {editing && (
            <section className="panel danger-zone">
              <h3>Delete project</h3>
              <p className="muted small">Removes the README and every attached file.</p>
              <button type="button" className="btn btn-danger" onClick={deleteProject}>
                <Trash2 size={16} aria-hidden /> Delete project
              </button>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}

function toDraft(project: Project): ProjectDraft {
  return { title: project.title, description: project.description, readme: project.readme };
}
