import { useMemo, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DOMPurify from 'dompurify';
import type { ProjectFile } from '../types';
import { highlight } from './prism';

type Props = { source: string; files?: ProjectFile[] };

/* --------------------------------------------------------- file references */

/**
 * READMEs often point at files next to them: ![shot](screenshot.png) or [slides](deck.pptx).
 * Those relative links are pointed at the matching attached file.
 */
function makeResolver(files: ProjectFile[]) {
  const byName = new Map<string, string>();
  for (const file of files) byName.set(file.name.toLowerCase(), file.url);
  return (url: string): string | null => {
    if (!url || /^([a-z][a-z0-9+.-]*:|\/\/|#|\/|\?)/i.test(url)) return null;
    let clean = url.split(/[?#]/)[0].replace(/^\.\//, '');
    try {
      clean = decodeURIComponent(clean);
    } catch {
      /* keep as typed */
    }
    const lower = clean.toLowerCase();
    return byName.get(lower) ?? byName.get(lower.split('/').pop() ?? '') ?? null;
  };
}

/* ------------------------------------------------------------ inline HTML */

// GitHub READMEs often contain HTML (centered logos, <details>, <br>, <kbd>...).
// Each HTML chunk is cleaned with DOMPurify before it is shown.
let currentResolver: (url: string) => string | null = () => null;
const purify = typeof window !== 'undefined' ? DOMPurify(window) : null;
purify?.addHook('afterSanitizeAttributes', (node) => {
  const element = node as Element;
  for (const attr of ['src', 'href']) {
    const value = element.getAttribute?.(attr);
    const resolved = value ? currentResolver(value) : null;
    if (resolved) element.setAttribute(attr, resolved);
  }
  if (element.tagName === 'INPUT') {
    element.setAttribute('type', 'checkbox');
    element.setAttribute('disabled', '');
  }
  if (element.tagName === 'A' && /^https?:/i.test(element.getAttribute('href') ?? '')) {
    element.setAttribute('target', '_blank');
    element.setAttribute('rel', 'noopener noreferrer');
  }
});

function cleanHtml(html: string, resolve: (url: string) => string | null): string {
  if (!purify) return '';
  currentResolver = resolve;
  try {
    return purify.sanitize(html, {
      ADD_ATTR: ['target', 'align'],
      FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'iframe'],
    });
  } finally {
    currentResolver = () => null;
  }
}

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const INLINE_PARENTS = new Set(['p', 'a', 'em', 'strong', 'del', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th']);
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** Tags still open after reading an HTML snippet, e.g. "<details><summary>x</summary>" leaves ["details"]. */
function openTags(html: string, stack: string[] = []): string[] {
  const tag = /<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g;
  const source = html.replace(/<!--[\s\S]*?-->/g, '');
  let match: RegExpExecArray | null;
  while ((match = tag.exec(source))) {
    const name = match[2].toLowerCase();
    if (VOID_TAGS.has(name) || match[3]) continue;
    if (match[1]) {
      const at = stack.lastIndexOf(name);
      if (at >= 0) stack.splice(at);
    } else {
      stack.push(name);
    }
  }
  return stack;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function attribute(key: string, value: unknown): string {
  if (value === false || value === null || value === undefined) return '';
  let name = key === 'className' ? 'class' : key === 'htmlFor' ? 'for' : key;
  if (/^(data|aria)[A-Z]/.test(name)) name = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  name = name.toLowerCase();
  if (value === true) return ` ${name}`;
  return ` ${name}="${escapeHtml(Array.isArray(value) ? value.join(' ') : String(value))}"`;
}

const textOf = (node: HastNode): string =>
  node.type === 'text' ? node.value ?? '' : (node.children ?? []).map(textOf).join('');

/** Turns already-parsed Markdown back into HTML so it can sit inside an HTML block such as <details>. */
function toHtml(node: HastNode): string {
  if (node.type === 'text') return escapeHtml(node.value ?? '');
  if (node.type === 'raw') return node.value ?? '';
  if (node.type !== 'element' || !node.tagName) return '';
  const tag = node.tagName;
  const props = node.properties ?? {};
  const attrs = Object.entries(props)
    .map(([key, value]) => attribute(key, value))
    .join('');
  if (VOID_TAGS.has(tag)) return `<${tag}${attrs}>`;
  if (tag === 'code') {
    const classes = Array.isArray(props.className) ? props.className.join(' ') : String(props.className ?? '');
    const language = /language-([\w+#.-]+)/.exec(classes)?.[1]?.toLowerCase();
    const highlighted = language ? highlight(textOf(node).replace(/\n$/, ''), language) : null;
    if (highlighted !== null) return `<code class="language-${language}">${highlighted}</code>`;
  }
  return `<${tag}${attrs}>${(node.children ?? []).map(toHtml).join('')}</${tag}>`;
}

/**
 * Keeps HTML from the README instead of showing it as text. An HTML tag that is opened in one
 * place and closed later (like <kbd>Ctrl</kbd> or <details> ... </details>) is joined into one
 * piece first, then cleaned with DOMPurify when it is shown.
 */
function rehypeKeepHtml() {
  const walk = (parent: HastNode) => {
    const kids = parent.children ?? [];
    const out: HastNode[] = [];
    for (let i = 0; i < kids.length; i += 1) {
      const node = kids[i];
      if (node.type !== 'raw') {
        if (node.type === 'element') walk(node);
        out.push(node);
        continue;
      }
      let html = node.value ?? '';
      let stack = openTags(html);
      while (stack.length && i + 1 < kids.length) {
        i += 1;
        const next = kids[i];
        html += next.type === 'raw' ? next.value ?? '' : toHtml(next);
        if (next.type === 'raw') stack = openTags(next.value ?? '', stack);
      }
      const inline = parent.tagName ? INLINE_PARENTS.has(parent.tagName) : false;
      out.push({ type: 'element', tagName: inline ? 'span' : 'div', properties: { dataRawHtml: html }, children: [] });
    }
    parent.children = out;
  };
  return (tree: HastNode) => walk(tree);
}

/* ---------------------------------------------------------------- render */

export function Markdown({ source, files = [] }: Props) {
  const resolve = useMemo(() => makeResolver(files), [files]);

  const components = useMemo<Components>(
    () => ({
      a({ node: _node, href, children, ...rest }) {
        const external = !!href && /^https?:/i.test(href);
        return (
          <a href={href} {...rest} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {children}
          </a>
        );
      },
      img({ node: _node, alt, ...rest }) {
        return <img alt={alt ?? ''} loading="lazy" {...rest} />;
      },
      code({ node: _node, className, children, ...rest }) {
        const language = /language-([\w+#.-]+)/.exec(className ?? '')?.[1]?.toLowerCase();
        const code = String(children ?? '').replace(/\n$/, '');
        const html = language ? highlight(code, language) : null;
        if (html === null) {
          return (
            <code className={className} {...rest}>
              {children}
            </code>
          );
        }
        return <code className={`language-${language}`} dangerouslySetInnerHTML={{ __html: html }} />;
      },
      div({ node: _node, children, ...rest }) {
        const raw = (rest as Record<string, unknown>)['data-raw-html'];
        if (typeof raw === 'string') {
          return <div className="raw-html" dangerouslySetInnerHTML={{ __html: cleanHtml(raw, resolve) }} />;
        }
        return <div {...rest}>{children as ReactNode}</div>;
      },
      span({ node: _node, children, ...rest }) {
        const raw = (rest as Record<string, unknown>)['data-raw-html'];
        if (typeof raw === 'string') {
          return <span className="raw-html" dangerouslySetInnerHTML={{ __html: cleanHtml(raw, resolve) }} />;
        }
        return <span {...rest}>{children as ReactNode}</span>;
      },
    }),
    [resolve],
  );

  if (!source.trim()) {
    return <p className="muted empty-readme">This project has no README yet.</p>;
  }

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeKeepHtml]}
        components={components}
        urlTransform={(url) => resolve(url) ?? defaultUrlTransform(url)}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
