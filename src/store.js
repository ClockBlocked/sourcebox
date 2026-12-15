import { createSeedState } from './seed.js';
import {
  baseName,
  countLines,
  extensionOf,
  getFileKind,
  joinPath,
  parentPath,
  primaryLanguage,
  splitPath,
  stripExtension,
} from './utils.js';

const STORAGE_KEY = 'sourcebox.v1';
const encoder = new TextEncoder();

let state = null;

function isRepoShape(repo) {
  return Boolean(
    repo &&
      typeof repo.id === 'string' &&
      typeof repo.name === 'string' &&
      repo.files &&
      typeof repo.files === 'object' &&
      !Array.isArray(repo.files),
  );
}

function persist() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn('Sourcebox could not save to local storage.', error);
    return false;
  }
}

function freshState() {
  state = createSeedState(Date.now());
  state.repos.forEach((repo) => {
    if (!Array.isArray(repo.folders)) repo.folders = [];
  });
  return state;
}

export function loadState() {
  if (state) return state;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.repos) &&
        parsed.repos.every(isRepoShape)
      ) {
        parsed.repos.forEach((repo) => {
          if (!Array.isArray(repo.folders)) repo.folders = [];
        });
        state = {
          version: 1,
          repos: parsed.repos,
          recents: Array.isArray(parsed.recents) ? parsed.recents : [],
        };
        return state;
      }
    }
  } catch (error) {
    console.warn('Sourcebox could not read saved data. The demo workspace will be restored.', error);
  }

  freshState();
  persist();
  return state;
}

function requireState() {
  return state || loadState();
}

function requireRepo(repoId) {
  const repo = requireState().repos.find((item) => item.id === repoId);
  return repo || null;
}

function slugify(value) {
  let slug = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .replace(/-{2,}/g, '-');
  if (!slug) slug = 'repository';
  if (!/^[a-z0-9]/.test(slug)) slug = `repo-${slug}`;
  return slug.slice(0, 48).replace(/[-._]+$/g, '') || 'repository';
}

