import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('public/icons');
await mkdir(outDir, { recursive: true });

const glyph = `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M196 174 L122 256 L196 338" stroke="url(#chevron)" stroke-width="42"/>
    <path d="M316 174 L390 256 L316 338" stroke="url(#chevron)" stroke-width="42"/>
    <path d="M284 140 L228 372" stroke="#57ab5a" stroke-width="38"/>
  </g>`;

const roundedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2d333b"/>
      <stop offset="1" stop-color="#1c2128"/>
    </linearGradient>
    <linearGradient id="chevron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#76b7ff"/>
      <stop offset="1" stop-color="#4184e4"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="7" y="7" width="498" height="498" rx="105" fill="none" stroke="#444c56" stroke-width="10"/>
  <circle cx="256" cy="256" r="150" fill="#539bf5" opacity="0.08"/>
  ${glyph}
</svg>`;

const fullBleedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#303842"/>
      <stop offset="1" stop-color="#1c2128"/>
    </linearGradient>
    <linearGradient id="chevron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#76b7ff"/>
      <stop offset="1" stop-color="#4184e4"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="168" fill="#539bf5" opacity="0.09"/>
  ${glyph}
</svg>`;

await writeFile(path.resolve('public/favicon.svg'), roundedSvg, 'utf8');
await sharp(Buffer.from(roundedSvg)).resize(192, 192).png().toFile(path.join(outDir, 'icon-192.png'));
await sharp(Buffer.from(roundedSvg)).resize(512, 512).png().toFile(path.join(outDir, 'icon-512.png'));
await sharp(Buffer.from(fullBleedSvg)).resize(512, 512).png().toFile(path.join(outDir, 'icon-maskable-512.png'));
await sharp(Buffer.from(fullBleedSvg)).resize(180, 180).png().toFile(path.join(outDir, 'apple-touch-icon.png'));

console.log('Generated icons in public/icons');
