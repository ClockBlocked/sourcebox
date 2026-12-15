const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const SOURCEBOX_DEMO_README = `# Sourcebox

> Your files, in one calm place.

Sourcebox is a local-first file explorer and code editor with a GitHub Dark Dimmed color scheme. It keeps what matters — browsing files, reading code, and editing it — and leaves out branches, pull requests, reviews, and social features.

## What you can do

- Browse folders and files in the explorer sidebar.
- Switch between **View** and **Edit** without leaving the file. A spinner covers the switch for a moment while the mode changes.
- Create, rename, duplicate, upload, download, and delete files.
- Organize work with folders and repositories.
- Install Sourcebox as an app and keep using it offline.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| \`Ctrl\` + \`K\` | Search repositories and files |
| \`Ctrl\` + \`S\` | Save the current file in Edit mode |
| \`Esc\` | Clear the file filter or close a dialog |

## Good to know

Everything is stored in this browser with \`localStorage\`. There is no account and no server. Use **Download** to keep a copy of a file outside Sourcebox.

## Project layout

    index.html
    package.json
    docs/
      shortcuts.md
    src/
      main.js
      editor.js
      styles.css
      utils/
        format.js

Made for focused work. No noise.
`;

const SOURCEBOX_DEMO_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Sourcebox Demo</title>
    <link rel="stylesheet" href="src/styles.css" />
  </head>
  <body>
    <main class="shell">
      <header class="masthead">
        <p class="eyebrow">Sourcebox demo</p>
        <h1>Your files, in one calm place.</h1>
        <p class="lede">
          A tiny page used to show syntax highlighting in both the viewer and the editor.
        </p>
      </header>

      <section class="grid" aria-label="Features">
        <article class="card">
          <span class="dot dot-blue"></span>
          <h2>Explore</h2>
          <p>Move through nested folders without losing your place.</p>
        </article>
        <article class="card">
          <span class="dot dot-green"></span>
          <h2>Edit</h2>
          <p>Change a line, save it, and switch back to the viewer.</p>
        </article>
        <article class="card">
          <span class="dot dot-purple"></span>
          <h2>Install</h2>
          <p>Add Sourcebox to your home screen and work offline.</p>
        </article>
      </section>

      <ul data-file-list></ul>
      <div class="filters">
        <button type="button" data-filter="all" aria-pressed="true">All</button>
        <button type="button" data-filter="code" aria-pressed="false">Code</button>
        <button type="button" data-filter="docs" aria-pressed="false">Docs</button>
      </div>
    </main>

    <script type="module" src="src/main.js"></script>
  </body>
</html>
`;

const SOURCEBOX_DEMO_MAIN = `import { formatBytes, titleCase } from './utils/format.js';

const state = {
  filter: 'all',
  files: [
    { name: 'README.md', size: 2410, kind: 'docs' },
    { name: 'index.html', size: 1320, kind: 'code' },
    { name: 'styles.css', size: 2860, kind: 'code' },
  ],
};

function visibleFiles() {
  if (state.filter === 'all') return state.files;
  return state.files.filter((file) => file.kind === state.filter);
}

function renderList() {
  const list = document.querySelector('[data-file-list]');
  if (!list) return;
  list.innerHTML = visibleFiles()
    .map((file) => {
      const name = titleCase(file.name);
      const size = formatBytes(file.size);
      return '<li><strong>' + name + '</strong><span>' + size + '</span></li>';
    })
    .join('');
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;

  state.filter = button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach((item) => {
    item.setAttribute('aria-pressed', String(item === button));
  });
  renderList();
});

renderList();
`;

const SOURCEBOX_DEMO_EDITOR = `import { formatBytes } from './utils/format.js';

export class EditorSession {
  constructor(file) {
    this.file = file;
    this.original = file.content;
    this.draft = file.content;
    this.dirty = false;
  }

  update(nextContent) {
    this.draft = nextContent;
    this.dirty = nextContent !== this.original;
    return this.dirty;
  }

  save() {
    this.file.content = this.draft;
    this.file.size = new Blob([this.draft]).size;
    this.original = this.draft;
    this.dirty = false;
    return 'Saved ' + this.file.name + ' (' + formatBytes(this.file.size) + ')';
  }

