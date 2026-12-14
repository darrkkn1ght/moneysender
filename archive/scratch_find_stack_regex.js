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
    const regex = /stack:\s*([a-zA-Z0-9_"]+)/g;
    let m;
    while ((m = regex.exec(content)) !== null) {
      console.log(`=== In ${file}: ===`, m[0]);
      console.log(content.slice(Math.max(0, m.index - 50), Math.min(content.length, m.index + 200)));
    }
  } catch {}
}

