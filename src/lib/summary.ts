import type { Project, ProjectSummary } from '../types';

export const MAX_README_CHARS = 250_000;

/** Collapses whitespace and trims a user-typed value to a maximum length. */
export function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

export function firstHeading(readme: string): string {
  const match = /^#\s+(.+)$/m.exec(readme);
  return match ? match[1].replace(/[#*_`]/g, '').trim().slice(0, 120) : '';
}

function excerptOf(readme: string): string {
  const paragraph =
    readme
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith('#') && !/^[-*_=\s]{3,}$/.test(p)) ?? '';
  const clean = paragraph.replace(/[#>*_`~|]/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > 160 ? `${clean.slice(0, 157).trimEnd()}…` : clean;
}

/** The small record shown on the home page, so the list never downloads whole READMEs. */
export function summarize(project: Project): ProjectSummary {
  return {
    slug: project.slug,
    title: project.title,
    description: project.description,
    excerpt: excerptOf(project.readme),
    fileCount: project.files.length,
    totalSize: project.files.reduce((sum, file) => sum + file.size, 0),
    updatedAt: project.updatedAt,
  };
}
