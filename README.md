# Project Hub

A small website that keeps all your projects in one place. Each project has its own link, like
`your-site.vercel.app/my-project`, with a README and the files you attach: documents, code, slides or zip files.

There are no accounts and no login. Anyone with a project's link can view it.

## What it does

- **Open or create by link.** Type a name on the home page. If nothing exists at that link yet, you create the project there.
- **README.** Write it in Markdown with a live preview, or load a `README.md` file. Tables, task lists, code highlighting and the
  usual GitHub HTML (centered logos, `<details>`, `<kbd>`) all work.
- **Files.** Drag and drop any file type. Each file can be opened, downloaded or deleted. Uploading a file with the same name replaces the old one.
- **Links to files.** In the README, refer to an attached file by its name, such as `![screenshot](screenshot.png)` or `[slides](deck.pptx)`, and it points at the attached file.
- **Share.** Use **Copy link** on a project page.
- **All projects.** The home page lists every project, with a filter.

## Deploy on Vercel (free)

1. Put this folder in a GitHub repository, or run `npx vercel` inside it.
2. In Vercel choose **Add New › Project**, import the repository and click **Deploy**. Vercel detects Vite, so keep the default settings.
3. In the new project open **Storage › Create › Blob** and:
   - set access to **Public**;
   - tick **Add a read-write token env var to this connection** (this adds `BLOB_READ_WRITE_TOKEN`);
   - create the store.
4. Open **Deployments**, then **⋯ › Redeploy** on the latest deployment.

If storage isn't connected yet, the site shows these same steps instead of the app.

## Optional settings

Add these under **Settings › Environment Variables**, then redeploy.

| Name | What it does |
| --- | --- |
| `EDIT_KEY` | When set, creating, editing, uploading and deleting ask for this key once on each device. Viewing stays open to everyone. |
| `MAX_UPLOAD_MB` | Largest single file you can attach. Default: 100. |

Without `EDIT_KEY`, anyone who opens the site can also change or delete projects.

## Free tier

On Vercel's free Hobby plan, Blob includes 1 GB of storage, 10 GB of downloads, 10,000 simple operations and 2,000 advanced
operations each month. If you go over a limit, Vercel blocks Blob until the 30-day period resets; it does not charge you.
Saving a project or adding files uses a few advanced operations, and viewing uses only simple ones. The Hobby plan is for
personal, non-commercial use. Check Vercel's pricing page for the current numbers.

## How data is stored

```
index.json                               list of projects shown on the home page
projects/<link>/project.json             title, description, README and the file list
projects/<link>/files/<id>/<file name>   the attached files
```

Attached files are public blobs: anyone who has a file's URL can download it, so don't upload passwords or keys.

## Run it on your computer (optional)

```bash
npm install
npm run dev
```

Without a Blob token, files are saved in a local `.data/` folder. To use your real Blob store instead, run
`npx vercel env pull .env.local` first.

## Code map

| Path | Purpose |
| --- | --- |
| `src/` | The website (React + Vite) |
| `api/index.ts` | The one Vercel Function that reads and writes storage |
| `vercel.json` | Sends every page link to the website so project links work on reload |
