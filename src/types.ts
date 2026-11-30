export type Mode = 'blob' | 'local' | 'missing';

export type Config = {
  mode: Mode;
  reason: 'no-store' | 'no-rw-token' | null;
  editKeyRequired: boolean;
  maxUploadMb: number;
};

export type ProjectFile = {
  id: string;
  name: string;
  pathname: string;
  url: string;
  downloadUrl: string;
  size: number;
  contentType: string;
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
