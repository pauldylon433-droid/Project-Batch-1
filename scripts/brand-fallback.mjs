import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// The public code uses the project mark unless authorized artwork has been provided.
const root = fileURLToPath(new URL('../',import.meta.url));
const assets = [
  "public/images/kanshan/bounce.webp",
  "public/images/kanshan/greet.webp",
  "public/images/kanshan/idle.webp",
  "public/images/kanshan/read.webp",
  "public/images/kanshan/still.webp",
  "public/images/kanshan/sway.webp",
  "public/images/kanshan/views.jpg",
  "public/images/liu-kanshan.png"
];
for (const item of assets) {
  const file = path.join(root, item);
  if (fs.existsSync(file)) continue;
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.copyFileSync(path.join(root,'scripts','marks','brand'+path.extname(item)),file,fs.constants.COPYFILE_EXCL);
}
