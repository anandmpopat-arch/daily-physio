// Run before publishing: writes the reminder files, then the list of offline files and a version number
// (a fingerprint of their contents) into sw.js. A new number is what tells installed copies to update.
//   node tools/release.mjs https://USERNAME.github.io/daily-physio/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ics, TIMES, fileFor } from '../js/reminder.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.argv[2];
if (!url) throw new Error('Give the address of the app');
fs.mkdirSync(path.join(root, 'reminders'), { recursive: true });
for (const t of TIMES) fs.writeFileSync(path.join(root, fileFor(t)), ics(t, url));

const list = dir => fs.readdirSync(path.join(root, dir)).map(f => `${dir}/${f}`);
const files = ['./', 'index.html', 'app.css', 'diagrams.css', 'manifest.webmanifest', ...list('js'), ...list('audio'),
  'img/icon.svg', 'img/icon-180.png', 'img/icon-192.png', 'img/icon-512.png'];
const hash = crypto.createHash('sha256');
for (const f of files.slice(1)) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const sw = path.join(root, 'sw.js');
let text = fs.readFileSync(sw, 'utf8');
hash.update(text.replace(/const VERSION = .*|const FILES = .*/g, ''));
const version = hash.digest('hex').slice(0, 10);
text = text.replace(/const VERSION = .*/, `const VERSION = '${version}';`).replace(/const FILES = .*/, `const FILES = ${JSON.stringify(files)};`);
fs.writeFileSync(sw, text);
console.log('version', version, '-', files.length, 'offline files,', TIMES.length, 'reminder files');