function uniqueRepoId(name) {
  const base = slugify(name);
  const existing = new Set(requireState().repos.map((repo) => repo.id));
  if (!existing.has(base)) return base;
  let counter = 2;
  while (existing.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

export function resetState() {
  freshState();
  persist();
  return state;
}

export function getRepos() {
  return [...requireState().repos].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getRepo(repoId) {
  return requireRepo(repoId);
}

export function repoNameExists(name, exceptId = null) {
  const target = String(name || '').trim().toLowerCase();
  return requireState().repos.some(
    (repo) => repo.id !== exceptId && repo.name.toLowerCase() === target,
  );
}

export function createRepo({ name, description = '', readme = true }) {
  const now = Date.now();
  const cleanName = String(name || '').trim();
  const id = uniqueRepoId(cleanName);
  const repo = {
    id,
    name: cleanName,
    owner: 'local',
    description: String(description || '').trim(),
    files: {},
    folders: [],
    createdAt: now,
    updatedAt: now,
  };

  if (readme) {
    const title = cleanName;
    const intro = repo.description || 'A new Sourcebox repository.';
    repo.files['README.md'] = {
      content: `# ${title}\n\n${intro}\n\n## Getting started\n\nUse **New file** to add your first file. Open any file to view it, then switch to **Edit** to make changes.\n`,
      updatedAt: now,
    };
  }

  requireState().repos.push(repo);
  persist();
  return repo;
}

export function renameRepo(repoId, newName) {
  const repo = requireRepo(repoId);
  if (!repo) return false;
  repo.name = String(newName).trim();
  repo.updatedAt = Date.now();
  persist();
  return true;
}

export function deleteRepo(repoId) {
  const current = requireState();
  const before = current.repos.length;
  current.repos = current.repos.filter((repo) => repo.id !== repoId);
  if (current.repos.length === before) return false;
  current.recents = current.recents.filter((entry) => entry.repoId !== repoId);
  persist();
  return true;
}

export function getFile(repoId, filePath) {
  const repo = requireRepo(repoId);
  return repo?.files[filePath] || null;
}

export function createFile(repoId, filePath, content = '') {
  const repo = requireRepo(repoId);
  if (!repo) return false;
  const now = Date.now();
  repo.files[filePath] = { content, updatedAt: now };
  repo.updatedAt = now;
  persist();
  return true;
}

export function writeFile(repoId, filePath, content) {
  const repo = requireRepo(repoId);
  const file = repo?.files[filePath];
  if (!file) return false;
  const now = Date.now();
  const previous = {
    content: file.content,
    updatedAt: file.updatedAt,
    repoUpdatedAt: repo.updatedAt,
  };
  file.content = content;
  file.updatedAt = now;
  repo.updatedAt = now;
  if (!persist()) {
    file.content = previous.content;
    file.updatedAt = previous.updatedAt;
    repo.updatedAt = previous.repoUpdatedAt;
    return false;
  }
  return true;
}

export function createFolder(repoId, folderPath) {
  const repo = requireRepo(repoId);
  if (!repo) return false;
  if (!Array.isArray(repo.folders)) repo.folders = [];
  if (!repo.folders.includes(folderPath)) repo.folders.push(folderPath);
  repo.updatedAt = Date.now();
  persist();
  return true;
}

export function renameFile(repoId, oldPath, newPath) {
  const repo = requireRepo(repoId);
  if (!repo || !repo.files[oldPath] || repo.files[newPath]) return false;

  const nextFiles = {};
  for (const [key, value] of Object.entries(repo.files)) {
    nextFiles[key === oldPath ? newPath : key] = value;
  }
  repo.files = nextFiles;
  repo.files[newPath].updatedAt = Date.now();
  repo.updatedAt = Date.now();

  requireState().recents.forEach((entry) => {
    if (entry.repoId === repoId && entry.path === oldPath) entry.path = newPath;
  });

  persist();
  return true;
}

function replacePrefix(value, oldPrefix, newPrefix) {
  return newPrefix + value.slice(oldPrefix.length);
}

export function renameFolder(repoId, oldPath, newPath) {
  const repo = requireRepo(repoId);
  if (!repo || oldPath === newPath) return false;

  const prefix = `${oldPath}/`;
  const nextFiles = {};
  for (const [key, value] of Object.entries(repo.files)) {
    nextFiles[key.startsWith(prefix) ? replacePrefix(key, oldPath, newPath) : key] = value;
  }
  repo.files = nextFiles;
  repo.folders = (repo.folders || []).map((folder) =>
    folder === oldPath || folder.startsWith(prefix)
      ? replacePrefix(folder, oldPath, newPath)
      : folder,
  );

  requireState().recents.forEach((entry) => {
    if (entry.repoId === repoId && entry.path.startsWith(prefix)) {
      entry.path = replacePrefix(entry.path, oldPath, newPath);
    }
  });

  repo.updatedAt = Date.now();
  persist();
  return true;
}

export function deleteFile(repoId, filePath) {
  const repo = requireRepo(repoId);
  if (!repo || !repo.files[filePath]) return false;
  delete repo.files[filePath];
  repo.updatedAt = Date.now();
  const current = requireState();
  current.recents = current.recents.filter(
    (entry) => !(entry.repoId === repoId && entry.path === filePath),
  );
  persist();
  return true;
}

export function deleteFolder(repoId, folderPath) {
  const repo = requireRepo(repoId);
  if (!repo) return false;
  const prefix = `${folderPath}/`;
  let removed = 0;

  for (const key of Object.keys(repo.files)) {
    if (key.startsWith(prefix)) {
      delete repo.files[key];
      removed += 1;
    }
  }

  const foldersBefore = (repo.folders || []).length;
  repo.folders = (repo.folders || []).filter(
    (folder) => folder !== folderPath && !folder.startsWith(prefix),
  );
  if (repo.folders.length !== foldersBefore) removed += 1;

  if (!removed) return false;

  repo.updatedAt = Date.now();
  const current = requireState();
  current.recents = current.recents.filter(
    (entry) => !(entry.repoId === repoId && entry.path.startsWith(prefix)),
  );
  persist();
  return true;
}

export function duplicateFile(repoId, filePath) {
  const repo = requireRepo(repoId);
  const file = repo?.files[filePath];
  if (!file) return null;

  const parent = parentPath(filePath);
  const name = baseName(filePath);
  const extension = extensionOf(name);
  const stem = extension ? stripExtension(name) : name;
  const suffix = extension ? `.${extension}` : '';

  let candidateName = `${stem} copy${suffix}`;
  let counter = 2;
  while (repo.files[joinPath(parent, candidateName)]) {
    candidateName = `${stem} copy ${counter}${suffix}`;
    counter += 1;
  }

  const newPath = joinPath(parent, candidateName);
  createFile(repoId, newPath, file.content);
  return newPath;
}

export function pathsInFolder(repoId, folderPath) {
  const repo = requireRepo(repoId);
  if (!repo) return [];
  const prefix = `${folderPath}/`;
  return Object.keys(repo.files).filter((filePath) => filePath.startsWith(prefix));
}

export function folderExists(repoId, folderPath) {
  const repo = requireRepo(repoId);
  if (!repo) return false;
  if ((repo.folders || []).includes(folderPath)) return true;
  const prefix = `${folderPath}/`;
  return Object.keys(repo.files).some((filePath) => filePath.startsWith(prefix));
}

export function getFolders(repo) {
  const folders = new Set(repo.folders || []);
  for (const filePath of Object.keys(repo.files)) {
    const parts = splitPath(filePath);
    parts.pop();
    let current = '';
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      folders.add(current);
    }
  }
  return [...folders].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

export function defaultFile(repo) {
  if (!repo) return null;
  if (repo.files['README.md']) return 'README.md';
  return Object.keys(repo.files).sort((a, b) => a.localeCompare(b))[0] || null;
}

export function getRepoStats(repo) {
  const paths = Object.keys(repo.files);
  let lines = 0;
  let bytes = 0;
  for (const filePath of paths) {
    const content = repo.files[filePath]?.content || '';
    lines += countLines(content);
    bytes += encoder.encode(content).length;
  }
  return {
    files: paths.length,
    folders: getFolders(repo).length,
    lines,
    bytes,
    language: primaryLanguage(repo),
  };
}

export function recordRecent(repoId, filePath) {
  const current = requireState();
  const now = Date.now();
  current.recents = [
    { repoId, path: filePath, at: now },
    ...current.recents.filter((entry) => !(entry.repoId === repoId && entry.path === filePath)),
  ].slice(0, 12);
  persist();
}

export function getRecents() {
  const current = requireState();
  return current.recents
    .filter((entry) => {
      const repo = current.repos.find((item) => item.id === entry.repoId);
      return Boolean(repo && repo.files[entry.path]);
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 12);
}

export function getFileKindForPath(filePath) {
  return getFileKind(filePath);
}
