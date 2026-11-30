import { Database } from 'lucide-react';
import type { Config } from '../types';

export function SetupNotice({ config }: { config: Config }) {
  const tokenOnly = config.reason === 'no-rw-token';
  return (
    <section className="panel setup">
      <div className="setup-icon">
        <Database size={26} aria-hidden />
      </div>
      <h1>Connect storage to finish setup</h1>
      {tokenOnly ? (
        <p className="muted">
          A Blob store is connected, but uploads need its read-write token. In Vercel, open <b>Storage</b>, pick your Blob
          store, open <b>Projects</b>, choose <b>⋯ › Update Project Connection</b>, tick <b>Add a read-write token env var
          to this connection</b>, save, then redeploy.
        </p>
      ) : (
        <ol className="setup-steps">
          <li>
            In your Vercel project, open the <b>Storage</b> tab and choose <b>Create › Blob</b>.
          </li>
          <li>
            Set access to <b>Public</b> (attached files are opened by their link).
          </li>
          <li>
            Tick <b>Add a read-write token env var to this connection</b>, then create the store.
          </li>
          <li>
            Open <b>Deployments</b> and <b>Redeploy</b> the latest deployment.
          </li>
        </ol>
      )}
    </section>
  );
}
