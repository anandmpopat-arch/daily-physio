// Renders the icons and the iPhone / iPad splash screens from img/icon.svg, and lists the splash
// screens in index.html. Only needed when the icon changes.
//   npm i puppeteer-core && node tools/make_images.mjs "path/to/chrome"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const puppeteer = createRequire(pathToFileURL(process.cwd() + '/'))('puppeteer-core');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'img/icon.svg'), 'utf8');
const mark = svg.replace(/<rect[^>]*\/>/, '');
const phones = [[375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [420, 912, 3], [440, 956, 3]];
const tablets = [[834, 1194, 2], [834, 1210, 2], [820, 1180, 2]]; // 11-inch iPad Pro and iPad Air

const browser = await (puppeteer.default ?? puppeteer).launch({ executablePath: process.argv[2], headless: true });
const page = await browser.newPage();
async function shot(file, w, h, scale, html) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden}svg{display:block}</style>${html}`);
  await page.screenshot({ path: path.join(root, 'img', file) });
}
const fill = s => svg.replace('<svg ', `<svg width="${s}" height="${s}" `);
await shot('icon-180.png', 180, 180, 1, fill(180));
await shot('icon-192.png', 192, 192, 1, fill(192));
await shot('icon-512.png', 512, 512, 1, fill(512));
await shot('icon-maskable-512.png', 512, 512, 1, `<div style="width:512px;height:512px;background:#0b5c5e;display:grid;place-items:center">${mark.replace('<svg ', '<svg width="400" height="400" ')}</div>`);

const links = [];
async function splash(w, h, scale, way) {
  const [pw, ph] = way === 'landscape' ? [h, w] : [w, h];
  const file = `splash-${pw * scale}x${ph * scale}.png`;
  const size = Math.round(Math.min(pw, ph) * .42);
  await shot(file, pw, ph, scale, `<div style="width:100%;height:100%;background:#0b5c5e;display:grid;place-content:center;justify-items:center;font:800 ${Math.round(size * .2)}px system-ui;color:#fff">${mark.replace('<svg ', `<svg width="${size}" height="${size}" `)}Daily Physio</div>`);
  links.push(`<link rel="apple-touch-startup-image" href="img/${file}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${way})">`);
}
for (const p of phones) await splash(...p, 'portrait');
for (const p of tablets) for (const way of ['portrait', 'landscape']) await splash(...p, way);
await browser.close();

const index = path.join(root, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/<!--splash-->[\s\S]*<!--\/splash-->/, `<!--splash-->\n${links.join('\n')}\n<!--/splash-->`));
console.log(links.length, 'splash screens');
