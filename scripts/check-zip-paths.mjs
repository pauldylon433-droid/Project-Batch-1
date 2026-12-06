// 检查 ZIP 中央目录里实际存储的路径分隔符
// ZIP 规范（APPNOTE 4.4.17.1）要求一律使用正斜杠 /
import { readFileSync } from 'node:fs';

const BACKSLASH = String.fromCharCode(92);

for (const file of process.argv.slice(2)) {
  const buf = readFileSync(file);
  let total = 0;
  let bad = 0;
  const samples = [];
  for (let i = 0; i < buf.length - 4; i++) {
    if (buf.readUInt32LE(i) === 0x02014b50) {
      const len = buf.readUInt16LE(i + 28);
      const name = buf.slice(i + 46, i + 46 + len).toString('utf8');
      total++;
      if (name.includes(BACKSLASH)) {
        bad++;
        if (samples.length < 4) samples.push(name);
      }
    }
  }
  console.log(`=== ${file} ===`);
  console.log(`  条目总数: ${total}`);
  console.log(`  含反斜杠的条目: ${bad}`);
  if (samples.length) console.log(`  示例: ${samples.join('  |  ')}`);
  console.log(`  结论: ${bad === 0 ? 'OK（符合 ZIP 规范）' : '不合规，Linux 构建会把整段路径当作文件名'}`);
}
