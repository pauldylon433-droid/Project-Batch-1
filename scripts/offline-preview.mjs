import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const target = process.argv[2];
if (!target) throw new Error('Supply an output HTML path.');
let html = await readFile(path.join(dist, 'index.html'), 'utf8');
const jsEntry = html.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/);
const cssEntry = html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/);
if (!jsEntry || !cssEntry) throw new Error('Build the web app before creating the offline edition.');
let js = await readFile(path.join(dist, jsEntry[1]), 'utf8');
const css = await readFile(path.join(dist, cssEntry[1]), 'utf8');
const iconUrl = '/favicon.svg?v=cc';
const iconData = 'data:image/svg+xml;base64,' + (await readFile(path.join(dist,'favicon.svg'))).toString('base64');
js = js.replaceAll(iconUrl, iconData);
const images = [
  'liu-kanshan.png', 'last-dumpling.jpg', 'guangzhou-tea-counter.webp','kanshan/views.jpg',
  'scene-shenzhen.webp', 'scene-guangzhou.webp', 'scene-foshan.webp',
  ...['greet', 'read', 'sway', 'still', 'bounce', 'idle'].map(action => 'kanshan/' + action + '.webp'),
];
const imageTypes = { '.png': 'png', '.jpg': 'jpeg', '.webp': 'webp' };
for (const image of images) {
  const url = '/images/' + image;
  const bytes = await readFile(path.join(dist, url));
  js = js.replaceAll(url, 'data:image/' + imageTypes[path.extname(image)] + ';base64,' + bytes.toString('base64'));
}
html = html.replace(iconUrl, iconData)
  .replace(jsEntry[0], () => '')
  .replace(cssEntry[0], () => '<style>' + css + '</style>')
  .replace('</body>', () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>');
await writeFile(target, html, 'utf8');
console.log('Offline preview written', path.basename(target));
