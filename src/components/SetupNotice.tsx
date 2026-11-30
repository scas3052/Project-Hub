import { Database } from 'lucide-react';

export function SetupNotice() {
  return (
    <section className="panel setup">
      <div className="setup-icon">
        <Database size={26} aria-hidden />
      </div>
      <h1>Connect Firebase to finish setup</h1>
      <ol className="setup-steps">
        <li>
          In the <b>Firebase console</b>, create a project and add a <b>Web app</b>.
        </li>
        <li>
          Create a <b>Firestore Database</b> and publish the rules from <b>firestore.rules</b>.
        </li>
        <li>
          Add the web app's config as <b>VITE_FIREBASE_*</b> values (see the README), then build the site again.
        </li>
      </ol>
    </section>
  );
}
