# Project Hub

A small website that keeps all your projects in one place. Each project has its own link, like
`your-site/my-project`, with a README and the files you attach: documents, code, slides or zip files.

There are no accounts and no login. Anyone with the site's link can view, create, edit and delete projects.

The site is built and published to **GitHub Pages** by GitHub Actions. Data lives in **Firebase Firestore** on the free
Spark plan, which needs no billing card. There is no server of your own.

## What it does

- **Open or create by link.** Type a name on the home page. If nothing exists at that link yet, you create the project there.
- **README.** Write it in Markdown with a live preview, or load a `README.md` file. Tables, task lists, code highlighting and the
  usual GitHub HTML (centered logos, `<details>`, `<kbd>`) all work.
- **Files.** Drag and drop any file type, up to 100 MB each. Each file can be opened, downloaded or deleted. Uploading a file with the same name replaces the old one.
- **Links to files.** In the README, refer to an attached file by its name, such as `![screenshot](screenshot.png)` or `[slides](deck.pptx)`, and it points at the attached file.
- **Share.** Use **Copy link** on a project page.
- **All projects.** The home page lists every project, with a filter.

## Set it up

### 1. Create the Firebase project

1. In the [Firebase console](https://console.firebase.google.com) choose **Add project** (the free **Spark** plan is enough; skip Analytics).
2. Open **Build › Firestore Database › Create database**, pick a location and start in **production mode**.
3. In the database's **Rules** tab, paste the contents of [`firestore.rules`](./firestore.rules) and **Publish**.
4. Open **Project settings › General › Your apps**, add a **Web app** (`</>`), and copy the `firebaseConfig` values. You do not need Firebase Hosting.

### 2. Deploy with GitHub Actions

1. Push this folder to a GitHub repository whose default branch is `main`.
2. In the repository open **Settings › Pages** and set **Source** to **GitHub Actions**.
3. Open **Settings › Secrets and variables › Actions › Variables** and add these **repository variables** (not secrets; the web config is public by design):

   | Variable | From `firebaseConfig` |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

   Optional: `VITE_MAX_UPLOAD_MB` (default 100) and `BASE_PATH` (only for a custom domain, set it to `/`).
4. Push to `main` or run **Actions › Deploy to GitHub Pages › Run workflow**. The site appears at
   `https://<user>.github.io/<repo>/`.

If the variables are missing, the site shows a setup screen instead of the app.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the VITE_FIREBASE_* values
npm run dev
```

## Things to know

- **Free-plan limits.** Firestore Spark includes 1 GiB stored, 50,000 reads and 20,000 writes per day. A file is split into
  roughly 800 KB pieces, one read or write each, so a 100 MB file costs about 125 writes to upload and 125 reads each time it
  is opened or downloaded. The 1 GiB total is the real ceiling: about ten 100 MB files fill it. When a daily limit is
  reached, Firestore refuses requests until it resets; it never charges you on the Spark plan.
- **Large files.** Cloud Storage for Firebase needs the paid Blaze plan, so attachments are stored as Firestore documents.
  The default limit is 100 MB per file (`VITE_MAX_UPLOAD_MB`). Big files take a while to upload, and opening one downloads
  it fully first. If an upload fails midway, the pieces already written are removed.
- **Open access.** The Firebase config is in the published site and the rules allow anyone to write, so anyone who finds the
  site can change or delete data. Don't store anything private. To restrict editing you would add Firebase Authentication and
  tighten `firestore.rules`.
- **Attached HTML files** are shown as plain text when opened, so they can't run scripts on your site.

## How data is stored

```
summaries/{link}                list of projects shown on the home page
projects/{link}                 title, description, README and the file list
projects/{link}/chunks/{id}_{n} the bytes of each attached file, in pieces
```

## Code map

| Path | Purpose |
| --- | --- |
| `src/` | The website (React + Vite) |
| `src/lib/api.ts` | All reads and writes to Firestore |
| `src/lib/firebase.ts` | Firebase setup from the `VITE_FIREBASE_*` values |
| `firestore.rules` | Security rules to publish in Firebase |
| `.github/workflows/deploy.yml` | Builds the site and publishes it to GitHub Pages |
