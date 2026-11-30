import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { HardDrive, Loader2, Lock, LockOpen } from 'lucide-react';
import type { Config } from './types';
import { api } from './lib/api';
import { ConfigContext } from './lib/config';
import { EditCancelled, EditKeyProvider, useEditKey } from './lib/edit-key';
import { HomePage } from './pages/HomePage';
import { SetupNotice } from './components/SetupNotice';

// The project page brings the Markdown renderer and code highlighter, so it loads on demand.
const ProjectPage = lazy(() => import('./pages/ProjectPage').then((m) => ({ default: m.ProjectPage })));

export function App() {
  const [config, setConfig] = useState<Config | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .config()
      .then(setConfig)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="app">
      <Backdrop />
      {config && config.mode !== 'missing' ? (
        <ConfigContext.Provider value={config}>
          <EditKeyProvider required={config.editKeyRequired}>
            <ScrollToTop />
            <TopBar config={config} />
            <main className="container">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route
                  path="/:slug"
                  element={
                    <Suspense fallback={<Spinner />}>
                      <ProjectPage />
                    </Suspense>
                  }
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </main>
          </EditKeyProvider>
        </ConfigContext.Provider>
      ) : (
        <>
          <TopBar config={config} />
          <main className="container">
            {error ? (
              <section className="panel center-panel">
                <h1>Can't reach the server</h1>
                <p className="form-error">{error}</p>
              </section>
            ) : config ? (
              <SetupNotice config={config} />
            ) : (
              <Spinner />
            )}
          </main>
        </>
      )}
      <footer className="footer muted small">
        Project Hub · {config?.mode === 'local' ? 'files saved in the local .data folder' : 'files stored in Vercel Blob'}
      </footer>
    </div>
  );
}

function TopBar({ config }: { config: Config | null }) {
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <img src="/favicon.svg" alt="" width={30} height={30} />
        <span>Project Hub</span>
      </Link>
      <div className="topbar-right">
        {config?.mode === 'local' && (
          <span className="badge" title="Running locally: files are saved in the .data folder">
            <HardDrive size={14} aria-hidden /> Local
          </span>
        )}
        {config?.editKeyRequired && config.mode !== 'missing' && <LockButton />}
      </div>
    </header>
  );
}

function LockButton() {
  const { unlocked, withKey, forget } = useEditKey();
  if (unlocked) {
    return (
      <button type="button" className="badge badge-btn ok" onClick={forget} title="Forget the edit key on this device">
        <LockOpen size={14} aria-hidden /> Editing on
      </button>
    );
  }
  return (
    <button
      type="button"
      className="badge badge-btn"
      onClick={() => withKey(async () => undefined).catch((e) => e instanceof EditCancelled || console.error(e))}
      title="Enter the edit key"
    >
      <Lock size={14} aria-hidden /> View only
    </button>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

function Spinner() {
  return (
    <div className="loading-block" aria-busy="true">
      <Loader2 className="spin" size={28} aria-hidden />
    </div>
  );
}

function NotFound() {
  return (
    <section className="panel center-panel">
      <h1>Page not found</h1>
      <p className="muted">Project links have one part after the site name, like /my-project.</p>
      <Link to="/" className="btn btn-primary">
        Back to projects
      </Link>
    </section>
  );
}

function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="blob blob-a" />
      <div className="blob blob-b" />
      <div className="blob blob-c" />
      <div className="gridlines" />
    </div>
  );
}
