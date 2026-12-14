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

const files = walk('.');
for (const file of files) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    const regex = /seats|convoy/gi;
    let match;
    while ((match = regex.exec(content)) !== null) {
      const slice = content.slice(Math.max(0, match.index - 50), Math.min(content.length, match.index + 100));
      if (slice.toLowerCase().includes('leader') || slice.toLowerCase().includes('street') || slice.toLowerCase().includes('free seat')) {
        console.log(`Found in ${file}:`);
        console.log(slice);
        break;
      }
    }
  } catch {}
}

