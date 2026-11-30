const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const RESERVED = new Set(['api', 'assets', 'index.html', 'favicon.svg', 'robots.txt', 'sitemap.xml']);

/** Turns what the user types into a link-safe name, keeping a trailing "-" while typing. */
export function typingSlug(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_./]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60);
}

export function toSlug(input: string): string {
  return typingSlug(input).replace(/-+$/, '');
}

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !RESERVED.has(slug);
}
