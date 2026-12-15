import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(rootDir, 'docs');

async function collectFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath, base)));
    } else {
      files.push(path.relative(base, fullPath).split(path.sep).join('/'));
    }
  }
  return files;
}

/**
 * Writes a precache list and a content-hashed cache version into docs/sw.js
 * after Vite has emitted the site. This keeps offline support in sync with
 * Vite's hashed asset names while keeping the service worker dependency-free.
 */
function serviceWorkerPrecache() {
  return {
    name: 'sourcebox-service-worker-precache',
    apply: 'build',
    enforce: 'post',
    async closeBundle() {
      const files = (await collectFiles(outDir)).sort();
      const cacheable = files.filter(
        (file) => file !== 'sw.js' && file !== '.nojekyll' && !file.endsWith('.map'),
      );

      const hash = createHash('sha256');
      for (const file of cacheable) {
        hash.update(file);
        hash.update(await readFile(path.join(outDir, file)));
      }
      const version = hash.digest('hex').slice(0, 12);

      const urls = ['./', ...cacheable.filter((file) => file !== 'index.html').map((file) => `./${file}`)];
      const template = await readFile(path.resolve(rootDir, 'src/sw.template.js'), 'utf8');
      const worker = template
        .replace('__PRECACHE_VERSION__', JSON.stringify(version))
        .replace('__PRECACHE_URLS__', JSON.stringify(urls, null, 2));

      await writeFile(path.join(outDir, 'sw.js'), worker, 'utf8');
      await writeFile(path.join(outDir, '.nojekyll'), '', 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), serviceWorkerPrecache()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
