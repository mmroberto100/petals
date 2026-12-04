#!/usr/bin/env node
// Builds docs/index.html: the card engine (src/template.html) + your encrypted content.
//
//   node build.mjs            build with the existing key (the QR keeps working)
//   node build.mjs --new-key  make a new key: the old QR/link stops opening the card
//
// Reads  private/content.mjs, private/music.(mp3|m4a|aac|wav), private/key.txt
// Writes docs/index.html, docs/.nojekyll, private/qr.png
// Needs  Node 18+ (no npm packages). The QR image uses `uvx segno` (brew install uv).

import { readFile, writeFile, mkdir, copyFile, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const P = (...a) => path.join(ROOT, ...a);
const args = new Set(process.argv.slice(2));

const FONTS = [
  { file: 'GreatVibes-Regular.latin.woff2', family: 'Great Vibes', weight: '400', style: 'normal' },
  { file: 'CormorantGaramond-Variable.latin.woff2', family: 'Cormorant Garamond', weight: '300 700', style: 'normal' },
  { file: 'CormorantGaramond-Italic.latin.woff2', family: 'Cormorant Garamond', weight: '400', style: 'italic' },
];
const MUSIC_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav' };
const MUSIC_LIMIT = 3.5 * 1024 * 1024; // bigger songs get re-encoded with macOS afconvert (AAC, or HE-AAC if long)

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mb = n => (n / 1024 / 1024).toFixed(2) + ' MB';

// Template literals keep the indentation of the source file: strip it.
function dedent(s) {
  const lines = s.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indents = lines.filter(l => l.trim()).map(l => l.match(/^[ \t]*/)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map(l => l.slice(cut).replace(/[ \t]+$/, '')).join('\n');
}
function clean(v) {
  if (typeof v === 'string') return dedent(v);
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
  return v;
}

function validate(c) {
  const fail = m => { throw new Error('private/content.mjs: ' + m); };
  if (!c || typeof c !== 'object') fail('must `export default { ... }`');
  if (!Array.isArray(c.pages) || !c.pages.length) fail('`pages` needs at least one page');
  c.pages.forEach((p, i) => {
    if (!p || typeof p !== 'object') fail(`page ${i + 1} must be { title: \`...\`, text: \`...\` }`);
    if (!p.title && !p.text) fail(`page ${i + 1} is empty`);
  });
  const n = Number(c.cake?.candles);
  if (!Number.isInteger(n) || n < 1 || n > 24) fail('`cake.candles` must be a whole number from 1 to 24');
  (c.surprises || []).forEach((s, i) => {
    if (s?.page != null && (!Number.isInteger(s.page) || s.page < 1 || s.page > c.pages.length + 1))
      fail(`surprise ${i + 1}: page must be 1 – ${c.pages.length + 1} (the last one is the final page)`);
  });
}

// Every private string must be absent from the public page.
function leakCheck(html, data) {
  const found = [];
  const walk = (v, keyPath) => {
    if (keyPath[0] === 'ui' || keyPath[0] === 'downloadFileName' || keyPath[0] === 'music') return;
    if (typeof v === 'string') {
      const s = v.trim();
      if (s.length >= 5 && (html.includes(s) || html.includes(esc(s)))) found.push(keyPath.join('.'));
    } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, [...keyPath, k]);
  };
  walk(data, []);
  if (found.length) throw new Error('Private text would be visible in the public page: ' + found.join(', '));
}

async function loadMusic() {
  if (!existsSync(P('private'))) return null;
  const name = (await readdir(P('private'))).find(f => /^music\.(mp3|m4a|aac|wav)$/i.test(f));
  if (!name) return null;
  let file = P('private', name), ext = path.extname(name).toLowerCase();
  let size = (await stat(file)).size;
  if (size > MUSIC_LIMIT || ext === '.wav') {
    // Short songs: AAC 128 kbps. Long songs (where that would still be heavy): HE-AAC 64 kbps,
    // which sounds close to 128 kbps on a phone at half the size.
    const info = spawnSync('afinfo', [file], { encoding: 'utf8' }).stdout || '';
    const secs = Number((info.match(/estimated duration:\s*([\d.]+)/) || [])[1]) || 0;
    const [codec, bps, label] = secs && secs * 128000 / 8 > MUSIC_LIMIT ? ['aach', 64000, 'HE-AAC 64 kbps'] : ['aac', 128000, 'AAC 128 kbps'];
    const out = P('private', '.cache', `music-${codec}-${bps / 1000}.m4a`);
    await mkdir(path.dirname(out), { recursive: true });
    const fresh = existsSync(out) && (await stat(out)).mtimeMs > (await stat(file)).mtimeMs;
    if (!fresh) {
      let r = spawnSync('afconvert', ['-f', 'm4af', '-d', codec, '-b', String(bps), file, out], { encoding: 'utf8' });
      if (r.status !== 0) r = spawnSync('afconvert', ['-f', 'm4af', '-d', 'aac', file, out], { encoding: 'utf8' });
      if (r.status !== 0) console.warn('  ! could not shrink the song with afconvert, using it as is');
    }
    if (existsSync(out)) {
      const mins = secs ? ` (${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')})` : '';
      console.log(`  music: ${name}${mins} ${mb(size)} → ${label} ${mb((await stat(out)).size)}`);
      file = out; ext = '.m4a'; size = (await stat(out)).size;
    }
  } else console.log(`  music: ${name} ${mb(size)}`);
  return { bytes: new Uint8Array(await readFile(file)), mime: MUSIC_TYPES[ext] };
}

function makeQR(text, out) {
  const r = spawnSync('uvx', ['segno', text, '--error', 'q', '--scale', '14', '--border', '3',
    '--dark', '#4a1622', '--light', '#fff8f2', '--output', out], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.warn('  ! QR image not created (needs uv: `brew install uv`). ' + (r.stderr || r.error || '').toString().trim());
    return false;
  }
  return true;
}

function fill(s, map) {
  for (const [k, v] of Object.entries(map)) {
    if (s.split(k).length !== 2) throw new Error(`src/template.html must contain ${k} exactly once`);
    s = s.split(k).join(v);
  }
  return s;
}

async function main() {
  await mkdir(P('private'), { recursive: true });

  // 1. content
  const contentPath = P('private', 'content.mjs');
  if (!existsSync(contentPath)) {
    await copyFile(P('content.example.mjs'), contentPath);
    console.log('  created private/content.mjs from content.example.mjs. Write your messages there.');
  }
  const mod = await import(pathToFileURL(contentPath).href + '?t=' + Date.now());
  const content = clean(mod.default);
  validate(content);
  const pub = content.public || {};
  const data = { ...content };
  delete data.public;

  // 2. key (kept between builds so the QR stays valid)
  const keyPath = P('private', 'key.txt');
  let key;
  if (!args.has('--new-key') && existsSync(keyPath)) key = (await readFile(keyPath, 'utf8')).trim();
  else {
    key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    await writeFile(keyPath, key + '\n');
    console.log('  new key → private/key.txt (any older QR no longer opens the card)');
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error('private/key.txt is not a valid key; run with --new-key');

  // 3. encrypt: [uint32 json length][json][music bytes] with AES-256-GCM
  const music = await loadMusic();
  const json = new TextEncoder().encode(JSON.stringify({ data, music: music ? { mime: music.mime, len: music.bytes.length } : null }));
  const plain = new Uint8Array(4 + json.length + (music ? music.bytes.length : 0));
  new DataView(plain.buffer).setUint32(0, json.length);
  plain.set(json, 4);
  if (music) plain.set(music.bytes, 4 + json.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ck = await crypto.subtle.importKey('raw', Buffer.from(key, 'base64url'), 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ck, plain));
  const payload = JSON.stringify({ v: 1, mode: 'enc', iv: Buffer.from(iv).toString('base64'), ct: Buffer.from(ct).toString('base64') });

  // 4. page
  const fontCss = (await Promise.all(FONTS.map(async f =>
    `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:${f.weight};font-display:swap;` +
    `src:url(data:font/woff2;base64,${(await readFile(P('src', 'fonts', f.file))).toString('base64')}) format('woff2')}`
  ))).join('\n');
  const lockHtml = pub.lockText
    ? esc(pub.lockText).split(/\n\s*\n/).map(p => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('')
    : '';
  let html = await readFile(P('src', 'template.html'), 'utf8');
  html = fill(html, {
    '/*@FONTS*/': fontCss,
    '__LANG__': esc(pub.lang || 'es'),
    '__TITLE__': esc(pub.pageTitle || '♡'),
    '__LOCK_HTML__': lockHtml,
    '__PAYLOAD__': payload,
  });
  leakCheck(html, data);
  if (html.includes(key)) throw new Error('the key ended up in the page');

  await mkdir(P('docs'), { recursive: true });
  await writeFile(P('docs', 'index.html'), html);
  await writeFile(P('docs', '.nojekyll'), '');

  // 5. links + QR
  const site = JSON.parse(await readFile(P('site.json'), 'utf8'));
  const url = site.url.replace(/\/?$/, '/') + '#k=' + key;
  const qr = makeQR(url, P('private', 'qr.png'));

  console.log(`
  ✓ docs/index.html  ${mb(Buffer.byteLength(html))}  (${data.pages.length} pages, ${(data.surprises || []).length} surprises, ${data.cake.candles} candles${music ? ', music' : ''})
  live link (what the QR opens):
    ${url}
  preview on this Mac:   python3 -m http.server -d docs 8765
    http://localhost:8765/#k=${key}${qr ? `
  QR for your phone:     private/qr.png` : ''}
`);
}

main().catch(err => { console.error('\n  ✗ ' + err.message + '\n'); process.exit(1); });