  revert() {
    this.draft = this.original;
    this.dirty = false;
  }
}
`;

const SOURCEBOX_DEMO_STYLES = `:root {
  --canvas: #22272e;
  --subtle: #2d333b;
  --line: #444c56;
  --text: #adbac7;
  --muted: #768390;
  --blue: #539bf5;
  --green: #57ab5a;
  --purple: #986ee2;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100vh;
  background: radial-gradient(circle at 20% 0%, #2d333b 0%, var(--canvas) 55%);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.shell {
  width: min(920px, 100% - 2rem);
  margin: 0 auto;
  padding: 4rem 0;
}

.eyebrow {
  color: var(--blue);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

h1 {
  max-width: 14ch;
  margin: 0.5rem 0 1rem;
  color: #cdd9e5;
  font-size: clamp(2rem, 6vw, 3.5rem);
  line-height: 1.05;
}

.lede {
  max-width: 52ch;
  color: var(--muted);
  line-height: 1.6;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 1rem;
  margin-top: 3rem;
}

.card {
  padding: 1.25rem;
  background: rgba(45, 51, 59, 0.72);
  border: 1px solid var(--line);
  border-radius: 0.875rem;
  transition: border-color 160ms ease, transform 160ms ease;
}

.card:hover {
  border-color: var(--blue);
  transform: translateY(-2px);
}

.card h2 {
  margin: 0.75rem 0 0.35rem;
  color: #cdd9e5;
  font-size: 1rem;
}

.card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.55;
}

.dot {
  display: block;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
}

.dot-blue {
  background: var(--blue);
}

.dot-green {
  background: var(--green);
}

.dot-purple {
  background: var(--purple);
}
`;

const SOURCEBOX_DEMO_FORMAT = `const UNITS = ['B', 'KB', 'MB', 'GB'];

export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), UNITS.length - 1);
  const value = bytes / 1024 ** index;
  return value.toFixed(index === 0 ? 0 : 1) + ' ' + UNITS[index];
}

