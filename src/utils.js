export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const escapeAttr = escapeHtml;

export function highlightMatch(text, query) {
  const source = String(text ?? '');
  const needle = String(query ?? '').trim();
  if (!needle) return escapeHtml(source);

  const lowerSource = source.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  let result = '';
  let position = 0;
  let index = lowerSource.indexOf(lowerNeedle, position);

  while (index !== -1) {
    result += escapeHtml(source.slice(position, index));
    result += `<mark>${escapeHtml(source.slice(index, index + needle.length))}</mark>`;
    position = index + needle.length;
    index = lowerSource.indexOf(lowerNeedle, position);
  }
  result += escapeHtml(source.slice(position));
  return result;
}

export function randomDelay(min = 600, max = 1200) {
  return Math.round(min + Math.random() * (max - min));
}

export function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function splitPath(path) {
  return String(path || '')
    .split('/')
    .filter(Boolean);
}

export function baseName(path) {
  const parts = splitPath(path);
  return parts[parts.length - 1] || '';
}

export function parentPath(path) {
  const parts = splitPath(path);
  parts.pop();
  return parts.join('/');
}

export function joinPath(parent, name) {
  const cleanParent = splitPath(parent).join('/');
  return cleanParent ? `${cleanParent}/${name}` : name;
}

export function encodePath(path) {
  return splitPath(path).map(encodeURIComponent).join('/');
}

export function decodePath(encoded) {
  return String(encoded || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join('/');
}

export function stripExtension(name) {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(0, index) : name;
}

export function extensionOf(path) {
  const name = baseName(path);
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index + 1).toLowerCase() : '';
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function countLines(text) {
  if (!text) return 0;
  return String(text).split(/\r\n|\r|\n/).length;
}

export function timeAgo(timestamp, now = Date.now()) {
  const diff = Math.max(0, now - Number(timestamp || now));
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric',
  });
}

const KIND_BY_EXTENSION = {
  js: { id: 'js', label: 'JavaScript', color: '#f1e05a' },
  mjs: { id: 'js', label: 'JavaScript', color: '#f1e05a' },
  cjs: { id: 'js', label: 'JavaScript', color: '#f1e05a' },
  jsx: { id: 'jsx', label: 'JSX', color: '#61dafb' },
  ts: { id: 'ts', label: 'TypeScript', color: '#539bf5' },
  tsx: { id: 'tsx', label: 'TSX', color: '#539bf5' },
  html: { id: 'html', label: 'HTML', color: '#e34c26' },
  htm: { id: 'html', label: 'HTML', color: '#e34c26' },
  css: { id: 'css', label: 'CSS', color: '#986ee2' },
  scss: { id: 'css', label: 'SCSS', color: '#e275ad' },
  sass: { id: 'css', label: 'Sass', color: '#e275ad' },
  less: { id: 'css', label: 'Less', color: '#768390' },
  json: { id: 'json', label: 'JSON', color: '#c69026' },
  jsonc: { id: 'json', label: 'JSON', color: '#c69026' },
  md: { id: 'md', label: 'Markdown', color: '#539bf5' },
  markdown: { id: 'md', label: 'Markdown', color: '#539bf5' },
  mdx: { id: 'md', label: 'MDX', color: '#539bf5' },
  py: { id: 'py', label: 'Python', color: '#3572A5' },
  yml: { id: 'config', label: 'YAML', color: '#cb171e' },
  yaml: { id: 'config', label: 'YAML', color: '#cb171e' },
  toml: { id: 'config', label: 'TOML', color: '#768390' },
  ini: { id: 'config', label: 'INI', color: '#768390' },
  cfg: { id: 'config', label: 'Config', color: '#768390' },
  conf: { id: 'config', label: 'Config', color: '#768390' },
  env: { id: 'config', label: 'Config', color: '#768390' },
  example: { id: 'config', label: 'Config', color: '#768390' },
  sh: { id: 'shell', label: 'Shell', color: '#57ab5a' },
  bash: { id: 'shell', label: 'Shell', color: '#57ab5a' },
  zsh: { id: 'shell', label: 'Shell', color: '#57ab5a' },
  xml: { id: 'html', label: 'XML', color: '#e34c26' },
  svg: { id: 'html', label: 'SVG', color: '#c69026' },
  txt: { id: 'text', label: 'Text', color: '#adbac7' },
  log: { id: 'text', label: 'Log', color: '#adbac7' },
};

export function getFileKind(path) {
  const extension = extensionOf(path);
  return (
    KIND_BY_EXTENSION[extension] || {
      id: 'plain',
      label: 'Plain text',
      color: '#768390',
    }
  );
}

const LANGUAGE_WEIGHT = {
  js: 6,
  ts: 5,
  py: 5,
  html: 4,
  css: 3,
  md: 1,
  json: 1,
};

export function primaryLanguage(repo) {
  const scores = new Map();
  for (const path of Object.keys(repo.files || {})) {
    const kind = getFileKind(path);
    if (!LANGUAGE_WEIGHT[kind.id]) continue;
    const current = scores.get(kind.label) || 0;
    scores.set(kind.label, current + (LANGUAGE_WEIGHT[kind.id] || 1));
  }
  let winner = null;
  let best = -1;
  for (const [label, score] of scores) {
    if (score > best) {
      winner = label;
      best = score;
    }
  }
  return winner;
}

export function languageForPath(path) {
  const kind = getFileKind(path);
  return kind.label === 'Plain text' ? 'Plain text' : kind.label;
}

export const LANGUAGE_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#539bf5',
  Python: '#3572A5',
  HTML: '#e34c26',
  CSS: '#986ee2',
  Markdown: '#539bf5',
};

export function languageColor(label) {
  return LANGUAGE_COLORS[label] || '#768390';
}

const INVALID_NAME_CHARS = /[\\/:*?"<>|]/;

export function validateName(rawName, { kind = 'file' } = {}) {
  const name = String(rawName ?? '').trim();
  if (!name) return 'Enter a name.';
  if (name === '.' || name === '..' || name.includes('..')) return 'Use a different name.';
  if (INVALID_NAME_CHARS.test(name)) {
    return 'Names cannot include / \\ : * ? " < > or |.';
  }
  if (kind === 'file' && name.endsWith('.')) return 'File names cannot end with a period.';
  if (name.length > 100) return 'Names must be 100 characters or fewer.';
  return null;
}

export function validateRepoName(rawName) {
  const name = String(rawName ?? '').trim();
  if (!name) return 'Enter a repository name.';
  if (name.length > 50) return 'Repository names must be 50 characters or fewer.';
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    return 'Use letters, numbers, hyphens, underscores, or periods. Start with a letter or number.';
  }
  if (name.endsWith('.') || name.includes('..')) return 'Use a different name.';
  return null;
}

export function clampText(value, max = 60) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to the legacy path below.
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
