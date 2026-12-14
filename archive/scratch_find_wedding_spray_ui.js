import fs from "node:fs";
import path from "node:path";

function walk(dir) {
  let res = [];
  for (const f of fs.readdirSync(dir)) {
    if (f === 'node_modules' || f === '.git') continue;
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      res = res.concat(walk(full));
    } else if (f.endsWith('.js')) {
      res.push(full);
    }
  }
  return res;
}

const files = walk('./chunks');
for (const file of files) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('spray') && (content.includes('wedding') || content.includes('Party') || content.includes('couple') || content.includes('recent'))) {
      const idx = content.indexOf('couple');
      if (idx !== -1) {
        console.log(`=== Found in ${file} around couple ===`);
        console.log(content.slice(Math.max(0, idx - 150), Math.min(content.length, idx + 400)));
      }
    }
  } catch {}
}

