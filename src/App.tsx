import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { BASE } from './lib/config';
import { firebaseConfigured } from './lib/firebase';
import { HomePage } from './pages/HomePage';
import { SetupNotice } from './components/SetupNotice';

// The project page brings the Markdown renderer and code highlighter, so it loads on demand.
const ProjectPage = lazy(() => import('./pages/ProjectPage').then((m) => ({ default: m.ProjectPage })));

export function App() {
  return (
    <div className="app">
      <Backdrop />
      <ScrollToTop />
      <TopBar />
      <main className="container">
        {firebaseConfigured ? (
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
        ) : (
          <SetupNotice />
        )}
      </main>
      <footer className="footer muted small">Project Hub · files stored in Firebase</footer>
    </div>
  );
}

function TopBar() {
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <img src={`${BASE}favicon.svg`} alt="" width={30} height={30} />
        <span>Project Hub</span>
      </Link>
    </header>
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
