export type ProjectFile = {
  id: string;
  name: string;
  size: number;
  contentType: string;
  /** How many Firestore documents hold this file's bytes. */
  chunks: number;
  uploadedAt: string;
};

export type Project = {
  slug: string;
  title: string;
  description: string;
  readme: string;
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
};

export type ProjectSummary = {
  slug: string;
  title: string;
  description: string;
  excerpt: string;
  fileCount: number;
  totalSize: number;
  updatedAt: string;
};

export type ProjectDraft = { title: string; description: string; readme: string };

/** A file the README can point at: its name and a URL the browser can open. */
export type LinkedFile = { name: string; url: string };
