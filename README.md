# Sourcebox

**A focused file explorer and code editor with a GitHub Dark Dimmed look.**
No branches, no pull requests, no reviews, no feeds, and no collaboration tools — just repositories, files, and a calm place to read and edit code.

- **Live app (PWA):** https://clockblocked.github.io/sourcebox/
- **Repository:** https://github.com/ClockBlocked/sourcebox

## What it does

- **Repository dashboard** — create, rename, filter, sort, and delete local repositories. Three demo repositories are included on first run.
- **File explorer** — folders, search/filter, create, rename, duplicate, delete, download, and upload text files.
- **Code viewer + editor** — CodeMirror 6 with GitHub Dark Dimmed syntax colors, line numbers, folding, search, and language support for JavaScript/TypeScript, HTML, CSS, JSON, Markdown, and Python.
- **Seamless View ↔ Edit switching** — a spinner covers the code panel for a random **600–1200 ms** while the mode changes. Same goes for opening another file in the same repository.
- **SPA navigation** — every route change runs a thin loading bar at the top of the page for a random **600–1200 ms**. Hash routes work on static hosting, including refresh and browser Back/Forward.
- **Local-first storage** — repositories live in this browser's `localStorage` (`sourcebox.v1`). Nothing is uploaded.
- **Installable PWA** — web manifest, maskable icons, install prompt/help dialog, and a service worker that precaches the whole app for offline use.
- **Responsive UI** — Preline UI overlays/drawers/dropdowns/tooltips and Tailwind CSS v4, tuned for desktop and mobile.

## Reading and editing a file

The file toolbar stays below the app header as the page scrolls. The pencil opens Edit mode. Select **View** to return to the viewer. On narrow screens, the **…** menu holds actions that no longer fit.

- Click a folder in the path to reveal it in Files. Use the sidebar button to collapse the explorer, or enter **Focus mode** to hide the surrounding navigation.
- **Code** shows syntax highlighting. **Raw** displays plain text. The toolbar reports the number of lines, nonblank lines (loc) and UTF-8 size.
- Open **Symbols** to filter and jump to declarations, selectors, elements, keys and headings in the active file. Available symbols depend on the language.
- Click a line number and Shift-click another to highlight a range. Select the range label to change it on touchscreens. **Copy lines** copies just those lines. **Copy link** reopens the range in this browser at its current path and line numbers. The link contains no file contents.
- **Preview** renders Markdown, HTML and SVG from the current text. Markdown opens in Preview by default. Markdown images use alternative text. HTML and SVG use a sandboxed, static preview with local CSS support. Scripts, forms and external assets are disabled. Other files have a read-only code preview. Switching preview tabs retains the editor's undo stack.
- **Editor settings** controls indentation, tab size, line wrapping, code font size, line numbers and whitespace markers. Settings apply immediately and persist in this browser. Indentation choices affect new indentation. They leave existing text intact.
- In Edit mode, use **…** to sort selected lines, trim trailing whitespace, or format a JSON or JSONC document. Each action is undoable. Formatting keeps numeric literals and key order intact.

## Tech stack

| Layer | Choice |
| --- | --- |
| Build tool | Vite 8 |
| UI | HTML, Tailwind CSS 4, Preline UI 5 (`dropdown-non-auto`, `overlay-non-auto`, `tooltip-non-auto`) |
| Editor | CodeMirror 6 and language packages, jsonc-parser |
| Previews | markdown-it and DOMPurify, loaded on demand |
| PWA | `public/manifest.webmanifest`, `src/sw.template.js` (precache list injected at build time), `scripts/generate-icons.mjs` (sharp) |
| Persistence | `localStorage` |

## Routes

| Route | Page |
| --- | --- |
| `#/` | Repositories dashboard |
| `#/recent` | Recently viewed files |
| `#/repo/:repoId` | Repository workspace (redirects to its first file when one exists) |
| `#/repo/:repoId/blob/:path` | File viewer |
| `#/repo/:repoId/edit/:path` | File editor |
| `#/repo/:repoId/blob/:path?lines=10-15` | Highlight lines 10 through 15 in the viewer |

Unknown routes show a 404 page. Missing files redirect to the first file in the repository.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + K` | Search repositories and files |
| `Ctrl/Cmd + S` | Save the current file in Edit mode |
| `Ctrl/Cmd + F` | Find in source, with replace in Edit mode |
| `L` in the viewer or `Ctrl/Cmd + G` | Jump to a line or range such as `12-20`. With search open, `Ctrl/Cmd + G` finds the next match |
| `Tab` / `Shift + Tab` | Indent or outdent in Edit mode |
| `Esc` | Close a panel, clear a highlighted range, exit focus mode or clear the explorer filter |
| `↑` `↓` `Enter` | Move through and open search results |

Edits auto-save shortly after typing stops; the Save button and `Ctrl/Cmd + S` save immediately. Pending drafts are also flushed when you navigate away.

## Local development

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm test        # run file tool tests
npm run icons   # generate PWA PNG icons into public/icons
npm run dev     # http://localhost:3000
npm run build   # outputs the production site to docs/
```

The service worker is registered only in production builds, so use `npm run preview` to test offline behavior.

## Deployment

The GitHub Actions workflow in `.github/workflows/deploy.yml` builds the site on every push to `main` and deploys `docs/` to GitHub Pages. GitHub Pages must be set to use **GitHub Actions** as its source.

Build output (`docs/`), generated icons (`public/icons/`), and `node_modules/` are not committed.

## Storage notes

- Repositories and recent files use `sourcebox.v1`. Editor preferences use `sourcebox.editor.v1`. Both are local to this browser and origin.
- Uploads accept text files up to 256 KB each (up to 50 files, 1.2 MB total) and skip binary content.
- Clearing site data resets the app to the three demo repositories.

## License

MIT — see [LICENSE](LICENSE).