export function titleCase(value) {
  return value
    .replace(/\\.[^.]+$/, '')
    .split(/[-_\\s]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
`;

const SOURCEBOX_DEMO_GUIDE = `# Shortcuts and habits

Sourcebox is built for quick keyboard work and calm, single-file focus.

## Search and navigation

| Keys | What it does |
| --- | --- |
| \`Ctrl\` + \`K\` | Open global search from anywhere |
| \`Arrow Up\` / \`Arrow Down\` | Move through search results |
| \`Enter\` | Open the highlighted result |
| \`Esc\` | Close a dialog, drawer, or search |

## Editing

| Keys | What it does |
| --- | --- |
| \`Ctrl\` + \`S\` | Save the current file immediately |
| \`Ctrl\` + \`Z\` | Undo the last edit |
| \`Ctrl\` + \`F\` | Find inside the current file |
| \`Tab\` | Indent the selected lines |

## A small workflow

1. Open a file from the explorer.
2. Read it in **View** mode.
3. Switch to **Edit**, make a change, and press \`Ctrl\` + \`S\`.
4. Switch back to **View** to read the finished result.

There is nothing else to manage. No branches, no reviews, no notifications.
`;

const SOURCEBOX_DEMO_PACKAGE = `{
  "name": "sourcebox-demo",
  "version": "1.0.0",
  "private": true,
  "description": "A tiny showcase page for the Sourcebox file viewer and editor.",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "devDependencies": {
    "vite": "^8.0.0"
  }
}
`;

const ATLAS_README = `# Atlas Notes

Atlas Notes is a small command-line notebook. It keeps notes as plain JSON in a folder you choose, so you can read, back up, or edit them with any tool you like.

## Features

- Add a note with an optional list of tags.
- List, search, and remove notes from the terminal.
- Store everything in a single \`notes.json\` file.
- No account, no sync, no distractions.

## Install

    python -m pip install --editable .

## Use

    atlas add "Ship the small thing" --tag work --tag writing
    atlas list
    atlas search "small thing"
    atlas remove 3

## Tests

    python -m unittest discover -s tests

## Layout

    atlas/
      __init__.py
      cli.py
      storage.py
    tests/
      test_storage.py
`;

const ATLAS_INIT = `"""Atlas Notes: a tiny, local-first notebook."""

__version__ = "0.2.0"
`;

const ATLAS_STORAGE = `from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

DEFAULT_PATH = Path.home() / ".atlas-notes.json"


@dataclass
class Note:
    id: int
    body: str
    tags: list[str] = field(default_factory=list)
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class Notebook:
    """Reads and writes notes in a single JSON file."""

    def __init__(self, path: Path = DEFAULT_PATH) -> None:
        self.path = Path(path)
        self.notes: list[Note] = []
        self.load()

    def load(self) -> None:
        if not self.path.exists():
            self.notes = []
            return
        raw = json.loads(self.path.read_text(encoding="utf-8"))
        self.notes = [Note(**item) for item in raw.get("notes", [])]

    def save(self) -> None:
        payload = {"version": 1, "notes": [asdict(note) for note in self.notes]}
        self.path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def add(self, body: str, tags: Iterable[str] = ()) -> Note:
        text = body.strip()
        if not text:
            raise ValueError("A note needs some text.")
        next_id = max((note.id for note in self.notes), default=0) + 1
        clean_tags = [tag.strip().lower() for tag in tags if tag.strip()]
        note = Note(id=next_id, body=text, tags=clean_tags)
        self.notes.append(note)
        self.save()
        return note

    def search(self, query: str) -> list[Note]:
        needle = query.lower().strip()
        if not needle:
            return list(self.notes)
        return [
            note
            for note in self.notes
            if needle in note.body.lower()
            or any(needle in tag for tag in note.tags)
        ]

    def remove(self, note_id: int) -> bool:
        before = len(self.notes)
        self.notes = [note for note in self.notes if note.id != note_id]
        if len(self.notes) == before:
            return False
        self.save()
        return True
`;

const ATLAS_CLI = `from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .storage import Notebook


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="atlas", description="A calm command-line notebook."
    )
    parser.add_argument("--file", type=Path, default=None, help="Path to the notes file.")
    commands = parser.add_subparsers(dest="command", required=True)

    add = commands.add_parser("add", help="Add a new note.")
    add.add_argument("body")
    add.add_argument("--tag", action="append", default=[])

    commands.add_parser("list", help="List every note.")

    search = commands.add_parser("search", help="Search notes and tags.")
    search.add_argument("query")

    remove = commands.add_parser("remove", help="Remove a note by id.")
    remove.add_argument("id", type=int)
    return parser


def render(notes) -> str:
    if not notes:
        return 'No notes yet. Add one with: atlas add "Your first note"'
    lines = []
    for note in notes:
        tags = " ".join("#" + tag for tag in note.tags)
        suffix = "  " + tags if tags else ""
        lines.append("{:>3}  {}{}".format(note.id, note.body, suffix))
    return "\\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    notebook = Notebook(args.file) if args.file else Notebook()

    if args.command == "add":
        note = notebook.add(args.body, args.tag)
        print("Saved note #{}".format(note.id))
    elif args.command == "list":
        print(render(notebook.notes))
    elif args.command == "search":
        print(render(notebook.search(args.query)))
    elif args.command == "remove":
        removed = notebook.remove(args.id)
        if removed:
            print("Removed note #{}".format(args.id))
        else:
            print("Note not found.")
        return 0 if removed else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
`;

const ATLAS_TESTS = `import tempfile
import unittest
from pathlib import Path

from atlas.storage import Notebook


class NotebookTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tempdir = tempfile.TemporaryDirectory()
        self.addCleanup(self.tempdir.cleanup)
        self.path = Path(self.tempdir.name) / "notes.json"
        self.notebook = Notebook(self.path)

    def test_add_assigns_incrementing_ids(self) -> None:
        first = self.notebook.add("First thought", ["Idea"])
        second = self.notebook.add("Second thought")
        self.assertEqual([first.id, second.id], [1, 2])
        self.assertEqual(first.tags, ["idea"])

    def test_search_matches_body_and_tags(self) -> None:
        self.notebook.add("Read the docs", ["learning"])
        self.assertEqual(len(self.notebook.search("docs")), 1)
        self.assertEqual(len(self.notebook.search("LEARNING")), 1)
        self.assertEqual(self.notebook.search("missing"), [])

    def test_notes_survive_a_reload(self) -> None:
        self.notebook.add("Persistent thought")
        reloaded = Notebook(self.path)
        self.assertEqual(len(reloaded.notes), 1)
        self.assertEqual(reloaded.notes[0].body, "Persistent thought")

    def test_empty_note_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            self.notebook.add("   ")


if __name__ == "__main__":
    unittest.main()
`;

const ATLAS_PYPROJECT = `[build-system]
requires = ["setuptools>=68"]
build-backend = "setuptools.build_meta"

[project]
name = "atlas-notes"
version = "0.2.0"
description = "A small command-line notebook that stores notes as plain JSON."
readme = "README.md"
requires-python = ">=3.10"
license = { text = "MIT" }

[project.scripts]
atlas = "atlas.cli:main"

[tool.setuptools.packages.find]
include = ["atlas*"]
`;

const PULSE_README = `# Pulse API

Pulse is a zero-dependency JSON API for tracking small daily habits. It runs on Node.js 20 or newer and keeps its data in memory, seeded from \`data/habits.json\`.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| \`GET\` | \`/api/habits\` | List every habit with today's check-in state |
| \`POST\` | \`/api/habits\` | Create a habit from \`{ "name": "Read 10 pages" }\` |
| \`POST\` | \`/api/habits/:id/checkins\` | Toggle a check-in for a date |
| \`DELETE\` | \`/api/habits/:id\` | Remove a habit |

## Run it

    node server.js

The server listens on \`PORT\` (default \`3000\`).

## Example

    curl -X POST http://localhost:3000/api/habits -H "Content-Type: application/json" -d '{"name":"Walk after lunch"}'

## Tests

    node --test

## Design notes

- Routes are small functions in \`routes/habits.js\`.
- Persistence is a single JSON snapshot in \`lib/store.js\`.
- Validation returns a clear \`422\` response instead of throwing.
`;

const PULSE_SERVER = `import http from 'node:http';
import { createRouter } from './routes/habits.js';

const PORT = Number(process.env.PORT || 3000);
const router = createRouter();

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');

  try {
    const handled = await router(request, response, url);
    if (!handled) {
      send(response, 404, { error: 'Not found' });
    }
  } catch (error) {
    console.error(error);
    send(response, 500, { error: 'Something went wrong' });
  }
});

function send(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

server.listen(PORT, () => {
  console.log('Pulse API listening on http://localhost:' + PORT);
});
`;

const PULSE_STORE = `import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA_FILE = fileURLToPath(new URL('../data/habits.json', import.meta.url));

function load() {
  return JSON.parse(readFileSync(DATA_FILE, 'utf8'));
}

export function createStore(initial = load()) {
  let state = structuredClone(initial);

  function persist() {
    writeFileSync(DATA_FILE, JSON.stringify(state, null, 2) + '\\n');
  }

  return {
    list() {
      return state.habits;
    },

    find(id) {
      return state.habits.find((habit) => habit.id === id) || null;
    },

    create(name) {
      const habit = {
        id: 'h' + state.nextId++,
        name,
        createdAt: new Date().toISOString().slice(0, 10),
        checkins: [],
      };
      state.habits.push(habit);
      persist();
      return habit;
    },

    toggleCheckin(id, date) {
      const habit = this.find(id);
      if (!habit) return null;

      const index = habit.checkins.indexOf(date);
      if (index >= 0) habit.checkins.splice(index, 1);
      else habit.checkins.push(date);

      persist();
      return habit;
    },

    remove(id) {
      const before = state.habits.length;
      state.habits = state.habits.filter((habit) => habit.id !== id);
      if (state.habits.length === before) return false;
      persist();
      return true;
    },
  };
}
`;

const PULSE_ROUTES = `import { createStore } from '../lib/store.js';

function send(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  if (payload === null) {
    response.end();
    return;
  }
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function createRouter(store = createStore()) {
  return async function route(request, response, url) {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] !== 'api' || segments[1] !== 'habits') return false;

    if (segments.length === 2 && request.method === 'GET') {
      const date = url.searchParams.get('date') || today();
      const habits = store.list().map((habit) => ({
        ...habit,
        doneToday: habit.checkins.includes(date),
      }));
      send(response, 200, { date, habits });
      return true;
    }

    if (segments.length === 2 && request.method === 'POST') {
      const body = await readJson(request);
      const name = String(body.name || '').trim();
      if (name.length < 2) {
        send(response, 422, { error: 'Name must be at least 2 characters.' });
        return true;
      }
      send(response, 201, store.create(name));
      return true;
    }

    if (segments.length === 4 && segments[3] === 'checkins' && request.method === 'POST') {
      const body = await readJson(request);
      const habit = store.toggleCheckin(segments[2], body.date || today());
      if (!habit) {
        send(response, 404, { error: 'Habit not found.' });
        return true;
      }
      send(response, 200, habit);
      return true;
    }

    if (segments.length === 3 && request.method === 'DELETE') {
      const removed = store.remove(segments[2]);
      if (!removed) {
        send(response, 404, { error: 'Habit not found.' });
        return true;
      }
      send(response, 204, null);
      return true;
    }

    return false;
  };
}
`;

const PULSE_DATA = `{
  "nextId": 5,
  "habits": [
    {
      "id": "h1",
      "name": "Read 10 pages",
      "createdAt": "2026-11-02",
      "checkins": ["2026-12-12", "2026-12-13", "2026-12-14"]
    },
    {
      "id": "h2",
      "name": "Walk after lunch",
      "createdAt": "2026-11-08",
      "checkins": ["2026-12-13", "2026-12-14"]
    },
    {
      "id": "h3",
      "name": "Drink 2L of water",
      "createdAt": "2026-11-21",
      "checkins": ["2026-12-14"]
    },
    {
      "id": "h4",
      "name": "Stretch for 5 minutes",
      "createdAt": "2026-12-01",
      "checkins": []
    }
  ]
}
`;

const PULSE_TESTS = `import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore } from '../lib/store.js';

function freshStore() {
  return createStore({
    nextId: 2,
    habits: [{ id: 'h1', name: 'Read', createdAt: '2026-12-01', checkins: [] }],
  });
}

test('creates a habit with an incrementing id', () => {
  const store = freshStore();
  const habit = store.create('Walk');
  assert.equal(habit.id, 'h2');
  assert.equal(store.list().length, 2);
});

test('toggles a daily check-in on and off', () => {
  const store = freshStore();
  assert.deepEqual(store.toggleCheckin('h1', '2026-12-15').checkins, ['2026-12-15']);
  assert.deepEqual(store.toggleCheckin('h1', '2026-12-15').checkins, []);
});

test('removes an existing habit', () => {
  const store = freshStore();
  assert.equal(store.remove('h1'), true);
  assert.equal(store.remove('missing'), false);
});
`;

const PULSE_PACKAGE = `{
  "name": "pulse-api",
  "version": "1.2.0",
  "private": true,
  "description": "A zero-dependency JSON API for tracking daily habits.",
  "type": "module",
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "start": "node server.js",
    "test": "node --test"
  }
}
`;

const PULSE_ENV = `# Copy this file to .env for local changes. Never commit real secrets.
PORT=3000
LOG_LEVEL=info
`;

function makeRepo({ id, name, owner = 'clockblocked', description, createdAt, updatedAt, files }) {
  const fileMap = {};
  const entries = Object.entries(files);
  entries.forEach(([filePath, content], index) => {
    fileMap[filePath] = {
      content,
      updatedAt: updatedAt - index * 37 * 60 * 1000,
    };
  });

  return {
    id,
    name,
    owner,
    description,
    files: fileMap,
    folders: [],
    createdAt,
    updatedAt,
  };
}

export function createSeedState(now = Date.now()) {
  const repos = [
    makeRepo({
      id: 'sourcebox-demo',
      name: 'sourcebox-demo',
      description:
        'A guided tour of Sourcebox: the local-first file explorer and editor you are using right now.',
      createdAt: now - 26 * DAY,
      updatedAt: now - 3 * HOUR,
      files: {
        'README.md': SOURCEBOX_DEMO_README,
        'index.html': SOURCEBOX_DEMO_HTML,
        'package.json': SOURCEBOX_DEMO_PACKAGE,
        'docs/shortcuts.md': SOURCEBOX_DEMO_GUIDE,
        'src/main.js': SOURCEBOX_DEMO_MAIN,
        'src/editor.js': SOURCEBOX_DEMO_EDITOR,
        'src/styles.css': SOURCEBOX_DEMO_STYLES,
        'src/utils/format.js': SOURCEBOX_DEMO_FORMAT,
      },
    }),
    makeRepo({
      id: 'atlas-notes',
      name: 'atlas-notes',
      description: 'A small Python command-line notebook for capturing ideas in plain text.',
      createdAt: now - 19 * DAY,
      updatedAt: now - 1 * DAY - 2 * HOUR,
      files: {
        'README.md': ATLAS_README,
        'pyproject.toml': ATLAS_PYPROJECT,
        'atlas/__init__.py': ATLAS_INIT,
        'atlas/cli.py': ATLAS_CLI,
        'atlas/storage.py': ATLAS_STORAGE,
        'tests/test_storage.py': ATLAS_TESTS,
      },
    }),
    makeRepo({
      id: 'pulse-api',
      name: 'pulse-api',
      description: 'A dependency-free Node.js REST API for tracking habits and daily check-ins.',
      createdAt: now - 11 * DAY,
      updatedAt: now - 4 * DAY,
      files: {
        'README.md': PULSE_README,
        '.env.example': PULSE_ENV,
        'package.json': PULSE_PACKAGE,
        'server.js': PULSE_SERVER,
        'lib/store.js': PULSE_STORE,
        'routes/habits.js': PULSE_ROUTES,
        'data/habits.json': PULSE_DATA,
        'tests/habits.test.js': PULSE_TESTS,
      },
    }),
  ];

  return {
    version: 1,
    repos,
    recents: [],
  };
}
