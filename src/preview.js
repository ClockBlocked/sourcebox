import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import { encodePath, escapeHtml } from './utils.js';

const markdown = new MarkdownIt({ html: false, linkify: false });
markdown.renderer.rules.image = (tokens, index) =>
  `<span class="image-alt">[${escapeHtml(tokens[index].content || 'Image')}]</span>`;

function localPath(repo, filePath, href) {
  if (!href || /^(?:[a-z]+:|\/\/)/i.test(href)) return null;
  try {
    const url = new URL(href, `https://local.invalid/${encodePath(filePath)}`);
    const path = decodeURIComponent(url.pathname.slice(1));
    return url.hostname === 'local.invalid' && Object.hasOwn(repo.files, path) ? path : null;
  } catch {
    return null;
  }
}

function renderMarkdown(host, text, repo, filePath) {
  const article = document.createElement('article');
  article.className = 'markdown-body';
  article.innerHTML = DOMPurify.sanitize(markdown.render(text), {
    USE_PROFILES: { html: true }, ALLOW_DATA_ATTR: false,
  });
  const headings = new Map();
  for (const heading of article.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const slug = heading.textContent.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const key = `#${encodeURIComponent(slug)}`;
    if (!headings.has(key)) headings.set(key, heading);
  }
  for (const link of article.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (/^https?:\/\//i.test(href)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    } else if (headings.has(href)) {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        headings.get(href).scrollIntoView();
      });
    } else {
      const path = localPath(repo, filePath, href);
      if (path) link.href = `#/repo/${encodeURIComponent(repo.id)}/blob/${encodePath(path)}`;
      else link.removeAttribute('href');
    }
  }
  if (!text.trim()) article.textContent = 'This Markdown file is empty.';
  host.replaceChildren(article);
}

// Keep untrusted markup out of the application DOM. Only local CSS is inlined.
function renderDocument(host, text, repo, filePath) {
  const template = document.createElement('template');
  template.innerHTML = text;
  for (const link of template.content.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const path = localPath(repo, filePath, link.getAttribute('href'));
    if (!path || !path.toLowerCase().endsWith('.css')) continue;
    const style = document.createElement('style');
    style.textContent = repo.files[path].content.replace(/<\/style/gi, '<\\/style');
    link.replaceWith(style);
  }
  const clean = DOMPurify.sanitize(template.content, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: ['link', 'meta', 'base', 'form', 'iframe', 'audio', 'video', 'object', 'embed'],
    FORBID_ATTR: ['href', 'xlink:href', 'src', 'srcset', 'action', 'formaction', 'autofocus'],
    ALLOW_DATA_ATTR: false,
  });
  const frame = document.createElement('iframe');
  frame.title = `Static preview of ${filePath}`;
  frame.setAttribute('sandbox', '');
  frame.referrerPolicy = 'no-referrer';
  frame.srcdoc = `<!doctype html>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{overflow-wrap:anywhere}svg{max-width:100%}</style>${clean}`;
  host.replaceChildren(frame);
}

export function renderPreview(host, text, repo, filePath, kind) {
  if (kind === 'md') renderMarkdown(host, text, repo, filePath);
  else renderDocument(host, text, repo, filePath);
}
