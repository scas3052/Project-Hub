import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FolderOpen, Search } from 'lucide-react';
import type { ProjectSummary } from '../types';
import { api } from '../lib/api';
import { formatBytes, plural, timeAgo } from '../lib/format';
import { SuffixBar } from '../components/SuffixBar';

const CHIPS = ['README.md', 'deck.pptx', 'source.zip', 'app.py', 'report.pdf', 'index.tsx'];

export function HomePage() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    document.title = 'Project Hub';
    api
      .list()
      .then((result) => setProjects(result.projects))
      .catch((err: Error) => setError(err.message));
  }, []);

  const shown = useMemo(() => {
    if (!projects) return [];
    const term = filter.trim().toLowerCase();
    if (!term) return projects;
    return projects.filter((p) =>
      [p.title, p.slug, p.description, p.excerpt].some((field) => field.toLowerCase().includes(term)),
    );
  }, [projects, filter]);

  const totalSize = projects?.reduce((sum, p) => sum + p.totalSize, 0) ?? 0;
  const totalFiles = projects?.reduce((sum, p) => sum + p.fileCount, 0) ?? 0;

  return (
    <>
      <section className="hero">
        <div className="hero-chips" aria-hidden>
          {CHIPS.map((chip, i) => (
            <span key={chip} className={`chip chip-${i}`}>
              {chip}
            </span>
          ))}
        </div>
        <h1 className="hero-title">
          Project <span className="gradient-text">Hub</span>
        </h1>
        <p className="hero-sub">
          Every project gets its own link with a README and its files. Type a name to open a project, or to create one
          at that link.
        </p>
        <SuffixBar autoFocus />
      </section>

      <section className="projects">
        <div className="section-head">
          <h2>
            Projects {projects && <span className="count">{projects.length}</span>}
          </h2>
          {projects && projects.length > 3 && (
            <label className="filter">
              <Search size={16} aria-hidden />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter projects" aria-label="Filter projects" />
            </label>
          )}
        </div>

        {error && <p className="panel form-error">Could not load projects: {error}</p>}
        {!projects && !error && (
          <div className="grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card skeleton" />
            ))}
          </div>
        )}
        {projects && projects.length === 0 && (
          <div className="panel empty">
            <FolderOpen size={30} aria-hidden />
            <p>
              <b>No projects yet.</b> Type a name in the box above to create your first one.
            </p>
          </div>
        )}
        {projects && projects.length > 0 && shown.length === 0 && <p className="muted">No projects match “{filter}”.</p>}

        <div className="grid">
          {shown.map((p, i) => (
            <Link key={p.slug} to={`/${p.slug}`} className="card" style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}>
              <div className="card-top">
                <span className="card-slug">/{p.slug}</span>
                <ArrowUpRight size={18} className="card-arrow" aria-hidden />
              </div>
              <h3 className="card-title">{p.title}</h3>
              <p className="card-text">{p.description || p.excerpt || 'No description yet.'}</p>
              <div className="card-meta">
                <span>{plural(p.fileCount, 'file')}</span>
                {p.totalSize > 0 && <span>{formatBytes(p.totalSize)}</span>}
                <span>Updated {timeAgo(p.updatedAt)}</span>
              </div>
            </Link>
          ))}
        </div>

        {projects && projects.length > 0 && (
          <p className="usage muted small">
            {plural(projects.length, 'project')} · {plural(totalFiles, 'file')} · {formatBytes(totalSize)} stored
          </p>
        )}
      </section>
    </>
  );
}
